import { createMarkdown, createSrt } from "./formatters";
import { translateSegments } from "./translator";
import type { PublicJob, TranslationJob } from "./types";
import { loadTranscript } from "./youtube";

interface JobState {
  jobs: Map<string, TranslationJob>;
  queue: string[];
  processing: boolean;
}

const globalJobs = globalThis as typeof globalThis & { __youtubeTranslationJobs?: JobState };
const state = globalJobs.__youtubeTranslationJobs ?? {
  jobs: new Map<string, TranslationJob>(),
  queue: [],
  processing: false,
};

globalJobs.__youtubeTranslationJobs = state;

const JOB_TTL_MS = 6 * 60 * 60 * 1000;

function removeExpiredJobs(): void {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of state.jobs) {
    if (["completed", "failed"].includes(job.status) && new Date(job.updatedAt).getTime() < cutoff) {
      state.jobs.delete(id);
    }
  }
}

function updateJob(id: string, patch: Partial<TranslationJob>): TranslationJob | undefined {
  const job = state.jobs.get(id);
  if (!job) return undefined;
  const updated = { ...job, ...patch, updatedAt: new Date().toISOString() };
  state.jobs.set(id, updated);
  return updated;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return "任务处理失败，请稍后重试。";
  const message = error.message.replace(/^\[[^\]]+\]\s*/, "");
  if (/too many requests|captcha/i.test(message)) return "YouTube 暂时限制了字幕请求，请稍后重试。";
  if (/disabled/i.test(message)) return "该视频已关闭字幕，无法获取 transcript。";
  if (/no transcripts|not available/i.test(message)) return "该视频没有可用字幕。";
  return message.slice(0, 300);
}

async function processJob(id: string): Promise<void> {
  const job = state.jobs.get(id);
  if (!job) return;

  try {
    updateJob(id, { status: "fetching", progress: 8, message: "正在从 YouTube 获取字幕" });
    const segments = await loadTranscript(job.url);
    updateJob(id, {
      status: "translating",
      progress: 20,
      message: `已获取 ${segments.length} 个字幕段，准备翻译`,
      segmentCount: segments.length,
    });

    const translated = await translateSegments(segments, (completed, total) => {
      const progress = 20 + Math.round((completed / total) * 72);
      updateJob(id, {
        progress,
        message: `正在翻译第 ${completed}/${total} 个分块`,
      });
    });

    updateJob(id, {
      status: "completed",
      progress: 100,
      message: "翻译完成，可以下载文件",
      result: {
        markdown: createMarkdown(job.url, translated),
        srt: createSrt(translated),
      },
    });
  } catch (error) {
    updateJob(id, {
      status: "failed",
      progress: 100,
      message: "任务处理失败",
      error: errorMessage(error),
    });
  }
}

async function drainQueue(): Promise<void> {
  if (state.processing) return;
  state.processing = true;

  try {
    let id = state.queue.shift();
    while (id) {
      await processJob(id);
      id = state.queue.shift();
    }
  } finally {
    state.processing = false;
  }
}

export function createJob(url: string, videoId: string): TranslationJob {
  removeExpiredJobs();
  const now = new Date().toISOString();
  const job: TranslationJob = {
    id: crypto.randomUUID(),
    videoId,
    url,
    status: "queued",
    progress: 2,
    message: state.processing ? "任务已加入队列" : "任务已创建",
    createdAt: now,
    updatedAt: now,
  };

  state.jobs.set(job.id, job);
  state.queue.push(job.id);
  setTimeout(() => void drainQueue(), 0);
  return job;
}

export function getJob(id: string): TranslationJob | undefined {
  return state.jobs.get(id);
}

export function toPublicJob(job: TranslationJob): PublicJob {
  const { result: _result, ...publicJob } = job;
  void _result;
  return {
    ...publicJob,
    ...(job.status === "completed" && {
      downloads: {
        markdown: `/api/jobs/${job.id}/download?format=markdown`,
        srt: `/api/jobs/${job.id}/download?format=srt`,
      },
    }),
  };
}
