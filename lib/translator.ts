import OpenAI from "openai";
import type { SubtitleSegment } from "./types";

interface TranslationChunk {
  id: number;
  text: string;
}

interface TranslationResponse {
  translations: Record<string, string>;
}

const DEFAULT_CHUNK_CHARACTERS = 6000;
const MAX_ITEMS_PER_CHUNK = 80;
const MISSING_SEGMENT_ATTEMPTS = 3;

function translationKey(id: number): string {
  return `segment_${id}`;
}

export function splitIntoChunks(
  segments: SubtitleSegment[],
  maxCharacters = DEFAULT_CHUNK_CHARACTERS,
): SubtitleSegment[][] {
  const chunks: SubtitleSegment[][] = [];
  let chunk: SubtitleSegment[] = [];
  let characters = 0;

  for (const segment of segments) {
    const nextLength = segment.source.length;
    if (chunk.length && (characters + nextLength > maxCharacters || chunk.length >= MAX_ITEMS_PER_CHUNK)) {
      chunks.push(chunk);
      chunk = [];
      characters = 0;
    }
    chunk.push(segment);
    characters += nextLength;
  }

  if (chunk.length) chunks.push(chunk);
  return chunks;
}

function parseChunk(content: string, expectedIds: number[]): Map<number, string> {
  const parsed = JSON.parse(content) as TranslationResponse;
  if (!parsed.translations || typeof parsed.translations !== "object" || Array.isArray(parsed.translations)) {
    throw new Error("翻译响应格式无效。");
  }

  const expectedKeys = new Set(expectedIds.map(translationKey));
  if (Object.keys(parsed.translations).some((key) => !expectedKeys.has(key))) {
    throw new Error("翻译响应包含无效的字幕段。");
  }

  const translations = new Map<number, string>();
  for (const id of expectedIds) {
    const value = parsed.translations[translationKey(id)];
    const text = typeof value === "string" ? value.trim() : "";
    if (text) translations.set(id, text);
  }
  return translations;
}

async function requestChunk(client: OpenAI, model: string, chunk: SubtitleSegment[]): Promise<Map<number, string>> {
  const input: TranslationChunk[] = chunk.map(({ id, source }) => ({ id, text: source }));
  const expectedIds = input.map(({ id }) => id);
  const translationKeys = expectedIds.map(translationKey);
  const translationProperties = Object.fromEntries(
    translationKeys.map((key) => [key, { type: "string", pattern: "\\S" }]),
  );
  const response = await client.responses.create({
    model,
    instructions: [
      "你是一名专业字幕译者。将每段文本翻译为自然、简洁的简体中文。",
      "保持原意、语气、人名、数字和专业术语，不添加解释，不合并或拆分条目。",
      "必须填写响应结构中每个 segment_ID 字段，字段值为对应 ID 的非空翻译。",
      "若原文已经是中文，仅做必要的简体中文规范化。",
    ].join("\n"),
    input: JSON.stringify({ segments: input }),
    text: {
      format: {
        type: "json_schema",
        name: "subtitle_translations",
        strict: true,
        schema: {
          type: "object",
          properties: {
            translations: {
              type: "object",
              properties: translationProperties,
              required: translationKeys,
              additionalProperties: false,
            },
          },
          required: ["translations"],
          additionalProperties: false,
        },
      },
    },
  });

  if (!response.output_text) throw new Error("OpenAI 未返回翻译内容。");
  return parseChunk(response.output_text, expectedIds);
}

async function withRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 800 * 2 ** attempt));
    }
  }
  throw lastError;
}

async function translateChunk(client: OpenAI, model: string, chunk: SubtitleSegment[]): Promise<Map<number, string>> {
  const translations = new Map<number, string>();
  let pending = chunk;

  for (let attempt = 0; attempt < MISSING_SEGMENT_ATTEMPTS; attempt += 1) {
    const received = await withRetry(() => requestChunk(client, model, pending));
    for (const [id, text] of received) translations.set(id, text);

    pending = pending.filter(({ id }) => !translations.has(id));
    if (!pending.length) return translations;

    if (attempt < MISSING_SEGMENT_ATTEMPTS - 1) {
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }

  throw new Error(`翻译响应缺少字幕段 ${pending.map(({ id }) => id).join(", ")}。`);
}

export async function translateSegments(
  segments: SubtitleSegment[],
  onProgress: (completed: number, total: number) => void,
): Promise<SubtitleSegment[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("服务端未配置 OPENAI_API_KEY。");

  const client = new OpenAI({ apiKey });
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const configuredSize = Number(process.env.TRANSLATION_CHUNK_CHARS);
  const chunkSize = Number.isFinite(configuredSize) && configuredSize >= 500 ? configuredSize : DEFAULT_CHUNK_CHARACTERS;
  const chunks = splitIntoChunks(segments, chunkSize);
  const translated = segments.map((segment) => ({ ...segment }));

  for (let index = 0; index < chunks.length; index += 1) {
    const translations = await translateChunk(client, model, chunks[index]);
    for (const [id, text] of translations) translated[id].translated = text;
    onProgress(index + 1, chunks.length);
  }

  return translated;
}
