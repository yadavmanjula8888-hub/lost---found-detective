import { ArrowUpRight, MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ItemRecord, LanguageCode } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import type { AppPage } from './Navbar.tsx';

interface SuggestedItemSummary {
  id: string;
  type: 'lost' | 'found';
  itemName: string;
  category: string;
  color: string;
  city: string;
  country: string;
  date: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedItems?: SuggestedItemSummary[];
}

interface DetectiveChatBoxProps {
  items: ItemRecord[];
  language: LanguageCode;
  geminiConfigured: boolean;
  onInspectItem: (item: ItemRecord) => void;
  onNavigate: (page: AppPage) => void;
}

const STARTER_PROMPTS = [
  'Any blue backpacks reported recently?',
  'How does AI matching score items?',
  'How do I verify ownership safely?',
];

export function DetectiveChatBox({
  items,
  language,
  geminiConfigured,
  onInspectItem,
  onNavigate,
}: DetectiveChatBoxProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [open, messages, sending]);

  const sendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    setError('');
    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const payload = nextHistory.map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await api.chat(payload, language);
      const assistantMsg: ChatMessage = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        suggestedItems: res.suggestedItems,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError((err as Error).message || 'Could not reach Detective Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendText(input);
  };

  const handleOpenSuggestedItem = (summary: SuggestedItemSummary) => {
    const match = items.find((i) => i.id === summary.id);
    if (match) {
      onInspectItem(match);
    } else {
      onNavigate('search');
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-4 left-4 z-40">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Detective Chat"
          className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-lg hover:border-blue-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors"
        >
          <MessageSquare className="h-4 w-4 text-blue-600" />
          <span>Detective Chat</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Detective Assistant Chat"
      className="fixed bottom-4 left-4 z-40 flex w-[calc(100vw-2rem)] sm:w-[376px] max-h-[min(520px,calc(100vh-5rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-bold text-slate-900 truncate">
            Detective Assistant
          </h2>
          <p className="text-xs text-slate-500 truncate">
            Ask about live listings, matching, or recovery
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError('');
              }}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Minimize chat"
            aria-label="Minimize chat"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4 min-h-[220px]"
      >
        {!geminiConfigured && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            AI chat requires <code>GEMINI_API_KEY</code> in Secrets.
          </div>
        )}

        {messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-slate-600">
              Describe what you lost or found, check active listings by city or item type, or ask how verification works.
            </p>
            <div className="space-y-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => sendText(prompt)}
                  className="block w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-800 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('report-lost');
                }}
                className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                Report Lost
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('report-found');
                }}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Report Found
              </button>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {msg.text}
              </div>

              {msg.suggestedItems && msg.suggestedItems.length > 0 && (
                <div className="mt-2 w-[88%] space-y-1.5">
                  {msg.suggestedItems.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleOpenSuggestedItem(s)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:border-blue-300 hover:bg-blue-50/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {s.itemName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {s.type === 'lost' ? 'Lost' : 'Found'} · {s.city} ·{' '}
                          <span className="font-mono-tabular">{s.date}</span>
                        </p>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-start">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-500">
              Searching listings and drafting reply...
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about an item or process..."
          aria-label="Chat message"
          disabled={sending}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45 transition-colors"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
