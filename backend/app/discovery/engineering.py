r"""Engineering-role rules shared by the inbox "Engineering only" filter and the scrape-time title filter.

The patterns use PostgreSQL regex word boundaries (\m, \M) because the inbox applies them in SQL;
`is_engineering_title` converts them for Python.
"""

import re
from functools import lru_cache

# fmt: off
SOFTWARE_TITLE = r"(software|developer|\msde\M|\mswe\M|programmer|full[ -]?stack|back[ -]?end|front[ -]?end|devops|\msre\M|cloud|mobile|android|\mios\M|web)"
TECH_TITLE = (
    SOFTWARE_TITLE[:-1]
    + r"|data (engineer|scien)|big data|analytics engineer|machine learning|\mml\M|\mai\M|artificial intelligence"
    r"|deep learning|\mnlp\M|computer vision|\mllm|genai|applied scien|research (engineer|scien)|platform engineer"
    r"|site reliability|security engineer|security research|qa engineer|test engineer|sdet|automation engineer|member of technical staff)"
)
HARDWARE_TITLE = r"(silicon|asic|\msoc\M|\mrtl\M|vlsi|analog|\mpcb\M|mechanical|electrical|hardware|layout|package design|physical design|verification|validation|circuit|chip|semiconductor|manufacturing|process engineer|aero|structur|thermal|stress|propulsion|avionic|aerospace|civil|chemical|materials|mechatronic|cabin|flight|airworthiness|maintenance|technical data|rf |wireless|antenna|optical|photonic|power electronics|embedded hardware)"
NON_TECH_TITLE = r"\m(sales|seller|sellers|presales|pre-sales|account executive|account manager|marketing|recruit|recruiter|talent|sourcer|\mhr\M|human resources|finance|accountant|legal|counsel|content|writer|editor|customer|support specialist|business development|operations|procurement|payroll|audit|compliance|relationship manager|banker|teller|graphic|designer|product manag|product design|program manag|project manag|patent|business analyst|consultant|scrum)\M"
TECH_JD = r"\m(python|java|golang|c\+\+|typescript|javascript|kubernetes|docker|microservices|pytorch|tensorflow|spark|sql|react|node\.?js|distributed systems|data pipelines|machine learning)\M"
# fmt: on
# Titles such as "Engineer II", "Associate - Engineer" or "Technology Analyst" that name no specialism.
GENERIC_ENGINEERING_TITLE = (
    r"\m(engineer|engineers|engineering|developer|technologist|technology|programmer|scientist)\M"
)


@lru_cache(maxsize=8)
def _py(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern.replace(r"\m", r"\b").replace(r"\M", r"\b"), re.I)


def is_engineering_title(title: str) -> bool:
    """Decide from the title alone (no JD is available when listing). Lenient for generic titles such as
    "Engineer II"; the inbox filter refines them later with the JD."""
    if _py(NON_TECH_TITLE).search(title):
        return False
    if _py(TECH_TITLE).search(title):
        return True
    return bool(_py(GENERIC_ENGINEERING_TITLE).search(title)) and not _py(HARDWARE_TITLE).search(title)
