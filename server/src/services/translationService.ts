import { AppError } from '../middleware/errorHandler';
import { parseJsonObject } from '../utils/json';
import { generateGeminiText } from './geminiService';
import { getNoteById } from './noteService';

export type TranslationLanguage = 'tamil' | 'english' | 'tanglish';
export type TranslationSourceLanguage = TranslationLanguage | 'auto';

export interface TranslateTextResult {
  translatedText: string;
  sourceLanguage: TranslationSourceLanguage;
  targetLanguage: TranslationLanguage;
  detectedLanguage: string;
}

export interface TranslateNoteResult {
  noteId: string;
  originalTitle: string;
  originalContent: string;
  translatedTitle: string;
  translatedContent: string;
  sourceLanguage: TranslationSourceLanguage;
  targetLanguage: TranslationLanguage;
  detectedLanguage: string;
}

const LANGUAGE_DESCRIPTIONS: Record<TranslationLanguage, string> = {
  english: 'clear, natural English',
  tamil: 'natural, fluent Tamil using Tamil script (தமிழ்)',
  tanglish:
    'natural Tanglish (conversational Tamil written in the English/Latin alphabet, e.g. "Meeting naalaiku 10 AM ku irukku, ellarum ready aagunga" — do NOT output Tamil script and do NOT translate into plain English)',
};

export async function translateText(input: {
  text: string;
  targetLanguage: TranslationLanguage;
  sourceLanguage?: TranslationSourceLanguage;
}): Promise<TranslateTextResult> {
  const trimmed = input.text.trim();
  if (!trimmed) {
    throw new AppError('Text to translate cannot be empty', 400, 'VALIDATION_ERROR');
  }

  const sourceLanguage: TranslationSourceLanguage = input.sourceLanguage ?? 'auto';
  const sourceInstruction =
    sourceLanguage === 'auto'
      ? 'Detect the source language (English, Tamil, or Tanglish).'
      : `The source text is in ${sourceLanguage}.`;

  const systemInstruction = [
    'You are an expert translator fluent in Tamil, English, and Tanglish.',
    sourceInstruction,
    `Translate the user's text into ${LANGUAGE_DESCRIPTIONS[input.targetLanguage]}.`,
    'Preserve line breaks, bullet points, numbers, dates, and proper nouns accurately.',
    'Return ONLY valid JSON matching: {"detectedLanguage": "english" | "tamil" | "tanglish", "translatedText": string}.',
  ].join(' ');

  const raw = await generateGeminiText(trimmed, {
    systemInstruction,
    temperature: 0.2,
    responseMimeType: 'application/json',
  });

  const parsed = parseJsonObject<{
    detectedLanguage?: string;
    translatedText?: string;
  }>(raw);

  return {
    translatedText: parsed?.translatedText?.trim() || raw,
    sourceLanguage,
    targetLanguage: input.targetLanguage,
    detectedLanguage: parsed?.detectedLanguage?.trim() || sourceLanguage,
  };
}

export async function translateNoteById(
  userId: string,
  noteId: string,
  input: {
    targetLanguage: TranslationLanguage;
    sourceLanguage?: TranslationSourceLanguage;
  },
): Promise<TranslateNoteResult> {
  const note = await getNoteById(userId, noteId);
  const sourceLanguage: TranslationSourceLanguage = input.sourceLanguage ?? 'auto';
  const sourceInstruction =
    sourceLanguage === 'auto'
      ? 'Detect the source language (English, Tamil, or Tanglish).'
      : `The source note is in ${sourceLanguage}.`;

  const systemInstruction = [
    'You are an expert translator fluent in Tamil, English, and Tanglish.',
    sourceInstruction,
    `Translate both the note title and content into ${LANGUAGE_DESCRIPTIONS[input.targetLanguage]}.`,
    'Preserve line breaks, bullet points, numbers, dates, and proper nouns accurately.',
    'Return ONLY valid JSON matching:',
    '{"detectedLanguage": "english" | "tamil" | "tanglish", "translatedTitle": string, "translatedContent": string}.',
  ].join(' ');

  const prompt = JSON.stringify({
    title: note.title,
    content: note.content,
  });

  const raw = await generateGeminiText(prompt, {
    systemInstruction,
    temperature: 0.2,
    responseMimeType: 'application/json',
  });

  const parsed = parseJsonObject<{
    detectedLanguage?: string;
    translatedTitle?: string;
    translatedContent?: string;
  }>(raw);

  return {
    noteId: note.id,
    originalTitle: note.title,
    originalContent: note.content,
    translatedTitle: parsed?.translatedTitle?.trim() || note.title,
    translatedContent: parsed?.translatedContent?.trim() || raw,
    sourceLanguage,
    targetLanguage: input.targetLanguage,
    detectedLanguage: parsed?.detectedLanguage?.trim() || sourceLanguage,
  };
}
