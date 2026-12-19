import { AppError } from '../middleware/errorHandler';
import { Note, type NoteDocument } from '../models/Note';
import { assertValidObjectId } from '../utils/validation';
import { chunkNote } from './chunkService';
import { deleteSourceChunks, indexSourceChunks } from './vectorSearchService';

export interface PublicNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export function toPublicNote(note: NoteDocument): PublicNote {
  return {
    id: String(note._id),
    title: note.title,
    content: note.content,
    tags: note.tags,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}

function normalizeTags(tags?: string[]): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase();
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      cleaned.push(tag);
    }
  }
  return cleaned;
}

export async function listNotes(userId: string, search?: string): Promise<PublicNote[]> {
  const filter: Record<string, unknown> = { userId };
  const trimmed = search?.trim();
  if (trimmed) {
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { content: regex }, { tags: regex }];
  }

  const notes = await Note.find(filter).sort({ updatedAt: -1 });
  return notes.map(toPublicNote);
}

export async function getNoteById(userId: string, noteId: string): Promise<PublicNote> {
  assertValidObjectId(noteId, 'note');
  const note = await Note.findOne({ _id: noteId, userId });
  if (!note) {
    throw new AppError('Note not found', 404, 'NOTE_NOT_FOUND');
  }
  return toPublicNote(note);
}

export async function createNote(
  userId: string,
  input: { title: string; content: string; tags?: string[] },
): Promise<PublicNote> {
  const created = await Note.create({
    userId,
    title: input.title.trim(),
    content: input.content.trim(),
    tags: normalizeTags(input.tags),
  });

  await indexSourceChunks({
    userId,
    sourceType: 'note',
    sourceId: String(created._id),
    sourceTitle: created.title,
    segments: chunkNote({
      title: created.title,
      content: created.content,
      tags: created.tags,
      createdAt: created.createdAt,
    }),
  });

  return toPublicNote(created);
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: { title?: string; content?: string; tags?: string[] },
): Promise<PublicNote> {
  assertValidObjectId(noteId, 'note');
  const note = await Note.findOne({ _id: noteId, userId });
  if (!note) {
    throw new AppError('Note not found', 404, 'NOTE_NOT_FOUND');
  }

  if (input.title !== undefined) {
    note.title = input.title.trim();
  }
  if (input.content !== undefined) {
    note.content = input.content.trim();
  }
  if (input.tags !== undefined) {
    note.tags = normalizeTags(input.tags);
  }

  await note.save();

  await indexSourceChunks({
    userId,
    sourceType: 'note',
    sourceId: String(note._id),
    sourceTitle: note.title,
    segments: chunkNote({
      title: note.title,
      content: note.content,
      tags: note.tags,
      createdAt: note.createdAt,
    }),
  });

  return toPublicNote(note);
}

export async function deleteNote(userId: string, noteId: string): Promise<void> {
  assertValidObjectId(noteId, 'note');
  const deleted = await Note.findOneAndDelete({ _id: noteId, userId });
  if (!deleted) {
    throw new AppError('Note not found', 404, 'NOTE_NOT_FOUND');
  }

  await deleteSourceChunks({
    userId,
    sourceType: 'note',
    sourceId: noteId,
  });
}

export async function getNotesDashboardStats(userId: string): Promise<{
  count: number;
  recent: PublicNote[];
}> {
  const [count, recentDocs] = await Promise.all([
    Note.countDocuments({ userId }),
    Note.find({ userId }).sort({ updatedAt: -1 }).limit(5),
  ]);
  return {
    count,
    recent: recentDocs.map(toPublicNote),
  };
}
