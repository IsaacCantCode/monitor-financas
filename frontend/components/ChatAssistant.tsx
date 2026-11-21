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

interface ChatResponse {
  response: string;
  actions: ChatAction[];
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

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: userMsg }], periodo }),
      });
      const data: ChatResponse = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", content: "Erro de ligação. Tenta novamente." }]);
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
      className="fixed bottom-4 right-4 z-[var(--z-toast)] h-14 w-14 rounded-full bg-[var(--color-accent)] text-[var(--color-base)] shadow-[var(--shadow-lg)] hover:bg-[var(--color-accent-hover)] transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)] focus:ring-offset-2"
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
        fixed z-[var(--z-modal)] flex flex-col bg-[var(--color-surface)] shadow-[var(--shadow-xl)] border border-[var(--border-hairline)]
        inset-x-0 bottom-0 h-[85vh] rounded-t-[var(--radius-xl)]
        sm:inset-auto sm:bottom-20 sm:right-4 sm:h-[500px] sm:w-[400px] sm:rounded-[var(--radius-xl)]
        animate-slide-up overflow-hidden
      `}
      role="dialog"
      aria-label="Assistente Financeiro"
      aria-modal="true"
    >
      <style jsx>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header */}
      <header className="flex items-center justify-between p-3 sm:p-4 border-b border-[var(--border-hairline)] bg-[var(--color-base)] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[var(--color-accent-muted)] flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-[var(--color-accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[var(--color-text-primary)] truncate">Assistente Financeiro</h3>
            <p className="text-xs text-[var(--color-text-tertiary)] truncate">Powered by Gemini</p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="p-3 rounded-[var(--radius-md)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--border-hover)] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center flex-shrink-0"
          aria-label="Fechar chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      {/* Period Selector */}
      <div className="px-3 sm:px-4 py-2 border-b border-[var(--border-hairline)] bg-[var(--color-base)] shrink-0">
        <label htmlFor="chat-periodo" className="text-xs font-medium text-[var(--color-text-secondary)] mr-2">
          Período:
        </label>
        <select
          id="chat-periodo"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as typeof periodo)}
          className="text-sm border border-[var(--border-input)] rounded-[var(--radius-md)] px-2 py-1 bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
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
          <div className="text-center text-[var(--color-text-tertiary)] py-8">
            <p className="font-medium">Olá! Como posso ajudar?</p>
            <p className="text-sm mt-1">Pergunta-me sobre os teus gastos ou pede para adicionar/remover despesas.</p>
          </div>
        )}
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-[var(--radius-xl)] px-4 py-2.5 ${
                msg.role === "user"
                  ? "bg-[var(--color-accent)] text-[var(--color-base)] rounded-br-none"
                  : "bg-[var(--color-muted)] text-[var(--color-text-primary)] rounded-bl-none"
              }`}
            >
              <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[var(--color-muted)] text-[var(--color-text-tertiary)] rounded-[var(--radius-xl)] rounded-bl-none px-4 py-2.5 flex items-center gap-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-[var(--color-text-tertiary)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-[var(--color-text-tertiary)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-[var(--color-text-tertiary)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-sm">A pensar...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      {messages.length === 0 && (
        <div className="p-3 sm:p-4 border-t border-[var(--border-hairline)] bg-[var(--color-base)] shrink-0">
          <p className="text-xs text-[var(--color-text-tertiary)] mb-2">Sugestões rápidas:</p>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  setInput(action.msg);
                  sendMessage();
                }}
                className="text-xs px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--border-hairline)] rounded-full hover:bg-[var(--border-hover)] transition-colors text-[var(--color-text-secondary)]"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <footer className="p-3 sm:p-4 border-t border-[var(--border-hairline)] bg-[var(--color-base)] shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Pergunta sobre os teus gastos..."
            className="flex-1 px-4 py-2 border border-[var(--border-input)] rounded-full text-sm bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder-[var(--color-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
            disabled={loading}
            autoFocus
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || loading}
            className="px-6 py-2 bg-[var(--color-accent)] text-[var(--color-base)] rounded-full text-sm font-medium hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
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