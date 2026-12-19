import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, BookmarkPlus, Check, Copy, Languages } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  type TranslateNoteResponse,
  type TranslateTextResponse,
  type TranslationLanguage,
  type TranslationSourceLanguage,
  createNote,
  fetchNotes,
  translateNoteOrText,
} from '../lib/api';
import { formatFriendlyError, useToast } from '../lib/toast';

const TARGET_OPTIONS: Array<{ value: TranslationLanguage; label: string }> = [
  { value: 'english', label: 'English' },
  { value: 'tamil', label: 'Tamil (தமிழ்)' },
  { value: 'tanglish', label: 'Tanglish (Romanized Tamil)' },
];

const SOURCE_OPTIONS: Array<{ value: TranslationSourceLanguage; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  ...TARGET_OPTIONS,
];

function isNoteTranslation(
  res: TranslateTextResponse | TranslateNoteResponse,
): res is TranslateNoteResponse {
  return 'noteId' in res;
}

export function TranslatePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [inputMode, setInputMode] = useState<'note' | 'text'>(() =>
    searchParams.get('noteId') ? 'note' : 'note',
  );
  const [selectedNoteId, setSelectedNoteId] = useState<string>(
    () => searchParams.get('noteId') ?? '',
  );
  const [customText, setCustomText] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState<TranslationSourceLanguage>('auto');
  const [targetLanguage, setTargetLanguage] = useState<TranslationLanguage>('tamil');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const notesQuery = useQuery({
    queryKey: ['notes', ''],
    queryFn: () => fetchNotes(),
  });

  const notes = notesQuery.data ?? [];

  useEffect(() => {
    const paramNoteId = searchParams.get('noteId');
    if (paramNoteId) {
      setInputMode('note');
      setSelectedNoteId(paramNoteId);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (inputMode === 'note' && !selectedNoteId && notes.length > 0) {
      setSelectedNoteId(notes[0]!.id);
    }
  }, [inputMode, notes, selectedNoteId]);

  const selectedNote = notes.find((n) => n.id === selectedNoteId);

  const translateMutation = useMutation({
    mutationFn: translateNoteOrText,
    onSuccess: () => {
      setCopied(false);
      setSavedNotice(null);
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Translation failed',
        message: formatFriendlyError(
          err,
          'Could not translate right now. Please try again in a moment.',
        ),
      });
    },
  });

  const saveAsNoteMutation = useMutation({
    mutationFn: createNote,
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notes'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      setSavedNotice(`Saved "${created.title}" to Notes.`);
      showToast({
        type: 'success',
        title: 'Saved as note',
        message: `"${created.title}" was added to your notes.`,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not save note',
        message: formatFriendlyError(err),
      });
    },
  });

  function handleSwapLanguages() {
    if (sourceLanguage === 'auto') return;
    const prevTarget = targetLanguage;
    setTargetLanguage(sourceLanguage);
    setSourceLanguage(prevTarget);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (inputMode === 'note') {
      if (!selectedNoteId) return;
      translateMutation.mutate({
        noteId: selectedNoteId,
        sourceLanguage,
        targetLanguage,
      });
    } else {
      if (!customText.trim()) return;
      translateMutation.mutate({
        text: customText,
        sourceLanguage,
        targetLanguage,
      });
    }
  }

  const result = translateMutation.data;
  const outputTitle = result && isNoteTranslation(result) ? result.translatedTitle : null;
  const outputBody = result
    ? isNoteTranslation(result)
      ? result.translatedContent
      : result.translatedText
    : '';

  async function handleCopy() {
    if (!outputBody) return;
    const textToCopy = outputTitle ? `${outputTitle}\n\n${outputBody}` : outputBody;
    await navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSaveAsNote() {
    if (!result || !outputBody) return;
    const title = outputTitle ?? `Translation (${targetLanguage})`;
    saveAsNoteMutation.mutate({
      title,
      content: outputBody,
      tags: ['translated', targetLanguage],
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Translate
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Convert notes or text seamlessly between Tamil, English, and Tanglish.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm font-medium dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('note')}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                inputMode === 'note'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              From Saved Note
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                inputMode === 'text'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Custom Text
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Source language"
              value={sourceLanguage}
              onChange={(e) => setSourceLanguage(e.target.value as TranslationSourceLanguage)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  From: {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSwapLanguages}
              disabled={sourceLanguage === 'auto'}
              title={
                sourceLanguage === 'auto'
                  ? 'Select a specific source language to swap'
                  : 'Swap languages'
              }
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <select
              aria-label="Target language"
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value as TranslationLanguage)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
            >
              {TARGET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  To: {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {inputMode === 'note' ? (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="note-select"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Select Note
              </label>
              <select
                id="note-select"
                value={selectedNoteId}
                onChange={(e) => setSelectedNoteId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
              >
                {notes.length === 0 ? (
                  <option value="">No saved notes available</option>
                ) : (
                  notes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedNote && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Original Note Preview
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedNote.title}
                </p>
                <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                  {selectedNote.content}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label
              htmlFor="custom-text"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Text to Translate
            </label>
            <textarea
              id="custom-text"
              rows={6}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Type or paste English, Tamil (தமிழ்), or Tanglish text..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={
              translateMutation.isPending ||
              (inputMode === 'note' ? !selectedNoteId : !customText.trim())
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Languages className="h-4 w-4" />
            <span>{translateMutation.isPending ? 'Translating...' : 'Translate'}</span>
          </button>
        </div>
      </form>

      {result && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Translated Output
              </h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium capitalize text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                {result.detectedLanguage} → {result.targetLanguage}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveAsNote}
                disabled={saveAsNoteMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>{saveAsNoteMutation.isPending ? 'Saving...' : 'Save as New Note'}</span>
              </button>
            </div>
          </div>

          {savedNotice && (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300">
              {savedNotice}
            </div>
          )}

          {outputTitle && (
            <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
              {outputTitle}
            </h3>
          )}

          <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            {outputBody}
          </div>
        </div>
      )}
    </div>
  );
}
