import type { SubtitleSegment } from "./types";

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

export function formatTimestamp(totalSeconds: number, separator = "."): string {
  const safeMs = Math.max(0, Math.round(totalSeconds * 1000));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const milliseconds = safeMs % 1000;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(milliseconds, 3)}`;
}

export function createMarkdown(url: string, segments: SubtitleSegment[]): string {
  const lines = [
    "# YouTube 中文字幕",
    "",
    `- 来源：${url}`,
    `- 生成时间：${new Date().toISOString()}`,
    "",
    "---",
    "",
  ];

  for (const segment of segments) {
    lines.push(`**[${formatTimestamp(segment.start)}]** ${segment.translated}`, "");
  }

  return `${lines.join("\n").trim()}\n`;
}

export function createSrt(segments: SubtitleSegment[]): string {
  return `${segments
    .map((segment, index) => {
      const start = formatTimestamp(segment.start, ",");
      const end = formatTimestamp(segment.start + Math.max(segment.duration, 0.5), ",");
      return `${index + 1}\n${start} --> ${end}\n${segment.translated.trim()}`;
    })
    .join("\n\n")}\n`;
}
