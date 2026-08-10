// extract-medium-topics.js
// Separate from extract-topics.js on purpose.
// Produces the top 5 topics specifically from Medium writing.
// Input:
//   content/generated/medium-articles-raw.json
// Output:
//   content/generated/medium-topics.json

import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const GROQ_API_KEY = process.env.GROQ_API_KEY;

const MODEL = "llama-3.3-70b-versatile";

const OUT_DIR = "content/generated";
const ARTICLES_FILE = `${OUT_DIR}/medium-articles-raw.json`;
const OUT_FILE = `${OUT_DIR}/medium-topics.json`;

const EMPTY = {
  topics: [],
};

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // ---------------------------------------------------------
  // Load Medium articles
  // ---------------------------------------------------------

  if (!existsSync(ARTICLES_FILE)) {
    throw new Error(
      `Medium articles file not found: ${ARTICLES_FILE}`
    );
  }

  const articles = JSON.parse(
    await readFile(ARTICLES_FILE, "utf-8")
  );

  if (!Array.isArray(articles)) {
    throw new Error(
      "medium-articles-raw.json does not contain an array."
    );
  }

  if (articles.length === 0) {
    console.warn("No Medium articles found.");

    await writeFile(
      OUT_FILE,
      JSON.stringify(EMPTY, null, 2),
      "utf-8"
    );

    return;
  }

  console.log(`Found ${articles.length} Medium articles.`);

  // ---------------------------------------------------------
  // Build article context
  // ---------------------------------------------------------
  //
  // Use more than just the description when available.
  // Different Medium scrapers use different field names, so
  // support several common possibilities.
  //

  const articleText = articles
    .map((article, index) => {
      const title = article.title || "";
      const description =
        article.description ||
        article.subtitle ||
        article.summary ||
        "";

      const content =
        article.content ||
        article.body ||
        article.text ||
        "";

      return `
ARTICLE ${index + 1}

TITLE:
${title}

DESCRIPTION:
${description}

CONTENT:
${content}
`.trim();
    })
    .join("\n\n-------------------------\n\n");

  // Prevent excessively large requests while still giving the
  // model substantially more context than title + description.
  const MAX_CHARS = 30000;
  const text = articleText.slice(0, MAX_CHARS);

  console.log(
    `Sending ${text.length} characters of Medium content to Groq.`
  );

  if (!text.trim()) {
    console.warn("Medium articles contain no usable text.");

    await writeFile(
      OUT_FILE,
      JSON.stringify(EMPTY, null, 2),
      "utf-8"
    );

    return;
  }

  if (!GROQ_API_KEY) {
    throw new Error(
      "GROQ_API_KEY is not defined in environment variables."
    );
  }

  // ---------------------------------------------------------
  // Prompt
  // ---------------------------------------------------------

  const systemPrompt = `
You are an expert content taxonomy and topic extraction system.

Analyze the person's Medium writing and identify the five strongest
recurring topics they write about.

IMPORTANT RULES:

1. Base topics ONLY on the supplied Medium articles.
2. Do not invent interests that are not supported by the articles.
3. Look for recurring themes across multiple articles.
4. Prefer meaningful topic categories over individual keywords.
5. Merge closely related topics into one broader topic.
6. Avoid generic labels such as "Technology", "Business", "Writing",
   or "Articles" unless the content genuinely supports them as a
   meaningful recurring theme.
7. Topic labels should be short and suitable for displaying on a
   personal website.
8. Use 1-10 weights.
9. Weight should represent how strongly the person's Medium writing
   supports that topic:
      10 = dominant recurring topic
      8-9 = very strong recurring topic
      6-7 = clearly recurring topic
      4-5 = moderate presence
      1-3 = weak presence
10. Return exactly 5 topics when there are enough articles to support
    five distinct topics.
11. If fewer than five meaningful topics are supported by the articles,
    return only the topics that are actually supported.
12. Return ONLY valid JSON.
`;

  const userPrompt = `
Analyze these Medium articles and identify the strongest recurring
topics in this person's writing.

Return the topics in descending order of relevance.

MEDIUM ARTICLES:

${text}
`;

  // ---------------------------------------------------------
  // Groq API request
  // ---------------------------------------------------------

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },

      body: JSON.stringify({
        model: MODEL,

        messages: [
          {
            role: "system",
            content: systemPrompt,
          },
          {
            role: "user",
            content: userPrompt,
          },
        ],

        temperature: 0,

        // IMPORTANT:
        // Force Groq to return a JSON object.
        response_format: {
          type: "json_object",
        },
      }),
    }
  );

  // ---------------------------------------------------------
  // API error handling
  // ---------------------------------------------------------

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      `Groq request failed (${response.status}): ${errorText}`
    );
  }

  const data = await response.json();

  const raw = data?.choices?.[0]?.message?.content?.trim();

  if (!raw) {
    throw new Error(
      `Groq returned an empty response.\n\n${JSON.stringify(
        data,
        null,
        2
      )}`
    );
  }

  console.log("\nRaw Groq response:");
  console.log(raw);

  // ---------------------------------------------------------
  // Parse JSON
  // ---------------------------------------------------------

  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    console.error("\nInvalid JSON returned by Groq:");
    console.error(raw);

    throw new Error(
      `Could not parse Groq response as JSON: ${error.message}`
    );
  }

  // ---------------------------------------------------------
  // Validate topics
  // ---------------------------------------------------------

  if (!Array.isArray(parsed.topics)) {
    throw new Error(
      `Groq response does not contain a valid "topics" array.\n\n${raw}`
    );
  }

  const topics = parsed.topics
    .filter((topic) => {
      return (
        topic &&
        typeof topic.label === "string" &&
        topic.label.trim() &&
        typeof topic.weight === "number"
      );
    })
    .map((topic) => ({
      label: topic.label.trim(),
      weight: Math.max(
        1,
        Math.min(10, Math.round(topic.weight))
      ),
    }))
    .slice(0, 5);

  // ---------------------------------------------------------
  // Save
  // ---------------------------------------------------------

  const output = {
    topics,
  };

  await writeFile(
    OUT_FILE,
    JSON.stringify(output, null, 2),
    "utf-8"
  );

  console.log(
    `\nSaved ${topics.length} Medium topics to ${OUT_FILE}`
  );

  for (const topic of topics) {
    console.log(
      `  - ${topic.label} (${topic.weight}/10)`
    );
  }

  // Warn rather than silently pretending everything worked.
  if (topics.length === 0) {
    console.warn(
      "\nWARNING: Groq returned no usable topics."
    );
  }
}

main().catch((error) => {
  console.error("\nMedium topic extraction failed.");
  console.error(error);
  process.exit(1);
});
