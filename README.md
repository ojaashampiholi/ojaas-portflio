# Portfolio site scaffold

Static portfolio deployed to GitHub Pages, auto-refreshed weekly with your
latest LinkedIn posts, Medium articles, and structured resume data, plus an
LLM-generated "topics I'm interested in" section for both LinkedIn and
Medium content.

## One-time setup

1. **Rename this repo** to `YOUR_USERNAME.github.io` on GitHub (must match
   exactly — that's what makes the site live at the domain root instead of
   `YOUR_USERNAME.github.io/repo-name`).

2. **Replace every `YOUR_USERNAME` placeholder** in this repo:
   - `site/astro.config.mjs` (`site:` field)
   - `content/profile.json` (`github` field)
   - This README

3. **Add your real content**:
   - Drop your resume PDF at `content/resume.pdf` — job history, tenure,
     education, and skills are all parsed from this automatically, you
     don't need to type them into `profile.json`
   - Fill in `content/profile.json` with your name, headline, bio, and
     contact/social links (identity fields only)
   - Optionally add extra links/projects to `content/links.json`

4. **Add repo secrets** (Settings → Secrets and variables → Actions):
   - `APIFY_API_TOKEN` — from your Apify account
   - `GROQ_API_KEY` — from console.groq.com
   - `LINKEDIN_PROFILE_URL` — your public LinkedIn profile URL, e.g.
     `https://www.linkedin.com/in/yourname/`
   - `MEDIUM_FEED_URL` — your Medium RSS feed, e.g.
     `https://medium.com/feed/@yourusername` (or
     `https://medium.com/feed/your-custom-domain` if you use one)

5. **Enable GitHub Pages**: Settings → Pages → Source → "GitHub Actions"

6. Push to `main`. The workflow will run automatically (and weekly after
   that, via cron), pulling posts and articles, extracting topics,
   structuring your resume, and deploying the site.

## Local testing

```bash
npm install                    # installs dotenv, pdf-parse for the pipeline scripts
cp .env.example .env           # then fill in real values
```

Edit `.env`:
```
APIFY_API_TOKEN=your_real_token
GROQ_API_KEY=your_real_key
LINKEDIN_PROFILE_URL=https://www.linkedin.com/in/yourname/
MEDIUM_FEED_URL=https://medium.com/feed/@yourusername
```

Add your resume:
```bash
cp ~/path/to/your-resume.pdf content/resume.pdf
```

Run the pipeline step by step (each writes to `content/generated/` or
`site/src/data/`, so you can inspect the output between steps):

```bash
node scripts/fetch-linkedin.js          # → content/generated/linkedin-posts-raw.json
node scripts/fetch-medium.js            # → content/generated/medium-articles-raw.json
node scripts/parse-resume.js            # → content/generated/resume-text.json
node scripts/extract-resume-structured.js  # → content/generated/resume-structured.json
node scripts/extract-topics.js          # → content/generated/topics.json
node scripts/extract-medium-topics.js   # → content/generated/medium-topics.json
node scripts/build-data.js              # → site/src/data/{profile,posts,topics,medium}.json
```

Or run them all at once: `npm run pipeline`

Any script with a missing key just warns and writes an empty/fallback result
rather than crashing — so you can test the site with placeholder data before
your API keys are ready.

Then run the actual site:

```bash
cd site
npm install
npm run dev        # http://localhost:4321 — live reload
```

Before trusting a deploy, also test the real production build (dev mode can
hide build errors):

```bash
npm run build
npm run preview    # serves the actual dist/ output
```

## What's automated vs. hand-maintained

**Automated by the pipeline:**
- Job history, tenure, education, skills — parsed from `content/resume.pdf`
- LinkedIn posts — top 5, most recent first, real clickable links
- Medium articles — top 5, most recent first
- "Currently interested in" topics — from LinkedIn posts + resume
- Top 5 Medium topics — from your Medium writing specifically

**You maintain by hand:**
- `content/resume.pdf` — replace when it changes
- `content/profile.json` — name, headline, bio, location, contact/social
  links only
- `content/links.json` — anything else you want featured

## Notes / things to double check before relying on this

- The Apify actor used is `harvestapi/linkedin-profile-posts`. Actor
  behavior, pricing, and input schema can change — check
  https://apify.com/harvestapi/linkedin-profile-posts before your first real
  run.
- `withastro/action` (used in the deploy workflow) is Astro's official
  GitHub Pages action — check https://github.com/withastro/action for the
  current recommended workflow syntax, as it does evolve.
- Medium's RSS feed is parsed with plain regex rather than a full XML
  parser — works fine against Medium's current feed format, but if Medium
  changes it, swap in a real parser (e.g. `fast-xml-parser`).
- LinkedIn scraping sits in a legal gray area under LinkedIn's ToS, even
  when done cookie-free against your own public profile. Risk sits with
  Apify's infrastructure rather than your account, but it's worth knowing.
- The weekly cron only re-runs the pipeline — it can't add new content by
  itself. You still need to update `content/resume.pdf` yourself when it
  changes.
