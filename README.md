# JobWatch

A small personal job watcher. It stores every new listing, downloads its JD when available, decides
whether a fresher can apply, and adds it to the inbox. Existing listings are only marked as seen;
they are never sent through the fresher checker again.

## Code map

The useful path through the project is intentionally short:

```text
backend/app/
├── discovery/
│   ├── pipeline.py       # list -> new-only check -> detail -> classify -> save
│   ├── classifier.py     # Ollama/Gemini provider boundary
│   └── adapters/         # one scraper per careers platform
├── jobs/                 # inbox API and queries
├── models/               # database rows
├── worker/               # scheduled pipeline entry point
├── core/                 # config, database, auth, logging
└── main.py               # FastAPI assembly
```

The remaining feature folders are independent API features; they do not participate in scraping.

## Local development

Requirements: Docker, [uv](https://docs.astral.sh/uv/), Python 3.12, Node 22.

```bash
make db-up      # Postgres 17 on 127.0.0.1:5433
make migrate
make test       # integration tests against real Postgres
make api        # http://localhost:8077/docs
```

Copy `backend/.env.example` to `backend/.env` and set an admin password hash
(`cd backend && uv run python -m app.core.auth hash-password`).

## UI

The UI is React + Tailwind in `frontend/`, using shadcn and [Spectrum UI](https://ui.spectrumhq.in) components. The font is Hanken Grotesk.

```text
frontend/src/
├── components/ui/        # reusable building blocks (button, badge, dialog, tabs, stat card, …)
├── components/           # shared app pieces (header, company logo) and Spectrum UI sources
├── features/             # one folder per screen area: auth, jobs, companies, fetch, settings
└── lib/                  # API client, types, formatting, saved preferences
```

Add a Spectrum UI component with `cd frontend && npx shadcn@latest add @spectrumui/<name>`.
While changing the UI, run `make api` and `make ui-dev` side by side.

## Resume builder

The **Resume** page keeps every word of your resume as data and typesets it with a fixed LaTeX template
(`backend/app/resume/latex.py`), using [Tectonic](https://tectonic-typesetting.github.io) (`brew install tectonic`).
It has three tabs: **My resumes** lists every saved resume, **Projects** is your project library, and
**Profile** holds your header, summary, education, skills, experience, awards and default section layout.
**New resume** copies the profile without projects; search the library and add the ones that fit the job. Wording
changed inside a resume stays in that resume. Each resume can reorder and hide its sections.
Saved resumes are stored as data in Postgres and as PDFs in S3. `make db-up` starts a local S3-compatible store
(SeaweedFS on port 8333); set the `JOBWATCH_S3_*` variables to use an AWS bucket instead. Use `**text**` for bold.

## ATS match

The **ATS match** page scores a saved or uploaded resume (PDF or text) against a job from JobWatch or a pasted
description. Like the open-source checkers it is modelled on ([Resume Matcher](https://github.com/srbhr/resume-matcher),
[ATSDev](https://github.com/CodeSpent/atsdev)), it reads the resume as plain text and is deterministic and offline:
hard skills 45, repeated keywords 25, wording similarity 15, job title 5 and formatting checks 10
(`backend/app/ats/scorer.py`). It lists missing skills and keywords to work into a tailored resume.

**Recruiter scan** (same page, needs only a resume PDF) predicts what a recruiter reads in a first 7.4-second scan
and draws it as a heatmap over the PDF, with the reading order. It flags results buried below the scan, a dense
summary, long bullets and missed titles. It is a model based on TheLadders' 2018 eye-tracking study and the
F-shaped reading pattern, not real eye tracking (`backend/app/ats/scan.py`).

## Nova

**Nova** (top bar) is a chat assistant for your job search. Start a chat by choosing a resume (a saved one, or
your profile with every project) and a job: one you applied to, any stored job, or a pasted description. Chats keep
their history in the sidebar, and the resume or job can be changed at any time.

- Ask anything; Nova answers from your resume and the job, using the configured model (`ollama serve` by default).
- **Prompts** are saved messages grouped by tag, with `{role}` and `{company}` filled from the chat's job. Defaults
  cover interviews, resumes and outreach; save your own from the composer.
- **Mock interview** (or `/interview`) asks tailored questions one at a time and scores each answer 1-5 on clarity
  and on evidence from your resume, with feedback and a likely follow-up. `/stop` ends it with a summary.
- Applied jobs have a **Prepare with Nova** button. Without a model, interviews use templates and heuristic scores.

## Browser extension

`extension/` is a Chrome extension that saves the job page you're viewing (LinkedIn, Naukri, Wellfound or any
careers page) to JobWatch and fills application forms from your resume profile. Setup is in
[extension/README.md](extension/README.md) and on the Settings page; it needs `JOBWATCH_CAPTURE_TOKEN`.

## Run the UI

Start Ollama in one terminal:

```bash
ollama serve
```

Then start JobWatch from the repository root in another terminal:

```bash
make run
```

Open [http://localhost:8077](http://localhost:8077). The `make run` command starts PostgreSQL,
applies migrations, builds the React UI, and serves both the API and the UI. Click **Fetch jobs** in the UI to
open the fetch review window.

On the dedicated **Settings** page (`/settings`), use **Sync registry** to add missing companies
and apply scraper configuration updates from `data/companies.json`. **Download JSON** shares the
bundled watchlist and scraper definitions. **Check all supported sites** samples the listing feed and,
where available, one job detail, and shows a live progress panel (working, failed and remaining sites, the
site being checked, time left, and a Stop button). Checks save their status and timestamp without importing jobs or
calling an LLM. Unsupported or restricted portals stay visible with their reason.

Grab uses its public XML job feed. Atlassian uses its careers-page JSON feed, and AMD uses a
paginated iCIMS feed. All three provide descriptions in their listing responses.

More company-specific scrapers live in `backend/app/discovery/adapters/`:

| Company | Source | Detail |
|---|---|---|
| Wayfair | the careers page's JSON search (one POST, India `countryId` 10) | included in the listing |
| Deutsche Bank | the beesite JSON API behind careers.db.com (India country 81) | `/jobhtml/<id>.json` |
| IBM | `www-api.ibm.com/search/api/v2`, used by IBM's own careers search | excerpt only (job pages are WAF-protected) |
| Intuit | TalentBrew `/location/india-jobs/...` pages (robots blocks `/search-jobs/`) | JobPosting JSON-LD on the job page |
| ServiceNow | public SmartRecruiters career page HTML (the robots-disallowed API host is never called) | schema.org microdata on the job page |

TalentBrew and SmartRecruiters companies are configured in the `SITES` / `COMPANIES` maps of their modules.

### Rate limits

Limits are handled per domain, so every company on a shared platform (for example `*.myworkdayjobs.com`) counts
together. A domain that is listed in the `rate_limits` setting, or has ever answered HTTP 429, is treated as slow:
its sites run one at a time with a shared gap between requests (3 s) and download at most 50 descriptions per run.
Descriptions that are still missing are downloaded on later runs. A 429 starts a cooldown (6 h, doubling to 24 h)
during which nothing is sent to that domain; sites are not paused. Other refusals (401, 403, 406, challenge pages)
still pause the site until you resume it.

Every source keeps only engineering titles before anything is stored or downloaded (setting
`title_filters.engineering_only`, on by default). It uses the same rules as the inbox "Engineering only" toggle
(`app/discovery/engineering.py`), so sales, consulting, account and other non-engineering roles are dropped.

Some sources also filter by category or seniority on their side, so fewer listing pages are fetched. These
filters are on by default and can be changed in the site's config `options`:

| Site | Default source filter | Options |
|---|---|---|
| Amazon | engineering job categories, `is_manager[]=0`, corporate job function | `categories`, `exclude_managers`, `job_function_ids`, `source_filters: false` |
| IBM | Software Engineering, Data & Analytics, Infrastructure & Technology, Security | `categories`, `source_filters: false` |
| Deutsche Bank | Technology category; Analyst, Associate, No Corporate Title and N/A levels (skips AVP, VP, Director, MD) | `profession_categories`, `career_levels`, `source_filters: false` |

US remote locations written as "Remote - AZ" or "Remote - SF Bay Area" are treated as US jobs and not stored.
The fetch review window lists only jobs confirmed to be in India.

Anyone with a JobWatch checkout can import the shared file into their own migrated database:

```bash
cd backend
uv run python -m app.discovery.registry_import ../data/companies.json
uv run python -m app.discovery.registry_import ../data/companies.json --apply
```

The first command previews the sync. The second updates sites by company and site label, adds missing
entries, and keeps local jobs, application history, and scheduling settings. The JSON contains only
the bundled company and scraper definitions.

After editing the research CSV, regenerate the shareable watchlist from `backend/`:

```bash
uv run python -m app.discovery.registry_import ../data/companies.csv --json-for ../data/watchlist.txt > ../data/companies.json
```

The interactive review flow is intentionally manual:

1. Fetch all selected companies and inspect each expandable job description.
2. Edit/save the primary rejection and acceptance word lists and run preliminary rules.
3. Review Freshers, Not freshers, and Unmarked tabs.
4. Edit/save the model prompt, then send only Unmarked jobs to Ollama or Gemini.
5. Review Clear freshers, Not freshers, and Unclear LLM tabs before closing the window.

Rules and the model prompt are stored in the database setting `fresher_classifier`, so changes made
in the window are reused by later reviews and scheduled runs.

## Fresher classification

Local Ollama is the default when no Gemini key is configured:

```bash
ollama pull gemma3:4b
ollama serve
```

`JOBWATCH_LLM_PROVIDER=auto` selects Gemini when `JOBWATCH_GEMINI_API_KEY` is set, otherwise Ollama.
You can force `ollama`, `gemini`, or `disabled`. Provider failures produce an `unknown` verdict and
do not fail the scrape. The API returns `is_fresher_role`, `fresher_reason`, and `classified_by`, and
the Fresher filter uses the model verdict rather than a title/experience heuristic.

The classifier avoids unnecessary model calls:

- Seniority words such as Manager, Staff, Lead, Senior, Principal, Director, Head, and Architect are
  immediately marked not fresher-friendly. This title check runs before the JD download, so new senior
  listings cost no detail request (the run records a `details_skipped_title_rejection` warning).
- Explicit fresher, graduate, internship, entry-level, trainee, `0-1 years`, or "no experience
  required" wording is immediately marked fresher-friendly.
- Only ambiguous newly discovered jobs are sent to Ollama or Gemini.
