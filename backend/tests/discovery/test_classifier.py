from decimal import Decimal

import httpx
import pytest

from app.core.config import Settings
from app.discovery.classifier import FresherClassifierSettings, JobClassifier, rule_classification


def settings(**values):
    defaults = {"env": "development", "llm_provider": "ollama", "ollama_model": "test-model"}
    return Settings(**(defaults | values))


async def test_ollama_classification_uses_structured_answer():
    async def handler(request: httpx.Request) -> httpx.Response:
        body = __import__("json").loads(request.content)
        assert body["format"]["properties"]["verdict"]["enum"] == ["yes", "no", "unclear"]
        assert "Software Engineer" in body["messages"][1]["content"]
        return httpx.Response(200, json={"message": {"content": '{"verdict":"yes","reason":"New grads."}'}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await JobClassifier(settings(), client).classify("Software Engineer", "Build internal APIs.")

    assert result.is_fresher is True
    assert result.provider == "ollama:test-model"


async def test_gemini_classification_and_key_header():
    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-goog-api-key"] == "secret"
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": '{"verdict":"no","reason":"3+ years."}'}]}}]},
        )

    cfg = settings(llm_provider="gemini", gemini_api_key="secret", gemini_model="gemini-test")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await JobClassifier(cfg, client).classify("Engineer", "Requires some background")

    assert result.is_fresher is False
    assert result.provider == "gemini:gemini-test"


async def test_provider_failure_becomes_unknown():
    async def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="offline")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await JobClassifier(settings(), client).classify("Engineer", "A job")

    assert result.is_fresher is None
    assert result.provider == "ollama"
    assert result.reason.startswith("Classification unavailable")


def test_rules_skip_model_for_obvious_senior_titles():
    for title in ("Engineering Manager", "Staff Engineer", "Tech Lead", "Principal Architect"):
        result = rule_classification(title, "Freshers can apply")
        assert result is not None and result.is_fresher is False
        assert result.provider == "rules:title-rejection"


def test_rules_skip_model_for_explicit_fresher_roles():
    title_result = rule_classification("Graduate Software Engineer", None)
    jd_result = rule_classification("Software Engineer", "Freshers are welcome to apply for this position.")
    experience_result = rule_classification("Software Engineer", "Required experience: 0-1 years.")
    assert title_result is not None and title_result.is_fresher is True
    assert title_result.provider == "rules:title-acceptance"
    assert jd_result is not None and jd_result.is_fresher is True
    assert jd_result.provider == "rules:jd-acceptance"
    assert experience_result is not None and experience_result.is_fresher is True


def test_ambiguous_role_is_left_for_the_model():
    assert rule_classification("Software Engineer", "Build APIs using Python and PostgreSQL.") is None


def test_custom_words_replace_defaults():
    rules = FresherClassifierSettings(rejection_words=["wizard"], acceptance_words=["starter role"])
    assert rule_classification("Python Wizard", None, rules).is_fresher is False
    assert rule_classification("Engineering Manager", None, rules) is None
    assert rule_classification("Starter Role Engineer", None, rules).is_fresher is True


@pytest.mark.parametrize(
    "title, description",
    [
        ("Software Development Engineer II", "4+ years of non-internship professional software development experience"),
        ("Graduate Engineer", "Minimum of 2 years of experience."),
        ("Software Engineer", "Freshers can apply. 3+ years of experience required."),
    ],
)
def test_two_or_more_years_is_never_fresher(title, description):
    result = rule_classification(title, description)
    assert result is not None and result.is_fresher is False
    assert result.provider == "rules:experience"


def test_stored_experience_wins_over_wording():
    result = rule_classification("Software Engineer Intern", None, min_years=Decimal("3.0"))
    assert result is not None and result.is_fresher is False
    assert result.reason == "Requires 3+ years of experience"
    assert rule_classification("Software Engineer Intern", None, min_years=Decimal("1.0")).is_fresher is True


async def test_model_is_not_asked_about_experienced_roles():
    async def handler(_: httpx.Request) -> httpx.Response:
        raise AssertionError("the model must not be called")

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        result = await JobClassifier(settings(), client).classify_with_model("Engineer", "5+ years of experience")

    assert result.is_fresher is False


@pytest.mark.parametrize("word", ["internship", "intern", "graduate", "trainee"])
def test_loose_words_count_only_in_titles(word):
    assert rule_classification("Software Engineer", f"Mentor a {word}. A {word} degree helps.") is None
    assert rule_classification(f"Software {word}", None).is_fresher is True


def test_clear_phrase_in_description():
    assert rule_classification("Software Engineer", "This opening is for new grads.").is_fresher is True
