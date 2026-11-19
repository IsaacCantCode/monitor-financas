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

  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;

  // Toggle Button - fixed to viewport
  const toggleButton = (
    <button
      onClick={() => setIsOpen(!isOpen)}
      className="fixed bottom-4 right-4 z-50 h-14 w-14 rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-700 transition-colors flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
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
        fixed z-50 flex flex-col bg-white shadow-2xl border border-slate-200
        inset-x-0 bottom-0 h-[85vh] rounded-t-2xl
        sm:inset-auto sm:bottom-20 sm:right-4 sm:h-[500px] sm:w-[400px] sm:rounded-2xl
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
      <header className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-200 bg-slate-50 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-900 truncate">Assistente Financeiro</h3>
            <p className="text-xs text-slate-500 truncate">Powered by Gemini</p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 transition-colors flex-shrink-0"
          aria-label="Fechar chat"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      {/* Period Selector */}
      <div className="px-3 sm:px-4 py-2 border-b border-slate-100 bg-slate-50 shrink-0">
        <label htmlFor="chat-periodo" className="text-xs font-medium text-slate-600 mr-2">
          Período:
        </label>
        <select
          id="chat-periodo"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as typeof periodo)}
          className="text-sm border border-slate-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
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
          <div className="text-center text-slate-500 py-8">
            <p className="font-medium">Olá! Como posso ajudar?</p>
            <p className="text-sm mt-1">Pergunta-me sobre os teus gastos ou pede para adicionar/remover despesas.</p>
          </div>
        )}
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                msg.role === "user"
                  ? "bg-blue-600 text-white rounded-br-none"
                  : "bg-slate-100 text-slate-900 rounded-bl-none"
              }`}
            >
              <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-100 text-slate-500 rounded-2xl rounded-bl-none px-4 py-2.5 flex items-center gap-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-sm">A pensar...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      {messages.length === 0 && (
        <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 shrink-0">
          <p className="text-xs text-slate-500 mb-2">Sugestões rápidas:</p>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  setInput(action.msg);
                  sendMessage();
                }}
                className="text-xs px-3 py-1.5 bg-white border border-slate-300 rounded-full hover:bg-slate-50 transition-colors"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <footer className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Pergunta sobre os teus gastos..."
            className="flex-1 px-4 py-2 border border-slate-300 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={loading}
            autoFocus
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || loading}
            className="px-6 py-2 bg-blue-600 text-white rounded-full text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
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