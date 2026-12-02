# JobWatch browser extension

Save the job you're viewing to JobWatch in one click, and fill application forms from your resume profile.
It talks only to your own JobWatch server on `localhost`.

## Set up

1. Create a token: `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`.
2. Add it to `backend/.env` as `JOBWATCH_CAPTURE_TOKEN=...` and restart JobWatch.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick this folder.
4. Open the extension's **Options**, paste the token and press **Test connection**.

## Use

- **Save to JobWatch:** on a job page, open the extension. It shows what it read (title, company, location) and
  where from: the page's schema.org JobPosting data, a reader for LinkedIn, Naukri or Wellfound, or the page text.
  Pick a status and save. If no description is found, select the job text on the page first.
- **Fill this application form:** fills empty name, email, phone, LinkedIn, GitHub, website, school and degree
  fields from your JobWatch profile and outlines them. It never overwrites a filled field and never submits.

Site layouts change often; when a site-specific reader misses something, the generic reader still saves the page.

## Develop

`npm install && npm test` runs the page-reading and form-filling tests with jsdom. After editing, press the reload
icon on `chrome://extensions`.
