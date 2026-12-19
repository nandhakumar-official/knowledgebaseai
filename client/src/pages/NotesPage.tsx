import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Languages, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createNote, deleteNote, fetchNotes, type Note, updateNote } from '../lib/api';
import { formatFriendlyError, useErrorToast, useToast } from '../lib/toast';

function parseTagsInput(raw: string): string[] {
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function NotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('id'));
  const [isEditing, setIsEditing] = useState(() => searchParams.get('new') === '1');
  const [isCreating, setIsCreating] = useState(() => searchParams.get('new') === '1');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const notesQuery = useQuery({
    queryKey: ['notes', debouncedSearch],
    queryFn: () => fetchNotes(debouncedSearch),
  });

  useErrorToast(notesQuery.error, 'Could not load notes', 'Unable to load your notes right now.');

  const notes = notesQuery.data ?? [];
  const selectedNote: Note | undefined = notes.find((n) => n.id === selectedId) ?? notes[0];

  useEffect(() => {
    const paramId = searchParams.get('id');
    const paramNew = searchParams.get('new');
    if (paramNew === '1') {
      startCreate();
      setSearchParams({}, { replace: true });
    } else if (paramId) {
      setSelectedId(paramId);
      setIsCreating(false);
      setIsEditing(false);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const invalidateNotes = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: createNote,
    onSuccess: async (created) => {
      await invalidateNotes();
      setSelectedId(created.id);
      setIsCreating(false);
      setIsEditing(false);
      showToast({
        type: 'success',
        title: 'Note created',
        message: `"${created.title}" was saved to your knowledge base.`,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not create note',
        message: formatFriendlyError(err),
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Parameters<typeof updateNote>[1] }) =>
      updateNote(id, input),
    onSuccess: async (updated) => {
      await invalidateNotes();
      setSelectedId(updated.id);
      setIsEditing(false);
      showToast({
        type: 'success',
        title: 'Note updated',
        message: `"${updated.title}" has been updated.`,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not update note',
        message: formatFriendlyError(err),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteNote,
    onSuccess: async (_, deletedId) => {
      await invalidateNotes();
      if (selectedId === deletedId) {
        setSelectedId(null);
      }
      setConfirmDeleteId(null);
      setIsEditing(false);
      showToast({
        type: 'success',
        title: 'Note deleted',
        message: 'The note was removed from your knowledge base.',
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not delete note',
        message: formatFriendlyError(err),
      });
    },
  });

  function startCreate() {
    createMutation.reset();
    updateMutation.reset();
    setIsCreating(true);
    setIsEditing(true);
    setConfirmDeleteId(null);
    setTitle('');
    setContent('');
    setTagsText('');
  }

  function startEdit(note: Note) {
    createMutation.reset();
    updateMutation.reset();
    setSelectedId(note.id);
    setIsCreating(false);
    setIsEditing(true);
    setConfirmDeleteId(null);
    setTitle(note.title);
    setContent(note.content);
    setTagsText(note.tags.join(', '));
  }

  function cancelEdit() {
    setIsCreating(false);
    setIsEditing(false);
    createMutation.reset();
    updateMutation.reset();
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const payload = {
      title,
      content,
      tags: parseTagsInput(tagsText),
    };

    if (isCreating) {
      createMutation.mutate(payload);
    } else if (selectedNote) {
      updateMutation.mutate({ id: selectedNote.id, input: payload });
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Notes
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Create, edit, and organize personal notes in your knowledge base.
          </p>
        </div>

        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          <span>New Note</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search notes or tags..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
            />
          </div>

          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {notesQuery.isLoading ? (
              <p className="p-4 text-sm text-slate-500 dark:text-slate-400">Loading notes...</p>
            ) : notesQuery.isError ? (
              <p className="p-4 text-sm text-slate-500 dark:text-slate-400">
                Unable to load notes right now.
              </p>
            ) : notes.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {debouncedSearch
                  ? 'No matching notes found.'
                  : 'No notes yet. Click "New Note" to create one.'}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {notes.map((note) => {
                  const isActive = !isCreating && selectedNote?.id === note.id;
                  return (
                    <li key={note.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(note.id);
                          setIsCreating(false);
                          setIsEditing(false);
                          setConfirmDeleteId(null);
                        }}
                        className={`w-full px-4 py-3 text-left transition-colors ${
                          isActive
                            ? 'bg-slate-900 text-white dark:bg-indigo-600'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <p
                          className={`truncate text-sm font-medium ${
                            isActive ? 'text-white' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {note.title}
                        </p>
                        <p
                          className={`mt-1 line-clamp-2 text-xs ${
                            isActive
                              ? 'text-slate-300 dark:text-indigo-100/80'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {note.content}
                        </p>
                        {note.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {note.tags.map((tag) => (
                              <span
                                key={tag}
                                className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                  isActive
                                    ? 'bg-slate-800 text-slate-200 dark:bg-indigo-700 dark:text-indigo-100'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {isEditing ? (
              <form onSubmit={handleSave} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {isCreating ? 'New Note' : 'Edit Note'}
                  </h2>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    aria-label="Cancel"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="note-title"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Title
                  </label>
                  <input
                    id="note-title"
                    type="text"
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Q4 Architecture Notes"
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="note-tags"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Tags{' '}
                    <span className="font-normal text-slate-400 dark:text-slate-500">
                      (comma-separated)
                    </span>
                  </label>
                  <input
                    id="note-tags"
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="meeting, design, architecture"
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="note-content"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Content
                  </label>
                  <textarea
                    id="note-content"
                    required
                    rows={12}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Write your note content here..."
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    {isSaving ? 'Saving...' : isCreating ? 'Create Note' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : selectedNote ? (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                      {selectedNote.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Updated {new Date(selectedNote.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/translate?noteId=${selectedNote.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>Translate</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => startEdit(selectedNote)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    {confirmDeleteId === selectedNote.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(selectedNote.id)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedNote.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedNote.tags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {selectedNote.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-5 max-h-[55vh] overflow-y-auto whitespace-pre-wrap pr-2 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {selectedNote.content}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Select a note or create a new one to begin.
                </p>
                <button
                  type="button"
                  onClick={startCreate}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Note</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
