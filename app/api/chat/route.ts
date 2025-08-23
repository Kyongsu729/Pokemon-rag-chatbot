// app/api/chat/route.ts
import { CoreMessage, streamText } from "ai";
import { openai } from "@ai-sdk/openai"; // Vercel AI SDK's OpenAI provider
import { Index } from "@upstash/vector";
import { embed } from "ai"; // Vercel AI SDK helper for embeddings

// --- Environment Variables ---
// These should be set in your .env.local file for local development
// or in your Vercel project settings for deployment.
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const UPSTASH_VECTOR_REST_URL = process.env.UPSTASH_VECTOR_REST_URL;
const UPSTASH_VECTOR_REST_TOKEN = process.env.UPSTASH_VECTOR_REST_TOKEN;

// --- Basic Validation for Environment Variables ---
if (!OPENAI_API_KEY) {
  throw new Error("Missing environment variable: OPENAI_API_KEY");
}
if (!UPSTASH_VECTOR_REST_URL || !UPSTASH_VECTOR_REST_TOKEN) {
  throw new Error(
    "Missing Upstash Vector environment variables: UPSTASH_VECTOR_REST_URL or UPSTASH_VECTOR_REST_TOKEN"
  );
}

// --- Initialize OpenAI Embedding Model ---
// We use the same model for querying as we did for ingestion.
const embeddingModel = openai.embedding("text-embedding-ada-002");

// --- Initialize Upstash Vector Index ---
const upstashIndex = new Index({
  url: UPSTASH_VECTOR_REST_URL,
  token: UPSTASH_VECTOR_REST_TOKEN,
  // cache: false // Consider disabling cache during active development if you see stale data
});

// --- Constants for RAG ---
const TOP_K_RESULTS = 5; // Number of relevant chunks to retrieve
const SIMILARITY_THRESHOLD = 0.75; // Minimum similarity score to consider a chunk relevant (adjust as needed)

export async function POST(req: Request) {
  try {
    // 1. --- Extract User Query from Request ---
    // The messages array contains the conversation history.
    const { messages }: { messages: CoreMessage[] } = await req.json();

    // Get the last message from the user as the current query.
    const userQueryMessage = messages[messages.length - 1];
    if (!userQueryMessage || userQueryMessage.role !== "user") {
      return new Response(
        JSON.stringify({
          error: "No user query found or last message is not from user.",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
    const userQuery = userQueryMessage.content as string; // Type assertion

    if (!userQuery.trim()) {
      return new Response(JSON.stringify({ error: "Query is empty." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // 2. --- Generate Embedding for the User Query ---
    console.log(
      `[API] Embedding user query: "${userQuery.substring(0, 50)}..."`
    );
    const { embedding: queryEmbedding } = await embed({
      model: embeddingModel,
      value: userQuery,
    });
    console.log("[API] Query embedding generated.");

    // 3. --- Query Vector Database for Relevant Context ---
    console.log("[API] Querying Upstash Vector...");
    const queryResult = await upstashIndex.query({
      vector: queryEmbedding,
      topK: TOP_K_RESULTS,
      includeMetadata: true, // We need metadata to get the text chunks
      includeVectors: false, // We don't need the vectors themselves in the result here
    });
    console.log(queryResult);
    console.log(`[API] Upstash Vector returned ${queryResult.length} results.`);

    // Filter results by similarity score and extract text content
    const relevantChunks = queryResult
      .filter((item) => item.score >= SIMILARITY_THRESHOLD)
      .map((item) => (item.metadata?.text as string) || "") // Ensure metadata.text is a string
      .filter(Boolean); // Remove any empty strings

    const context = relevantChunks.join("\n\n---\n\n"); // Join chunks with a separator
    console.log(
      `[API] Constructed context with ${relevantChunks.length} relevant chunks.`
    );
    if (relevantChunks.length === 0) {
      console.log("[API] No relevant chunks found above similarity threshold.");
    } else {
      console.log(
        `[API] First relevant chunk preview: "${relevantChunks[0].substring(
          0,
          100
        )}..."`
      );
    }

    // 4. --- Construct the Prompt for the LLM ---
    // This is a crucial part of RAG: instructing the LLM how to behave.
    const systemPrompt = `You are a helpful Pokémon expert AI assistant. Your knowledge is based on a set of Pokémon data files.
Answer the user's questions accurately based only on the following context.
Be concise and directly answer the question using the context. If quoting, make it clear.

Context from Pokémon data files:
${
  context.length > 0
    ? context
    : "No relevant information was found in the documents for this specific query."
}
`;

    // Prepare messages for the LLM: System prompt + latest user query.
    // For RAG, it's often effective to just use the system prompt (with context) and the current user query,
    // rather than the full chat history, to keep the LLM focused on the provided context.
    // However, you can include more history if needed for conversational flow.
    const llmMessages: CoreMessage[] = [
      { role: "system", content: systemPrompt },
      // { role: 'user', content: userQuery } // Simplest form: just the current query
      // Or, include some recent history if it helps:
      ...messages.slice(-3), // e.g., last 3 messages, or just the last one.
      // Ensure the last message is indeed the user's current query.
    ];
    // If messages already contains the latest userQueryMessage, you might not need to add it again explicitly
    // depending on how you structure llmMessages. The useChat hook usually sends history.
    // The provided 'messages' from useChat already includes the latest user query.

    console.log("[API] Sending request to LLM with constructed prompt.");

    // 5. --- Call the LLM using Vercel AI SDK for a Streaming Response ---
    const result = await streamText({
      // model: openai('gpt-3.5-turbo'), // A good default and cost-effective option
      model: openai("gpt-4o"), // More capable model
      messages: llmMessages,
      temperature: 0.3, // Lower temperature for more factual, less creative responses based on context
      // maxTokens: 500, // Optional: limit response length
    });

    console.log("[API] Streaming response from LLM.");
    // 6. --- Return the Streaming Response ---
    // The toAIStreamResponse() method converts the LLM's streaming output
    // into a format that the Vercel AI SDK useChat hook can consume.
    return result.toDataStreamResponse();
  } catch (error) {
    console.error("[Chat API Error]", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred.";
    // Ensure you are returning a Response object for errors too
    return new Response(
      JSON.stringify({
        error: "Failed to process chat request.",
        details: errorMessage,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
