import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  type DocumentSummary,
  deleteDocument,
  extractDocumentInsights,
  fetchDocument,
  fetchDocuments,
  uploadDocument,
} from '../lib/api';
import { formatFriendlyError, useErrorToast, useToast } from '../lib/toast';

const MAX_USER_STORAGE_BYTES = 20 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('id'));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [activePageFilter, setActivePageFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const paramId = searchParams.get('id');
    if (paramId) {
      setSelectedId(paramId);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const listQuery = useQuery({
    queryKey: ['documents', debouncedSearch],
    queryFn: () => fetchDocuments(debouncedSearch),
  });

  const documents = listQuery.data ?? [];
  const effectiveSelectedId =
    documents.find((d) => d.id === selectedId)?.id ?? documents[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ['document', effectiveSelectedId],
    queryFn: () => fetchDocument(effectiveSelectedId!),
    enabled: Boolean(effectiveSelectedId),
  });

  useErrorToast(
    listQuery.error,
    'Could not load documents',
    'Unable to load your documents right now.',
  );
  useErrorToast(
    detailQuery.error,
    'Could not open document',
    'Unable to load this document right now.',
  );

  const invalidateDocuments = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['documents'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    ]);
  };

  const uploadMutation = useMutation({
    mutationFn: ({ file, title }: { file: File; title?: string }) => uploadDocument(file, title),
    onSuccess: async (uploaded) => {
      await invalidateDocuments();
      queryClient.setQueryData(['document', uploaded.id], uploaded);
      setSelectedId(uploaded.id);
      setActivePageFilter('all');
      setSelectedFile(null);
      setCustomTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      showToast({
        type: 'success',
        title: 'Document uploaded',
        message: `"${uploaded.title}" is ready (${uploaded.pageCount} ${uploaded.pageCount === 1 ? 'page' : 'pages'}).`,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Upload failed',
        message: formatFriendlyError(
          err,
          'We could not upload or read that file. Please try another supported document.',
        ),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDocument,
    onSuccess: async (_, deletedId) => {
      await invalidateDocuments();
      queryClient.removeQueries({ queryKey: ['document', deletedId] });
      if (selectedId === deletedId) {
        setSelectedId(null);
      }
      setConfirmDeleteId(null);
      showToast({
        type: 'success',
        title: 'Document deleted',
        message: 'The document was removed from your knowledge base.',
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not delete document',
        message: formatFriendlyError(err),
      });
    },
  });

  const insightsMutation = useMutation({
    mutationFn: extractDocumentInsights,
    onSuccess: (insights, docId) => {
      const docTitle =
        detailQuery.data?.id === docId
          ? detailQuery.data.title
          : documents.find((d) => d.id === docId)?.title ?? 'Document';

      const keyPointBullets = insights.keyPoints
        .slice(0, 2)
        .map((kp) => (kp.pageNumber ? `${kp.point} (p. ${kp.pageNumber})` : kp.point));
      const dateBullets = insights.dates
        .slice(0, 2)
        .map((d) =>
          d.pageNumber ? `${d.date}: ${d.event} (p. ${d.pageNumber})` : `${d.date}: ${d.event}`,
        );

      showToast({
        type: 'info',
        title: `Key Points & Dates · ${docTitle}`,
        message: insights.summary,
        bullets: [...keyPointBullets, ...dateBullets].slice(0, 3),
        durationMs: 12000,
      });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: 'Could not extract key points',
        message: formatFriendlyError(
          err,
          'The AI assistant could not analyze this document right now. Please try again in a moment.',
        ),
      });
    },
  });

  function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;

    if (usedStorageBytes + selectedFile.size > MAX_USER_STORAGE_BYTES) {
      const usedMb = (usedStorageBytes / (1024 * 1024)).toFixed(1);
      showToast({
        type: 'error',
        title: 'Storage limit reached',
        message: `You have used ${usedMb} MB of your 20 MB storage limit. Please remove an existing document to upload a new one.`,
      });
      return;
    }

    uploadMutation.mutate({ file: selectedFile, title: customTitle });
  }

  const storageDocs =
    debouncedSearch === ''
      ? documents
      : (queryClient.getQueryData<DocumentSummary[]>(['documents', '']) ?? documents);
  const usedStorageBytes = storageDocs.reduce((sum, doc) => sum + doc.sizeBytes, 0);
  const storagePercent = Math.min(100, Math.round((usedStorageBytes / MAX_USER_STORAGE_BYTES) * 100));
  const isStorageFull = usedStorageBytes >= MAX_USER_STORAGE_BYTES;

  const activeDoc = detailQuery.data;

  const visiblePages =
    activeDoc?.pages.filter(
      (page) => activePageFilter === 'all' || page.pageNumber === activePageFilter,
    ) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Documents</h1>
          <p className="text-sm text-slate-600">
            Upload PDFs, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), text/CSV/JSON, or images
            to extract and index content.
          </p>
        </div>

        <div className="w-full max-w-xs rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600">Storage Used</span>
            <span className={isStorageFull ? 'text-rose-700' : 'text-slate-900'}>
              {formatBytes(usedStorageBytes)} / 20 MB
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all ${
                isStorageFull
                  ? 'bg-rose-600'
                  : storagePercent >= 85
                    ? 'bg-amber-500'
                    : 'bg-slate-900'
              }`}
              style={{ width: `${storagePercent}%` }}
            />
          </div>
          {isStorageFull && (
            <p className="mt-1.5 text-[11px] text-rose-700">
              Storage full. Delete a document below to upload a new one.
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="grid gap-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label htmlFor="doc-file" className="block text-sm font-medium text-slate-700">
              Document File <span className="font-normal text-slate-400">(max 15 MB)</span>
            </label>
            <input
              ref={fileInputRef}
              id="doc-file"
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.tsv,.json,.html,.htm,.xml,.yaml,.yml,.log,.png,.jpg,.jpeg,.webp,.gif,application/pdf,text/*,image/*"
              required
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] ?? null);
                uploadMutation.reset();
              }}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-medium file:text-slate-800 hover:file:bg-slate-200"
            />
          </div>

          <div className="md:col-span-5">
            <label htmlFor="doc-title" className="block text-sm font-medium text-slate-700">
              Document Title <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="doc-title"
              type="text"
              maxLength={200}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Defaults to filename"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!selectedFile || uploadMutation.isPending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              <span>{uploadMutation.isPending ? 'Extracting...' : 'Upload'}</span>
            </button>
          </div>
        </div>
      </form>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search documents or text..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            {listQuery.isLoading ? (
              <p className="p-4 text-sm text-slate-500">Loading documents...</p>
            ) : listQuery.isError ? (
              <p className="p-4 text-sm text-slate-500">Unable to load documents right now.</p>
            ) : documents.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                {debouncedSearch
                  ? 'No matching documents found.'
                  : 'No documents uploaded yet. Upload a document above to extract its text.'}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {documents.map((doc) => {
                  const isActive = effectiveSelectedId === doc.id;
                  return (
                    <li key={doc.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(doc.id);
                          setActivePageFilter('all');
                          setConfirmDeleteId(null);
                        }}
                        className={`w-full px-4 py-3 text-left transition-colors ${
                          isActive ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`truncate text-sm font-medium ${
                              isActive ? 'text-white' : 'text-slate-900'
                            }`}
                          >
                            {doc.title}
                          </p>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                              isActive
                                ? 'bg-slate-800 text-slate-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {doc.pageCount}p
                          </span>
                        </div>
                        <p
                          className={`mt-1 truncate text-xs ${
                            isActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {doc.filename} · {formatBytes(doc.sizeBytes)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            {!effectiveSelectedId ? (
              <div className="py-12 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm text-slate-600">
                  Select a document or upload a PDF to view its extracted pages.
                </p>
              </div>
            ) : detailQuery.isLoading ? (
              <p className="text-sm text-slate-500">Loading extracted text...</p>
            ) : detailQuery.isError ? (
              <p className="text-sm text-slate-500">Unable to load this document right now.</p>
            ) : activeDoc ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-xl font-semibold text-slate-900">{activeDoc.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeDoc.filename} · {activeDoc.pageCount}{' '}
                      {activeDoc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(activeDoc.sizeBytes)} · Uploaded{' '}
                      {new Date(activeDoc.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => insightsMutation.mutate(activeDoc.id)}
                      disabled={insightsMutation.isPending}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {insightsMutation.isPending ? 'Extracting...' : 'Key Points & Dates'}
                      </span>
                    </button>

                    {confirmDeleteId === activeDoc.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(activeDoc.id)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeDoc.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {activeDoc.pages.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs font-medium text-slate-500">Page:</span>
                    <button
                      type="button"
                      onClick={() => setActivePageFilter('all')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        activePageFilter === 'all'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      All ({activeDoc.pages.length})
                    </button>
                    {activeDoc.pages.map((p) => (
                      <button
                        key={p.pageNumber}
                        type="button"
                        onClick={() => setActivePageFilter(p.pageNumber)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          activePageFilter === p.pageNumber
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {p.pageNumber}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  data-testid="document-pages-scroll"
                  className="max-h-[60vh] space-y-4 overflow-y-auto rounded-lg pr-2"
                >
                  {visiblePages.map((page) => (
                    <section
                      key={page.pageNumber}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="rounded bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                          Page {page.pageNumber}
                        </span>
                        <span className="text-xs text-slate-400">
                          {page.text.length.toLocaleString()} chars
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
                        {page.text || '(No text extracted on this page)'}
                      </pre>
                    </section>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
