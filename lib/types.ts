export type JobStatus = "queued" | "fetching" | "translating" | "completed" | "failed";

export interface SubtitleSegment {
  id: number;
  start: number;
  duration: number;
  source: string;
  translated: string;
}

export interface TranslationJob {
  id: string;
  videoId: string;
  url: string;
  status: JobStatus;
  progress: number;
  message: string;
  createdAt: string;
  updatedAt: string;
  segmentCount?: number;
  error?: string;
  result?: {
    markdown: string;
    srt: string;
  };
}

export type PublicJob = Omit<TranslationJob, "result"> & {
  downloads?: {
    markdown: string;
    srt: string;
  };
};
