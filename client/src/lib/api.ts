export interface HealthResponse {
  status: string;
  service: string;
  database: 'connected' | 'connecting' | 'disconnected' | 'disconnecting' | 'unconfigured';
  timestamp: string;
}

export interface PublicSiteStats {
  totalVisits: number;
  uniqueVisitors: number;
  registeredMembers: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  authProvider: 'local' | 'google' | 'both';
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface AuthProvidersResponse {
  google: boolean;
  local: boolean;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardActivityItem {
  id: string;
  type: 'note' | 'document';
  title: string;
  updatedAt: string;
}

export interface DashboardSummary {
  counts: {
    notes: number;
    documents: number;
  };
  recentActivity: DashboardActivityItem[];
}

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  preview: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument extends DocumentSummary {
  pages: DocumentPage[];
}

export interface RagCitation {
  sourceType: 'note' | 'document';
  sourceId: string;
  sourceTitle: string;
  pageNumber: number | null;
  score: number;
  excerpt: string;
}

export interface AskResponse {
  answer: string;
  grounded: boolean;
  kind?: 'grounded' | 'conversational' | 'out_of_scope';
  citations: RagCitation[];
  topScore: number;
  searchMode: 'atlas_vector' | 'cosine_fallback';
}

export interface ReindexResponse {
  notesIndexed: number;
  documentsIndexed: number;
  chunksIndexed: number;
}

export interface DocumentInsights {
  summary: string;
  keyPoints: Array<{ point: string; pageNumber: number | null }>;
  dates: Array<{ date: string; event: string; pageNumber: number | null }>;
}

export type TranslationLanguage = 'tamil' | 'english' | 'tanglish';
export type TranslationSourceLanguage = TranslationLanguage | 'auto';

export interface TranslateTextResponse {
  translatedText: string;
  sourceLanguage: TranslationSourceLanguage;
  targetLanguage: TranslationLanguage;
  detectedLanguage: string;
}

export interface TranslateNoteResponse {
  noteId: string;
  originalTitle: string;
  originalContent: string;
  translatedTitle: string;
  translatedContent: string;
  sourceLanguage: TranslationSourceLanguage;
  targetLanguage: TranslationLanguage;
  detectedLanguage: string;
}

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function mapStatusToFriendlyMessage(status: number): string {
  if (status === 400) {
    return 'Please check your input and try again.';
  }
  if (status === 401) {
    return 'Your session has expired or your sign-in details are incorrect. Please sign in again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return 'The requested item could not be found. It may have been deleted.';
  }
  if (status === 413) {
    return 'The uploaded file is too large. Please choose a smaller file (max 10 MB).';
  }
  if (status === 429) {
    return 'The AI service is busy right now due to rate limits. Please wait a few seconds and try again.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'The AI or backend service is temporarily unavailable. Please try again in a moment.';
  }
  if (status >= 500) {
    return 'Something went wrong on our server. Please try again in a moment.';
  }
  return 'Something went wrong. Please try again.';
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach the server. Please check your connection and try again.',
      0,
    );
  }

  if (!response.ok) {
    let message = mapStatusToFriendlyMessage(response.status);
    try {
      const payload = (await response.json()) as { error?: { message?: string } };
      if (payload.error?.message) {
        message = payload.error.message;
      }
    } catch {
      // Fallback to friendly status message if response is not JSON
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health');
}

export async function fetchMe(): Promise<User | null> {
  try {
    const data = await apiRequest<{ user: User }>('/auth/me');
    return data.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export function fetchAuthProviders(): Promise<AuthProvidersResponse> {
  return apiRequest<AuthProvidersResponse>('/auth/providers');
}

export function loginUser(input: { email: string; password: string }): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logoutUser(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
  });
}

export function deleteAccount(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/auth/account', {
    method: 'DELETE',
  });
}

export async function fetchNotes(search?: string): Promise<Note[]> {
  const qs = search?.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
  const data = await apiRequest<{ notes: Note[] }>(`/notes${qs}`);
  return data.notes;
}

export async function createNote(input: {
  title: string;
  content: string;
  tags?: string[];
}): Promise<Note> {
  const data = await apiRequest<{ note: Note }>('/notes', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.note;
}

export async function updateNote(
  id: string,
  input: { title?: string; content?: string; tags?: string[] },
): Promise<Note> {
  const data = await apiRequest<{ note: Note }>(`/notes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.note;
}

export function deleteNote(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/notes/${id}`, {
    method: 'DELETE',
  });
}

export function fetchDashboard(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>('/dashboard');
}

export async function fetchDocuments(search?: string): Promise<DocumentSummary[]> {
  const qs = search?.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
  const data = await apiRequest<{ documents: DocumentSummary[] }>(`/documents${qs}`);
  return data.documents;
}

export async function fetchDocument(id: string): Promise<KnowledgeDocument> {
  const data = await apiRequest<{ document: KnowledgeDocument }>(`/documents/${id}`);
  return data.document;
}

export async function uploadDocument(file: File, title?: string): Promise<KnowledgeDocument> {
  const formData = new FormData();
  formData.append('file', file);
  if (title?.trim()) {
    formData.append('title', title.trim());
  }

  const data = await apiRequest<{ document: KnowledgeDocument }>('/documents/upload', {
    method: 'POST',
    body: formData,
  });
  return data.document;
}

export function deleteDocument(id: string): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/documents/${id}`, {
    method: 'DELETE',
  });
}

export async function extractDocumentInsights(id: string): Promise<DocumentInsights> {
  const data = await apiRequest<{ insights: DocumentInsights }>(`/documents/${id}/insights`, {
    method: 'POST',
  });
  return data.insights;
}

export function askKnowledgeBase(question: string): Promise<AskResponse> {
  return apiRequest<AskResponse>('/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export function reindexKnowledgeBase(): Promise<ReindexResponse> {
  return apiRequest<ReindexResponse>('/search/reindex', {
    method: 'POST',
  });
}

export function translateNoteOrText(input: {
  noteId?: string;
  text?: string;
  sourceLanguage?: TranslationSourceLanguage;
  targetLanguage: TranslationLanguage;
}): Promise<TranslateTextResponse | TranslateNoteResponse> {
  return apiRequest<TranslateTextResponse | TranslateNoteResponse>('/translate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchSiteStats(): Promise<PublicSiteStats> {
  return apiRequest<PublicSiteStats>('/stats');
}

export function recordSiteVisit(): Promise<PublicSiteStats> {
  return apiRequest<PublicSiteStats>('/stats/visit', {
    method: 'POST',
  });
}
