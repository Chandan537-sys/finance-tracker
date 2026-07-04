"use client";

import { useState, useRef, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import { useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import ReactMarkdown from "react-markdown";
import Image from "next/image";
import { MessageSquare, X, Send, User as UserIcon, Loader2 } from "lucide-react";

export default function ChatBot() {
  const { user, isSignedIn } = useUser();
  const userId = user?.id;
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [showFabLabel, setShowFabLabel] = useState(true);
  const messagesEndRef = useRef(null);

  // Hide FAB label when the user clicks anywhere on the document
  useEffect(() => {
    const handleDocumentClick = () => {
      setShowFabLabel(false);
    };
    
    // Add event listener
    document.addEventListener("click", handleDocumentClick);
    
    // Cleanup
    return () => document.removeEventListener("click", handleDocumentClick);
  }, []);

  const [input, setInput] = useState("");
  const { messages, status, sendMessage, setMessages } = useChat({
    api: "/api/chat",
    body: {
      currentPath: pathname,
    },
  });

  // Load chat history from localStorage on mount
  useEffect(() => {
    if (!userId || !setMessages) return;
    const stored = localStorage.getItem(`laxmi_chat_${userId}`);
    if (stored) {
      try {
        const { storedMessages, timestamp } = JSON.parse(stored);
        // Check if history is less than 24 hours old
        if (Date.now() - timestamp < 24 * 60 * 60 * 1000) {
          setMessages(storedMessages);
        } else {
          localStorage.removeItem(`laxmi_chat_${userId}`);
        }
      } catch (e) {
        console.error("Failed to parse chat history", e);
      }
    }
  }, [userId, setMessages]);

  // Save chat history to localStorage whenever messages change
  useEffect(() => {
    if (userId && messages.length > 0) {
      localStorage.setItem(
        `laxmi_chat_${userId}`,
        JSON.stringify({
          storedMessages: messages,
          timestamp: Date.now(),
        })
      );
    }
  }, [messages, userId]);

  const isLoading = status === "submitted" || status === "streaming";

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    if (sendMessage) {
      sendMessage({ text: input });
    }
    setInput("");
  };

  // Auto-scroll to bottom of messages
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  if (!isSignedIn) return null;

  return (
    <>
      {/* Floating Action Button */}
      <button
        onClick={(e) => {
          e.stopPropagation(); // Prevent document click from firing if they click the button directly
          setIsOpen(true);
        }}
        className={`group fixed bottom-6 right-6 p-4 rounded-full bg-emerald-950 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.3)] hover:bg-emerald-900 hover:scale-105 transition-all duration-500 z-40 flex items-center ${
          isOpen ? "scale-0 opacity-0 pointer-events-none" : "scale-100 opacity-100"
        }`}
      >
        <Image src="/logo1.svg" alt="Open Chat" width={24} height={24} className="shrink-0" />
        <span
          className={`font-semibold text-emerald-50 whitespace-nowrap overflow-hidden transition-all duration-700 ease-in-out group-hover:max-w-[120px] group-hover:opacity-100 group-hover:ml-3 ${
            showFabLabel ? "max-w-[120px] opacity-100 ml-3" : "max-w-0 opacity-0 ml-0"
          }`}
        >
          Ask LAXMI
        </span>
      </button>

      {/* Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-transparent"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Slide-over Panel */}
      <div
        className={`fixed top-0 right-0 h-full w-full sm:w-96 bg-zinc-50 dark:bg-zinc-950 border-l border-border shadow-2xl transform transition-transform duration-300 z-50 flex flex-col ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-zinc-50 dark:bg-zinc-950">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center p-1">
              <Image src="/logo1.svg" alt="LAXMI" width={20} height={20} />
            </div>
            <div>
              <h3 className="font-bold text-foreground">LAXMI AI</h3>
              <p className="text-xs text-muted-foreground">Ask me about your finances</p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-2 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3 opacity-50">
              <Image src="/logo1.svg" alt="LAXMI" width={48} height={48} className="opacity-50" />
              <p className="text-sm text-muted-foreground px-4">
                Hi! I'm LAXMI. Ask me to analyze your spending, check balances, or review group trips.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 max-w-full ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${
                    m.role === "user" ? "bg-emerald-500" : "bg-muted border border-border"
                  }`}
                >
                  {m.role === "user" ? (
                    <UserIcon className="w-4 h-4 text-zinc-950" />
                  ) : (
                    <Image src="/logo1.svg" alt="LAXMI" width={20} height={20} />
                  )}
                </div>
                <div
                  className={`px-4 py-3 rounded-2xl max-w-[75%] whitespace-pre-wrap break-words text-sm ${
                    m.role === "user"
                      ? "bg-emerald-500 text-zinc-950 rounded-tr-sm"
                      : "bg-muted border border-border text-foreground rounded-tl-sm"
                  }`}
                >
                  <div className={`prose prose-sm max-w-none ${m.role === "user" ? "prose-invert prose-p:text-zinc-950 prose-headings:text-zinc-950" : "dark:prose-invert"}`}>
                    {m.content ? (
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    ) : (
                      m.parts && m.parts.map((p, i) => (
                        <ReactMarkdown key={i}>{p.text}</ReactMarkdown>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          {isLoading && messages.length > 0 && messages[messages.length - 1].role === "user" && (
            <div className="flex gap-3 max-w-full flex-row">
              <div className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center bg-muted border border-border">
                <Image src="/logo1.svg" alt="LAXMI" width={20} height={20} />
              </div>
              <div className="px-4 py-3 rounded-2xl max-w-[75%] bg-muted border border-border text-foreground rounded-tl-sm flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                <span className="text-xs text-muted-foreground">Thinking...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-border bg-zinc-50 dark:bg-zinc-950">
          <form
            onSubmit={handleCustomSubmit}
            className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-border p-1.5 rounded-full shadow-inner"
          >
            <input
              type="text"
              value={input || ""}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything..."
              className="flex-1 bg-transparent border-none focus:outline-none px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input?.trim()}
              className="w-10 h-10 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center hover:bg-emerald-400 disabled:opacity-50 transition-all cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4 ml-0.5" />
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
