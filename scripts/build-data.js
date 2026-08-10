import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

async function loadJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(await readFile(path, "utf-8"));
}

// LinkedIn scrapers vary in field naming across actor versions — try every
// shape we've seen rather than assuming one field name.
function extractPostUrl(p) {
  const candidates = [p.url, p.postUrl, p.link, p.linkedinUrl, p.permalink, p.postLink];
  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("http")) return c;
    if (c && typeof c === "object") {
      if (typeof c.href === "string") return c.href;
      if (typeof c.url === "string") return c.url;
    }
  }
  return null;
}

function extractPostDate(p) {
  const candidates = [p.postedAt, p.publishedAt, p.date, p.createdAt, p.time];
  for (const c of candidates) {
    if (!c) continue;
    const d = new Date(c);
    if (!isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

async function main() {
  const profile = await loadJson("content/profile.json", {});
  const links = await loadJson("content/links.json", []);
  const resumeStructured = await loadJson("content/generated/resume-structured.json", {
    experience: [],
    education: [],
    skills: [],
  });
  const rawPosts = await loadJson("content/generated/linkedin-posts-raw.json", []);
  const topics = await loadJson("content/generated/topics.json", { topics: [] });
  const mediumArticles = await loadJson("content/generated/medium-articles-raw.json", []);
  const mediumTopics = await loadJson("content/generated/medium-topics.json", { topics: [] });

  // Posts: normalize url + date, sort most-recent-first, keep only top 5.
  const posts = rawPosts
    .map((p) => ({
      text: p.text || p.content || "",
      url: extractPostUrl(p),
      publishedAt: extractPostDate(p),
      reactions: p.reactionsCount ?? p.likesCount ?? null,
    }))
    .sort((a, b) => {
      if (!a.publishedAt) return 1;
      if (!b.publishedAt) return -1;
      return new Date(b.publishedAt) - new Date(a.publishedAt);
    })
    .slice(0, 5);

  // Medium: same idea, most-recent-first, top 5.
  const articles = mediumArticles
    .map((a) => ({
      title: a.title,
      url: a.url,
      publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : null,
      description: a.description,
    }))
    .sort((a, b) => {
      if (!a.publishedAt) return 1;
      if (!b.publishedAt) return -1;
      return new Date(b.publishedAt) - new Date(a.publishedAt);
    })
    .slice(0, 5);

  const profileOut = {
    name: profile.name,
    headline: profile.headline,
    location: profile.location,
    bio: profile.bio,
    email: profile.email,
    linkedin: profile.linkedin,
    github: profile.github,
    medium: profile.medium || null,
    links,
    experience: resumeStructured.experience || [],
    education: resumeStructured.education || [],
    skills: resumeStructured.skills || [],
  };

  await writeFile("site/src/data/profile.json", JSON.stringify(profileOut, null, 2));
  await writeFile("site/src/data/posts.json", JSON.stringify(posts, null, 2));
  await writeFile("site/src/data/topics.json", JSON.stringify(topics, null, 2));
  await writeFile(
    "site/src/data/medium.json",
    JSON.stringify({ articles, topics: mediumTopics.topics || [] }, null, 2)
  );

  console.log(
    `Built site data: ${posts.length} posts, ${topics.topics?.length || 0} topics, ` +
      `${articles.length} Medium articles, ${mediumTopics.topics?.length || 0} Medium topics, ` +
      `${profileOut.experience.length} jobs, ${profileOut.education.length} education entries.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
