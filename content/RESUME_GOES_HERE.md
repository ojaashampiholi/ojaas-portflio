Put your resume as `content/resume.pdf` in this folder.

`scripts/parse-resume.js` extracts the raw text, and
`scripts/extract-resume-structured.js` sends that text to Groq to pull out
structured job history (title, company, tenure, highlights), education, and
skills automatically. You don't need to type these into `profile.json`
manually anymore — just keep your resume PDF up to date and the pipeline
regenerates everything else.

`profile.json` only holds identity fields now: name, headline, bio,
location, and your contact/social links.
