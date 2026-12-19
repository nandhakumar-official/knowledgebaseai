import { useMutation } from '@tanstack/react-query';
import {
  BookText,
  FileText,
  MessageSquareQuote,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { type AskResponse, askKnowledgeBase, reindexKnowledgeBase } from '../lib/api';
import { formatFriendlyError, useToast } from '../lib/toast';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  response?: AskResponse;
}

const STARTER_QUESTIONS = [
  'Summarize the main points from my notes.',
  'What key dates or deadlines appear in my documents?',
  'What is the capital of Mars?',
];

export function AskPage() {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const askMutation = useMutation({
    mutationFn: askKnowledgeBase,
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          response: data,
        },
      ]);
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Buddy request failed',
        message: formatFriendlyError(
          err,
          'Buddy could not answer right now. Please try again in a moment.',
        ),
      });
    },
  });

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, askMutation.isPending]);

  const reindexMutation = useMutation({
    mutationFn: reindexKnowledgeBase,
    onSuccess: (stats) => {
      showToast({
        type: 'success',
        title: 'Knowledge base synced',
        message: `Indexed ${stats.notesIndexed} notes and ${stats.documentsIndexed} documents (${stats.chunksIndexed} chunks).`,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Sync failed',
        message: formatFriendlyError(err, 'Could not refresh search index right now.'),
      });
    },
  });

  function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || askMutation.isPending) return;

    setQuestion('');
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: 'user',
        text: trimmed,
      },
    ]);

    askMutation.mutate(trimmed);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Ask Buddy
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Your AI knowledge agent — answers are grounded strictly in your notes and documents,
            with source citations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => reindexMutation.mutate()}
            disabled={reindexMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Re-compute embeddings for all notes and documents"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${reindexMutation.isPending ? 'animate-spin' : ''}`}
            />
            <span>{reindexMutation.isPending ? 'Syncing...' : 'Sync Index'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                askMutation.reset();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex h-[65vh] min-h-[460px] flex-col justify-between rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-lg py-10 text-center">
              <MessageSquareQuote className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-600" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
                Ask Buddy anything about your knowledge base
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Every answer cites the matching note title or document & page. If no strong match
                is found, Buddy clearly explains that your saved notes and documents do not cover
                that topic.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTER_QUESTIONS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void submitQuestion(sample)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-xl rounded-2xl rounded-br-xs bg-slate-900 px-4 py-2.5 text-sm text-white dark:bg-indigo-600">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-2xl space-y-3 rounded-2xl rounded-bl-xs border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          msg.response?.grounded
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800'
                            : msg.response?.kind === 'conversational'
                              ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-800'
                              : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800'
                        }`}
                      >
                        {msg.response?.grounded
                          ? 'Grounded Answer'
                          : msg.response?.kind === 'conversational'
                            ? 'Buddy'
                            : 'Outside Knowledge Base'}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap leading-relaxed text-slate-900 dark:text-slate-100">
                      {msg.text}
                    </p>

                    {msg.response && msg.response.citations.length > 0 && (
                      <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Citations
                        </p>
                        <div className="space-y-2">
                          {msg.response.citations.map((c, idx) => {
                            const href =
                              c.sourceType === 'document'
                                ? `/documents?id=${c.sourceId}`
                                : `/notes?id=${c.sourceId}`;
                            return (
                              <Link
                                key={`${c.sourceId}-${c.pageNumber ?? 'note'}-${idx}`}
                                to={href}
                                className="block rounded-lg border border-slate-200 bg-white p-2.5 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {c.sourceType === 'document' ? (
                                      <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                    ) : (
                                      <BookText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                    )}
                                    <span>
                                      {c.sourceTitle}
                                      {c.sourceType === 'document' && c.pageNumber
                                        ? ` · Page ${c.pageNumber}`
                                        : ' · Note'}
                                    </span>
                                  </span>
                                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {Math.round(c.score * 100)}% match
                                  </span>
                                </div>
                                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                                  {c.excerpt}
                                </p>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ),
            )
          )}

          {askMutation.isPending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Buddy is searching your notes and documents...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question to Buddy about your notes or documents..."
            maxLength={2000}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={!question.trim() || askMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Send className="h-4 w-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
