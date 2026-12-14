"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatAction {
  tool: string;
  args: Record<string, unknown>;
  result?: unknown;
  error?: string;
}

interface StreamEvent {
  type: "token" | "done" | "error";
  content?: string;
  response?: string;
  actions?: ChatAction[];
}

export default function ChatAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [periodo, setPeriodo] = useState<
    "semanal" | "mensal" | "bimestral" | "trimestral" | "semestral" | "anual" | "todo"
  >("mensal");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);

    // Add a placeholder for the streaming response
    const assistantMsgIndex = messages.length;
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      // Use proxy in production, direct backend in development
      const isProduction = process.env.NODE_ENV === "production";
      const baseUrl = isProduction ? "" : (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000");
      const endpoint = isProduction ? "/api/proxy/chat/stream" : "/api/chat/stream";

      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: userMsg }], periodo }),
        credentials: "include",
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event: StreamEvent = JSON.parse(line.slice(6));
              if (event.type === "token" && event.content) {
                // Append token to the assistant message
                setMessages((prev) => {
                  const next = [...prev];
                  next[assistantMsgIndex] = {
                    ...next[assistantMsgIndex],
                    content: next[assistantMsgIndex].content + event.content!,
                  };
                  return next;
                });
              } else if (event.type === "done") {
                if (event.response) {
                  // Fallback response (non-streaming)
                  setMessages((prev) => {
                    const next = [...prev];
                    next[assistantMsgIndex] = {
                      ...next[assistantMsgIndex],
                      content: event.response!,
                    };
                    return next;
                  });
                }
                // Streaming complete - nothing more to do
                setLoading(false);
                return;
              } else if (event.type === "error" && event.content) {
                setMessages((prev) => {
                  const next = [...prev];
                  next[assistantMsgIndex] = {
                    ...next[assistantMsgIndex],
                    content: event.content!,
                  };
                  return next;
                });
                setLoading(false);
                return;
              }
            } catch {
              // Ignore parse errors for incomplete lines
            }
          }
        }
      }
    } catch (err) {
      console.error("Chat stream error:", err);
      setMessages((prev) => {
        const next = [...prev];
        next[assistantMsgIndex] = {
          ...next[assistantMsgIndex],
          content: err instanceof DOMException && err.name === "AbortError"
            ? "O pedido demorou demasiado. Tenta novamente."
            : "Erro de ligação. Tenta novamente.",
        };
        return next;
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const quickActions = [
    { label: "Total este mês", msg: "Qual o meu total de gastos este mês?" },
    { label: "Listar despesas", msg: "Mostra as minhas despesas" },
    { label: "Ajuda", msg: "O que podes fazer?" },
  ];

  // Toggle Button - fixed to viewport
  const toggleButton = (
    <button
      onClick={() => setIsOpen(!isOpen)}
      className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full liquid-control flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:ring-offset-2"
      aria-label={isOpen ? "Fechar chat" : "Abrir assistente"}
      aria-expanded={isOpen}
    >
      {isOpen ? (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      ) : (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      )}
    </button>
  );

  // Chat Window - fixed positioning with mobile fullscreen sheet
  const chatWindow = isOpen && (
    <div
      ref={messagesContainerRef}
      className={`
        fixed z-[var(--z-modal)] flex flex-col glass-card shadow-[var(--shadow-xl)]
        inset-x-0 bottom-0 h-[85vh] rounded-t-[24px]
        max-md:bg-[#080b10]/82 max-md:backdrop-blur-2xl max-md:backdrop-saturate-150 max-md:border-white/20 max-md:shadow-[0_24px_60px_rgba(0,0,0,0.85)]
        max-md:bottom-24
        sm:inset-auto sm:bottom-20 sm:right-4 sm:h-[500px] sm:w-[400px] sm:rounded-[24px]
        animate-slide-up overflow-hidden
      `}
      role="dialog"
      aria-label="Assistente Financeiro"
      aria-modal="true"
      style={{
        WebkitBackdropFilter: "blur(32px) saturate(150%)",
      }}
    >
      <style jsx>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header */}
      <header className="flex items-center justify-between p-3 sm:p-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-white truncate">Assistente Financeiro</h3>
            <p className="text-xs text-white/40 truncate">Powered by Gemini</p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="p-3 rounded-[var(--radius-md)] text-white/50 hover:text-white hover:bg-white/10 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center flex-shrink-0"
          aria-label="Fechar chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      {/* Period Selector */}
      <div className="px-3 sm:px-4 py-2 border-b border-white/10 shrink-0">
        <label htmlFor="chat-periodo" className="text-xs font-medium text-white/60 mr-2">
          Período:
        </label>
        <select
          id="chat-periodo"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as typeof periodo)}
          className="glass-input text-sm px-4 py-2 w-full sm:w-auto"
        >
          <option value="semanal">Semanal (7 dias)</option>
          <option value="mensal">Mensal (30 dias)</option>
          <option value="bimestral">Bimestral (60 dias)</option>
          <option value="trimestral">Trimestral (90 dias)</option>
          <option value="semestral">Semestral (180 dias)</option>
          <option value="anual">Anual (365 dias)</option>
          <option value="todo">Todo o histórico</option>
        </select>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-3" ref={messagesContainerRef}>
        {messages.length === 0 && (
          <div className="text-center text-white/40 py-8">
            <p className="font-medium">Olá! Como posso ajudar?</p>
            <p className="text-sm mt-1">Pergunta-me sobre os teus gastos ou pede para adicionar/remover despesas.</p>
          </div>
        )}
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-[var(--radius-xl)] px-4 py-2.5 ${
                msg.role === "user"
                  ? "bg-indigo-500/20 text-white rounded-br-none"
                  : "bg-white/5 text-white rounded-bl-none"
              }`}
            >
              <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-white/5 text-white/50 rounded-[var(--radius-xl)] rounded-bl-none px-4 py-2.5 flex items-center gap-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-white/40 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-sm">A pensar...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      {messages.length === 0 && (
        <div className="p-3 sm:p-4 border-t border-white/10 shrink-0">
          <p className="text-xs text-white/40 mb-2">Sugestões rápidas:</p>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  setInput(action.msg);
                  sendMessage();
                }}
                className="glass-pill text-xs font-medium text-white/70"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <footer className="p-3 sm:p-4 border-t border-white/10 shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Pergunta sobre os teus gastos..."
            className="glass-input flex-1 px-4 py-2 rounded-full text-sm"
            disabled={loading}
            autoFocus
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || loading}
            className="glass-pill px-6 py-2 text-sm font-medium text-white bg-indigo-500/20 hover:bg-indigo-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Enviar
          </button>
        </div>
      </footer>
    </div>
  );

  return (
    <>
      {toggleButton}
      {chatWindow}
    </>
  );
}