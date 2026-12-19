import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiGenerateOptions {
  systemInstruction?: string;
  temperature?: number;
  responseMimeType?: 'text/plain' | 'application/json';
}

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

interface GeminiCandidate {
  content?: {
    parts?: Array<{ text?: string }>;
  };
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
}

export function isGeminiConfigured(): boolean {
  return env.GEMINI_API_KEY.trim().length > 0;
}

async function callGeminiParts(
  parts: GeminiPart[],
  options: GeminiGenerateOptions = {},
): Promise<string> {
  if (!isGeminiConfigured()) {
    throw new AppError('GEMINI_API_KEY is not configured in .env', 503, 'LLM_UNCONFIGURED');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
    },
  };

  if (options.systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: options.systemInstruction }],
    };
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      console.error('[gemini] Network or timeout error:', err);
      throw new AppError(
        'The AI service took too long or could not be reached. Please try again shortly.',
        504,
        'LLM_TIMEOUT',
      );
    }

    if (response.status === 503 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[gemini] API error (${response.status}):`, errorText);
      const status = response.status === 429 || response.status === 503 ? response.status : 502;
      const friendlyMessage =
        response.status === 429
          ? 'AI rate limit reached. Please wait a few seconds and try again.'
          : response.status === 503
            ? 'The AI service is busy right now. Please try again in a moment.'
            : response.status === 401 || response.status === 403
              ? 'AI service credentials are invalid. Please contact the administrator.'
              : 'The AI service could not complete this request. Please try again.';
      throw new AppError(friendlyMessage, status, 'LLM_API_ERROR');
    }

    const payload = (await response.json()) as GeminiResponse;
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new AppError('Gemini returned an empty response', 502, 'LLM_API_ERROR');
    }

    return text;
  }

  throw new AppError('Gemini request failed after retry', 503, 'LLM_API_ERROR');
}

export async function generateGeminiText(
  prompt: string,
  options: GeminiGenerateOptions = {},
): Promise<string> {
  return callGeminiParts([{ text: prompt }], options);
}

export async function generateGeminiWithFile(
  prompt: string,
  file: { mimeType: string; dataBase64: string },
  options: GeminiGenerateOptions = {},
): Promise<string> {
  return callGeminiParts(
    [{ text: prompt }, { inlineData: { mimeType: file.mimeType, data: file.dataBase64 } }],
    options,
  );
}
