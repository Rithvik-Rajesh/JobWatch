"""The resume as data. Every visible string lives here; the LaTeX template only decides layout.

Text fields accept **double asterisks** for bold, which is how keywords are emphasised for ATS parsers.
"""

from datetime import datetime
from uuid import uuid4

from pydantic import BaseModel, Field


def _id() -> str:
    return uuid4().hex[:12]


class Link(BaseModel):
    text: str = ""
    url: str = ""  # empty for plain text such as a phone number


class Education(BaseModel):
    id: str = Field(default_factory=_id)
    school: str = ""
    location: str = ""
    degree: str = ""
    dates: str = ""
    include: bool = True


class SkillRow(BaseModel):
    id: str = Field(default_factory=_id)
    label: str = ""
    items: str = ""
    include: bool = True


class Experience(BaseModel):
    id: str = Field(default_factory=_id)
    role: str = ""
    dates: str = ""
    organization: str = ""
    location: str = ""
    bullets: list[str] = Field(default_factory=list)
    include: bool = True


class Project(BaseModel):
    id: str = Field(default_factory=_id)
    name: str = ""
    tech: str = ""
    bullets: list[str] = Field(default_factory=list)
    include: bool = False


class SectionTitles(BaseModel):
    summary: str = "Summary"
    education: str = "Education"
    skills: str = "Technical Skills"
    experience: str = "Experience"
    projects: str = "Projects"
    awards: str = "Leadership & Awards"


class ResumeContent(BaseModel):
    name: str = ""
    links: list[Link] = Field(default_factory=list)
    titles: SectionTitles = Field(default_factory=SectionTitles)
    summary: str = ""
    education: list[Education] = Field(default_factory=list)
    skills: list[SkillRow] = Field(default_factory=list)
    experience: list[Experience] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)  # the whole library; `include` picks what is printed
    awards: list[str] = Field(default_factory=list)


class ResumeIn(BaseModel):
    label: str = Field(min_length=1, max_length=120)
    content: ResumeContent


class ResumeSummary(BaseModel):
    id: int
    label: str
    created_at: datetime
    updated_at: datetime | None
    has_pdf: bool


class ResumeOut(ResumeSummary):
    content: ResumeContent
