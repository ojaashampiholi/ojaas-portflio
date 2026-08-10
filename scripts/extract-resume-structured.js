// structure-resume.js
// Converts extracted resume text into structured JSON.
// Input:
//   content/generated/resume-text.json
// Output:
//   content/generated/resume-structured.json

import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const GROQ_API_KEY = process.env.GROQ_API_KEY;

const MODEL = "llama-3.3-70b-versatile";

const OUT_DIR = "content/generated";
const RESUME_TEXT_FILE = `${OUT_DIR}/resume-text.json`;
const OUT_FILE = `${OUT_DIR}/resume-structured.json`;

const EMPTY = {
  experience: [],
  education: [],
  projects: [],
  skills: {
    leadership: [],
    machineLearning: [],
    programming: [],
    tools: [],
    other: [],
  },
};

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // ---------------------------------------------------------
  // Validate input
  // ---------------------------------------------------------

  if (!existsSync(RESUME_TEXT_FILE)) {
    throw new Error(
      `Resume text not found at ${RESUME_TEXT_FILE}. Run parse-resume.js first.`
    );
  }

  if (!GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY is not defined in environment variables.");
  }

  const resumeFile = JSON.parse(
    await readFile(RESUME_TEXT_FILE, "utf-8")
  );

  const resumeText = resumeFile?.text?.trim();

  if (!resumeText) {
    throw new Error("resume-text.json exists but contains no resume text.");
  }

  console.log(`Resume text length: ${resumeText.length} characters`);

  // ---------------------------------------------------------
  // Prompt
  // ---------------------------------------------------------

  const systemPrompt = `
You are an expert resume information extraction system.

Your task is to extract structured information from the supplied resume.

IMPORTANT RULES:

1. Extract ONLY information explicitly present in the resume.
2. Never invent companies, dates, responsibilities, skills, metrics, or technologies.
3. Preserve numbers and metrics exactly where possible.
4. Keep experience entries in reverse chronological order.
5. "Present" must remain "Present".
6. Do not treat projects as employment experience.
7. Do not treat education as experience.
8. Extract individual skills rather than entire sentences.
9. Preserve the meaning of the original resume.
10. Return ONLY the JSON object matching the supplied schema.
`;

  const userPrompt = `
Extract the following resume into the required structure.

RESUME:

${resumeText}
`;

  // ---------------------------------------------------------
  // Groq request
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

        // Force the model to return JSON.
        response_format: {
          type: "json_object",
        },
      }),
    }
  );

  // ---------------------------------------------------------
  // Handle API errors
  // ---------------------------------------------------------

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      `Groq request failed (${response.status}): ${errorText}`
    );
  }

  const data = await response.json();

  const rawContent = data?.choices?.[0]?.message?.content;

  if (!rawContent) {
    throw new Error(
      `Groq returned no content.\nResponse:\n${JSON.stringify(
        data,
        null,
        2
      )}`
    );
  }

  console.log("\nRaw Groq response:");
  console.log(rawContent);

  // ---------------------------------------------------------
  // Parse JSON
  // ---------------------------------------------------------

  let parsed;

  try {
    parsed = JSON.parse(rawContent);
  } catch (error) {
    console.error("\nFailed to parse Groq response as JSON.");
    console.error("Raw response:");
    console.error(rawContent);

    throw new Error(
      `Invalid JSON returned by Groq: ${error.message}`
    );
  }

  // ---------------------------------------------------------
  // Validate / normalize structure
  // ---------------------------------------------------------

  const structured = {
    experience: Array.isArray(parsed.experience)
      ? parsed.experience
      : [],

    education: Array.isArray(parsed.education)
      ? parsed.education
      : [],

    projects: Array.isArray(parsed.projects)
      ? parsed.projects
      : [],

    skills: {
      leadership: Array.isArray(parsed.skills?.leadership)
        ? parsed.skills.leadership
        : [],

      machineLearning: Array.isArray(parsed.skills?.machineLearning)
        ? parsed.skills.machineLearning
        : [],

      programming: Array.isArray(parsed.skills?.programming)
        ? parsed.skills.programming
        : [],

      tools: Array.isArray(parsed.skills?.tools)
        ? parsed.skills.tools
        : [],

      other: Array.isArray(parsed.skills?.other)
        ? parsed.skills.other
        : [],
    },
  };

  // ---------------------------------------------------------
  // Save
  // ---------------------------------------------------------

  await writeFile(
    OUT_FILE,
    JSON.stringify(structured, null, 2),
    "utf-8"
  );

  // ---------------------------------------------------------
  // Summary
  // ---------------------------------------------------------

  const skillCount =
    structured.skills.leadership.length +
    structured.skills.machineLearning.length +
    structured.skills.programming.length +
    structured.skills.tools.length +
    structured.skills.other.length;

  console.log("\nResume extraction completed successfully.");

  console.log(`Experience : ${structured.experience.length}`);
  console.log(`Education  : ${structured.education.length}`);
  console.log(`Projects   : ${structured.projects.length}`);
  console.log(`Skills     : ${skillCount}`);

  console.log(`\nOutput written to: ${OUT_FILE}`);
}

main().catch((error) => {
  console.error("\nResume structuring failed.");
  console.error(error);
  process.exit(1);
});
