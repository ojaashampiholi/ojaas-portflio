// Pulls your recent LinkedIn posts via the Apify actor harvestapi/linkedin-profile-posts.
// Docs / current input schema: https://apify.com/harvestapi/linkedin-profile-posts
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";

const APIFY_API_TOKEN = process.env.APIFY_API_TOKEN;
const LINKEDIN_PROFILE_URL = process.env.LINKEDIN_PROFILE_URL;
const MAX_POSTS = Number(process.env.MAX_POSTS || 25);

const ACTOR = "harvestapi~linkedin-profile-posts";
const OUT_DIR = "content/generated";
const OUT_FILE = `${OUT_DIR}/linkedin-posts-raw.json`;

async function main() {
  if (!APIFY_API_TOKEN || !LINKEDIN_PROFILE_URL) {
    console.warn(
      "Missing APIFY_API_TOKEN or LINKEDIN_PROFILE_URL — skipping LinkedIn fetch, writing empty result."
    );
    await mkdir(OUT_DIR, { recursive: true });
    await writeFile(OUT_FILE, JSON.stringify([], null, 2));
    return;
  }

  const url = `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?token=${APIFY_API_TOKEN}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      targetUrls: [LINKEDIN_PROFILE_URL],
      maxPosts: MAX_POSTS,
      includeReposts: false,
      scrapeReactions: false,
      scrapeComments: false,
    }),
  });

  if (!res.ok) {
    throw new Error(`Apify request failed: ${res.status} ${await res.text()}`);
  }

  const posts = await res.json();
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(posts, null, 2));
  console.log(`Saved ${posts.length} posts to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
