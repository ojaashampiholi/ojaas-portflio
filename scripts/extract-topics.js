// Sends your posts + resume text to Groq and asks for a structured list of
// topics/interests. Rotates between a couple of open-source models on Groq
// so no single model/rate-limit is a single point of failure.
// Current model catalog: https://console.groq.com/docs/models (check before
// relying on this — model names/availability change).
import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const MODEL_ROTATION = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

const OUT_DIR = "content/generated";
const OUT_FILE = `${OUT_DIR}/topics.json`;

async function loadJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(await readFile(path, "utf-8"));
}

function pickModel() {
  // Rotate by ISO week number so consecutive weekly runs alternate models.
  const week = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
  return MODEL_ROTATION[week % MODEL_ROTATION.length];
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const posts = await loadJson("content/generated/linkedin-posts-raw.json", []);
  const resume = await loadJson("content/generated/resume-text.json", { text: "" });

  const postsText = posts
    .map((p) => p.text || p.content || "")
    .filter(Boolean)
    .join("\n---\n")
    .slice(0, 12000); // keep the prompt bounded

  if (!GROQ_API_KEY || (!postsText && !resume.text)) {
    console.warn("Missing GROQ_API_KEY or no source text — writing empty topics.");
    await writeFile(OUT_FILE, JSON.stringify({ topics: [] }, null, 2));
    return;
  }

  const model = pickModel();
  const prompt = `Based on the LinkedIn posts and resume text below, list 6-10 topics this
person is genuinely interested in or active in professionally. Return ONLY
valid JSON, no markdown, no commentary, in this exact shape:
{"topics": [{"label": "short topic name", "weight": 1-10}]}

RESUME TEXT:
${resume.text.slice(0, 4000)}

LINKEDIN POSTS:
${postsText}`;

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
    }),
  });

  if (!res.ok) {
    throw new Error(`Groq request failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const raw = data.choices?.[0]?.message?.content?.trim() || "{}";

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn("Model didn't return clean JSON, saving raw text instead.");
    parsed = { topics: [], raw };
  }

  parsed.generatedWith = model;
  parsed.generatedAt = new Date().toISOString();

  await writeFile(OUT_FILE, JSON.stringify(parsed, null, 2));
  console.log(`Saved topics (model: ${model}) to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
