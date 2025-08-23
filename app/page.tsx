"use client";

import { useChat, Message } from "ai/react";
import { useEffect, useRef } from "react";
import { SendHorizontal, Loader2 } from "lucide-react"; // Import icons
import Image from "next/image";

export default function ChatPage() {
  const { messages, input, handleInputChange, handleSubmit, isLoading, error } =
    useChat({ api: "/api/chat" });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Ensure pokesv.jpg is in your project's public/ folder
  const backgroundStyle = {
    backgroundImage: "url('/pokesv.jpg')",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    fontFamily: "'Poppins', sans-serif", // Apply Poppins font globally here or in a CSS file
  };

  return (
    <div
      className="flex flex-col items-center justify-center min-h-screen p-4 selection:bg-red-500 selection:text-white"
      style={backgroundStyle}
    >
      <div className="flex flex-col w-full max-w-2xl bg-white/20 backdrop-blur-xl rounded-3xl shadow-2xl overflow-hidden h-[calc(100vh-100px)] sm:h-[85vh] max-h-[800px]">
        <header className="px-6 py-5 bg-gradient-to-r from-rose-500 via-red-500 to-orange-500 shadow-md">
          <h1 className="text-3xl md:text-4xl font-extrabold text-white text-center tracking-tight">
            Pokémon RAG Chatbot
          </h1>
        </header>

        <div
          ref={chatContainerRef}
          className="flex-grow px-4 sm:px-6 py-4 overflow-y-auto space-y-4 scroll-smooth"
        >
          {messages.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center h-full">
              <Image
                width={24}
                height={24}
                src="/pokeball.png"
                alt="Pokeball"
                className="w-24 h-24 opacity-50 mb-4"
              />{" "}
              {/* Optional: Add a Pokeball icon */}
              <p className="text-center text-white/70 italic text-lg">
                Ask me anything about Pokémon!
              </p>
              <p className="text-center text-white/60 text-sm mt-1">
                (e.g., &quot;What are Pikachu weaknesses?&quot;)
              </p>
            </div>
          )}
          {messages.map((m: Message) => (
            <div
              key={m.id}
              className={`flex ${
                m.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`relative max-w-xs lg:max-w-md xl:max-w-lg px-5 py-3 rounded-2xl shadow-lg transition-all duration-300 ease-in-out ${
                  m.role === "user"
                    ? "bg-gradient-to-br from-sky-500 to-indigo-600 text-white rounded-br-none"
                    : "bg-slate-50 text-slate-800 rounded-bl-none"
                }`}
              >
                <span className="block text-xs font-semibold capitalize opacity-80 mb-1">
                  {m.role === "assistant" ? "PokéBot" : m.role}
                </span>
                <p className="mt-1 whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                  {m.content}
                </p>
              </div>
            </div>
          ))}
          {isLoading &&
            messages.length > 0 &&
            messages[messages.length - 1].role === "user" && (
              <div className="flex justify-start">
                <div className="max-w-xs lg:max-w-md px-5 py-3 bg-slate-50 text-slate-800 rounded-2xl rounded-bl-none shadow-lg animate-pulse">
                  <span className="block text-xs font-semibold capitalize opacity-80 mb-1">
                    PokéBot
                  </span>
                  <div className="flex items-center mt-1">
                    <Loader2 className="w-4 h-4 mr-2 animate-spin text-slate-500" />
                    <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                      Thinking...
                    </p>
                  </div>
                </div>
              </div>
            )}
          <div ref={messagesEndRef} /> {/* For auto-scrolling */}
        </div>

        {error && (
          <div className="px-6 py-3 text-sm text-red-100 bg-red-700/80 backdrop-blur-sm">
            <p className="font-semibold">Oops! Something went wrong:</p>
            <p className="mt-1">{error.message}</p>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 px-4 py-3 border-t border-white/20 bg-white/25 backdrop-blur-md"
        >
          <input
            className="flex-grow px-5 py-3 rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-400/80 bg-white/80 placeholder-slate-500 text-slate-800 shadow-sm transition-shadow focus:shadow-md"
            value={input}
            placeholder="Ask about a Pokémon..."
            onChange={handleInputChange}
            disabled={isLoading}
            aria-label="Chat input"
          />
          <button
            type="submit"
            className="p-3 rounded-full text-white transition-all duration-200 ease-in-out
                       enabled:bg-gradient-to-br enabled:from-sky-500 enabled:to-indigo-600 enabled:hover:from-sky-400 enabled:hover:to-indigo-500
                       disabled:bg-slate-300 disabled:cursor-not-allowed
                       focus:outline-none focus:ring-2 focus:ring-indigo-400/80 focus:ring-offset-2 focus:ring-offset-white/30"
            disabled={isLoading || !input.trim()}
            aria-label="Send message"
          >
            {isLoading ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <SendHorizontal className="w-6 h-6" />
            )}
          </button>
        </form>
      </div>
      <footer className="mt-6 text-xs sm:text-sm text-white/70 text-center">
        Powered by Vercel AI SDK, OpenAI, and Upstash Vector.
        <br />
        Pokémon data is vast and varied; accuracy may differ.
      </footer>
    </div>
  );
}
