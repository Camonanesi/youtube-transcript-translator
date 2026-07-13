import { fetchTranscript, type TranscriptResponse } from "youtube-transcript";
import type { SubtitleSegment } from "./types";

const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

export function getYouTubeVideoId(input: string): string | null {
  const value = input.trim();
  if (VIDEO_ID_PATTERN.test(value)) return value;

  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/^www\./, "");

    if (hostname === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && VIDEO_ID_PATTERN.test(id) ? id : null;
    }

    if (hostname === "youtube.com" || hostname.endsWith(".youtube.com")) {
      const pathParts = url.pathname.split("/").filter(Boolean);
      const id = url.searchParams.get("v") ??
        (["shorts", "embed", "live"].includes(pathParts[0]) ? pathParts[1] : null);
      return id && VIDEO_ID_PATTERN.test(id) ? id : null;
    }
  } catch {
    return null;
  }

  return null;
}

function cleanText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function mergeTranscript(
  transcript: TranscriptResponse[],
  maxDuration = 9,
  maxCharacters = 180,
): SubtitleSegment[] {
  const merged: SubtitleSegment[] = [];
  let current: Omit<SubtitleSegment, "id" | "translated"> | null = null;

  for (const item of transcript) {
    const source = cleanText(item.text);
    if (!source) continue;

    if (!current) {
      current = { start: item.offset, duration: item.duration, source };
      continue;
    }

    const nextEnd = item.offset + item.duration;
    const nextDuration = nextEnd - current.start;
    const canMerge = nextDuration <= maxDuration && current.source.length + source.length + 1 <= maxCharacters;

    if (canMerge) {
      current.source = `${current.source} ${source}`;
      current.duration = nextDuration;
    } else {
      merged.push({ id: merged.length, ...current, translated: "" });
      current = { start: item.offset, duration: item.duration, source };
    }
  }

  if (current) merged.push({ id: merged.length, ...current, translated: "" });
  return merged;
}

export async function loadTranscript(url: string): Promise<SubtitleSegment[]> {
  const transcript = await fetchTranscript(url);
  if (!transcript.length) throw new Error("该视频没有可用字幕。");
  return mergeTranscript(transcript);
}
