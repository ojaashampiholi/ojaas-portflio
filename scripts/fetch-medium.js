// Pulls your Medium articles via Medium's own public RSS feed — this is an
// official Medium feature (not a scrape of the page), available at
// https://medium.com/feed/@yourusername or https://medium.com/feed/your-custom-domain.
// Parsing is done with plain regex since Medium's RSS is a small, consistent
// format — swap in a real XML parser (e.g. fast-xml-parser) if it ever breaks.
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";

const MEDIUM_FEED_URL = process.env.MEDIUM_FEED_URL;
const OUT_DIR = "content/generated";
const OUT_FILE = `${OUT_DIR}/medium-articles-raw.json`;

function stripCdata(s) {
  return (s || "").replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim();
}

function stripHtml(s) {
  return (s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function parseFeed(xml) {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  return items.map((item) => {
    const get = (tag) => {
      const match = item.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
      return match ? stripCdata(match[1]) : "";
    };
    const title = get("title");
    const link = get("link");
    const pubDate = get("pubDate");
    const descriptionRaw = get("description") || get("content:encoded");
    const description = stripHtml(descriptionRaw).slice(0, 600);
    return { title, url: link, publishedAt: pubDate, description };
  });
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  if (!MEDIUM_FEED_URL) {
    console.warn("Missing MEDIUM_FEED_URL — skipping Medium fetch, writing empty result.");
    await writeFile(OUT_FILE, JSON.stringify([], null, 2));
    return;
  }

  const res = await fetch(MEDIUM_FEED_URL);
  if (!res.ok) {
    console.warn(`Medium feed request failed: ${res.status} — writing empty result.`);
    await writeFile(OUT_FILE, JSON.stringify([], null, 2));
    return;
  }

  const xml = await res.text();
  const articles = parseFeed(xml);
  await writeFile(OUT_FILE, JSON.stringify(articles, null, 2));
  console.log(`Saved ${articles.length} Medium articles to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
