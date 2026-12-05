"""SQLAlchemy models. Centrally owned by the lead architect: schema changes go through a migration
reviewed against docs/phase1/02-database-schema.md. Implementation agents must not edit this package."""

from app.models.applications import Application, ApplicationEvent, Contact, Interview, Note, Reminder
from app.models.catalog import (
    AppSetting,
    CareerSite,
    Company,
    CompanyAlias,
    InterviewSession,
    NovaPrompt,
    ResumeVersion,
    SavedView,
    Source,
    Status,
    Tag,
)
from app.models.jobs import DuplicateSuggestion, Job, JobTag, JobVersion, Posting, SalaryRecord
from app.models.ops import Integration, NotificationOutbox, RejectedPosting, ScrapeRun, WorkerHeartbeat

__all__ = [
    "AppSetting",
    "Application",
    "ApplicationEvent",
    "CareerSite",
    "Company",
    "CompanyAlias",
    "Contact",
    "DuplicateSuggestion",
    "Integration",
    "Interview",
    "InterviewSession",
    "Job",
    "JobTag",
    "JobVersion",
    "Note",
    "NotificationOutbox",
    "NovaPrompt",
    "Posting",
    "RejectedPosting",
    "Reminder",
    "ResumeVersion",
    "SalaryRecord",
    "SavedView",
    "ScrapeRun",
    "Source",
    "Status",
    "Tag",
    "WorkerHeartbeat",
]
