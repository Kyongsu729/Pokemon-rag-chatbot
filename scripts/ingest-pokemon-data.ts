// scripts/ingest-pokemon-data.ts
import { embedMany } from "ai";
import { openai } from "@ai-sdk/openai";
import { Index } from "@upstash/vector";
import fs from "fs/promises";
import path from "path";
import pdf from "pdf-parse";
import dotenv from "dotenv";
import { randomUUID } from "crypto";

dotenv.config({ path: ".env.local" });

const PDF_FOLDER_PATH = path.join(process.cwd(), "pokemon_data");
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;

// Now Meta has a string index signature
interface Meta extends Record<string, unknown> {
  pokemonName: string;
  source: string;
  charCount: number;
  text?: string;
}

const index = new Index<Meta>({
  url: process.env.UPSTASH_VECTOR_REST_URL!,
  token: process.env.UPSTASH_VECTOR_REST_TOKEN!,
});

const embeddingModel = openai.embedding("text-embedding-3-large");

async function getTextFromPdf(filePath: string): Promise<string> {
  try {
    const buf = await fs.readFile(filePath);
    const { text } = await pdf(buf);
    return text;
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return "";
  }
}

function chunkText(
  text: string,
  pokemonName: string
): Array<{ pageContent: string; metadata: Meta }> {
  const chunks: Array<{ pageContent: string; metadata: Meta }> = [];
  for (let i = 0; i < text.length; i += CHUNK_SIZE - CHUNK_OVERLAP) {
    const slice = text.substring(i, i + CHUNK_SIZE);
    chunks.push({
      pageContent: slice,
      metadata: {
        pokemonName,
        source: `${pokemonName}.pdf`,
        charCount: slice.length,
      },
    });
  }
  return chunks;
}

async function main() {
  console.log("Starting PDF ingestion…");
  const files = await fs.readdir(PDF_FOLDER_PATH);
  const pdfs = files.filter((f) => f.endsWith(".pdf"));
  if (!pdfs.length) {
    console.log("No PDFs in pokemon_data/");
    return;
  }

  for (const file of pdfs) {
    const name = path.basename(file, ".pdf");
    console.log(`\nProcessing ${file}…`);

    const raw = await getTextFromPdf(path.join(PDF_FOLDER_PATH, file));
    if (!raw.trim()) {
      console.log("  (no text)");
      continue;
    }

    const chunks = chunkText(raw, name);
    console.log(`  ${chunks.length} chunks—generating embeddings…`);
    const { embeddings } = await embedMany({
      model: embeddingModel,
      values: chunks.map((c) => c.pageContent),
    });

    const payloads = embeddings.map((vector, i) => ({
      id: randomUUID(),
      vector,
      metadata: {
        ...chunks[i].metadata,
        text: chunks[i].pageContent,
      },
    }));

    console.log("  Upserting in batches…");
    const batchSize = 100;
    for (let i = 0; i < payloads.length; i += batchSize) {
      const batch = payloads.slice(i, i + batchSize);
      try {
        await index.upsert(batch);
        console.log(`    • batch ${i / batchSize + 1} OK`);
      } catch (err) {
        console.error("    ✗ batch error:", err);
      }
    }

    console.log(`  Done ${file}.`);
  }

  console.log("All done! Index info:", await index.info());
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
