import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import pdfParse from "pdf-parse";

const IN_FILE = "content/resume.pdf";
const OUT_DIR = "content/generated";
const OUT_FILE = `${OUT_DIR}/resume-text.json`;

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  if (!existsSync(IN_FILE)) {
    console.warn(`${IN_FILE} not found — writing empty resume text.`);
    await writeFile(OUT_FILE, JSON.stringify({ text: "" }, null, 2));
    return;
  }

  const buffer = await readFile(IN_FILE);
  const parsed = await pdfParse(buffer);
  await writeFile(OUT_FILE, JSON.stringify({ text: parsed.text }, null, 2));
  console.log(`Extracted ${parsed.text.length} characters from ${IN_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
