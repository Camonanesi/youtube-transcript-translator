"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Circle,
  Clock3,
  Download,
  FileText,
  Languages,
  LoaderCircle,
  RotateCcw,
  Subtitles,
  Video,
} from "lucide-react";
import type { JobStatus, PublicJob } from "@/lib/types";

const statusLabels: Record<JobStatus, string> = {
  queued: "排队中",
  fetching: "获取字幕",
  translating: "翻译中",
  completed: "已完成",
  failed: "失败",
};

const steps = [
  { key: "fetching", label: "获取字幕", icon: Subtitles },
  { key: "translating", label: "中文翻译", icon: Languages },
  { key: "completed", label: "生成文件", icon: FileText },
] as const;

function stepState(status: JobStatus, step: (typeof steps)[number]["key"]): "pending" | "active" | "done" | "error" {
  if (status === "failed") return "error";
  const order: JobStatus[] = ["queued", "fetching", "translating", "completed"];
  const currentIndex = order.indexOf(status);
  const stepIndex = order.indexOf(step);
  if (currentIndex > stepIndex || status === "completed") return "done";
  if (currentIndex === stepIndex) return "active";
  return "pending";
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function TranslatorWorkspace() {
  const [url, setUrl] = useState("");
  const [job, setJob] = useState<PublicJob | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");

  const isRunning = Boolean(job && !["completed", "failed"].includes(job.status));
  const jobId = job?.id;

  useEffect(() => {
    if (!isRunning || !jobId) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" });
        const data = await readJson(response);
        if (!response.ok) throw new Error(String(data.error || "无法获取任务状态。"));
        if (!cancelled) setJob(data as unknown as PublicJob);
      } catch (error) {
        if (!cancelled) setRequestError(error instanceof Error ? error.message : "状态轮询失败。");
      }
    };

    const timer = window.setInterval(poll, 1200);
    void poll();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isRunning, jobId]);

  const elapsed = useMemo(() => {
    if (!job) return "";
    const seconds = Math.max(0, Math.round((new Date(job.updatedAt).getTime() - new Date(job.createdAt).getTime()) / 1000));
    return seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  }, [job]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setRequestError("");

    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(String(data.error || "任务创建失败。"));
      setJob(data as unknown as PublicJob);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "任务创建失败。");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setJob(null);
    setRequestError("");
    setUrl("");
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-[#d9dfdc] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center bg-[#18201f] text-white">
              <Languages size={19} strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold leading-none">字幕译制台</p>
              <p className="mt-1 text-[11px] font-medium text-[#77807e]">TRANSCRIPT STUDIO</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#66706e]">
            <span className="size-2 bg-[#28a278]" aria-hidden="true" />
            本地任务队列
          </div>
        </div>
      </header>

      <section className="border-b border-[#d9dfdc] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <div className="mb-8 max-w-2xl">
            <p className="mb-3 flex items-center gap-2 text-xs font-bold text-[#b73825]">
              <Video size={16} fill="currentColor" aria-hidden="true" />
              YOUTUBE TRANSCRIPT
            </p>
            <h1 className="text-3xl font-bold leading-tight sm:text-4xl">把视频字幕变成可用的中文稿</h1>
            <p className="mt-3 text-sm leading-6 text-[#66706e] sm:text-base">
              输入公开视频链接，完成后导出 Markdown 文稿与 SRT 字幕。
            </p>
          </div>

          <form onSubmit={submit} className="flex max-w-4xl flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="youtube-url">YouTube 视频链接</label>
            <div className="relative min-w-0 flex-1">
              <Video className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8a9290]" size={20} aria-hidden="true" />
              <input
                id="youtube-url"
                type="url"
                required
                disabled={Boolean(isRunning) || submitting}
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="h-14 w-full border border-[#cbd2cf] bg-white pl-12 pr-4 text-sm text-[#18201f] shadow-[0_1px_2px_rgba(24,32,31,0.04)] placeholder:text-[#9da4a2] disabled:bg-[#f4f6f5] sm:text-base"
              />
            </div>
            {job?.status === "completed" || job?.status === "failed" ? (
              <button
                type="button"
                onClick={reset}
                className="flex h-14 items-center justify-center gap-2 border border-[#cbd2cf] bg-white px-6 text-sm font-bold transition-colors hover:bg-[#f4f6f5]"
              >
                <RotateCcw size={18} aria-hidden="true" />
                新建任务
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || Boolean(isRunning)}
                className="flex h-14 min-w-36 items-center justify-center gap-2 bg-[#da4f36] px-6 text-sm font-bold text-white transition-colors hover:bg-[#b73825] disabled:cursor-not-allowed disabled:bg-[#b9bfbd]"
              >
                {submitting || isRunning ? <LoaderCircle className="animate-spin" size={18} /> : <ArrowRight size={18} />}
                {submitting ? "提交中" : isRunning ? "处理中" : "开始翻译"}
              </button>
            )}
          </form>

          {requestError && (
            <div role="alert" className="mt-4 flex max-w-4xl items-start gap-3 border-l-4 border-[#c43f32] bg-[#fff1ef] px-4 py-3 text-sm text-[#8d2f24]">
              <AlertCircle className="mt-0.5 shrink-0" size={18} aria-hidden="true" />
              <span>{requestError}</span>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[#7a8380]">CURRENT JOB</p>
            <h2 className="mt-1 text-xl font-bold">任务进度</h2>
          </div>
          {job && (
            <span className={`border px-2.5 py-1 text-xs font-bold ${job.status === "completed" ? "border-[#a9d0c2] bg-[#edf8f4] text-[#176b52]" : job.status === "failed" ? "border-[#edb9b2] bg-[#fff1ef] text-[#a6382a]" : "border-[#f0c2b9] bg-[#fff5f2] text-[#b73825]"}`}>
              {statusLabels[job.status]}
            </span>
          )}
        </div>

        <div className="border border-[#d9dfdc] bg-white shadow-[0_10px_32px_rgba(24,32,31,0.06)]">
          {!job ? (
            <div className="grid min-h-72 place-items-center px-6 py-12 text-center">
              <div>
                <span className="mx-auto grid size-12 place-items-center border border-[#d9dfdc] bg-[#f7f8f7] text-[#7a8380]">
                  <Clock3 size={22} aria-hidden="true" />
                </span>
                <p className="mt-4 text-sm font-bold">等待任务</p>
                <p className="mt-1 text-sm text-[#7a8380]">提交视频链接后，这里会显示处理状态。</p>
              </div>
            </div>
          ) : (
            <div>
              <div className="grid border-b border-[#d9dfdc] sm:grid-cols-3">
                {steps.map((step, index) => {
                  const state = stepState(job.status, step.key);
                  const Icon = step.icon;
                  return (
                    <div key={step.key} className={`relative flex min-h-24 items-center gap-4 px-5 py-4 sm:px-6 ${index < 2 ? "border-b border-[#d9dfdc] sm:border-b-0 sm:border-r" : ""}`}>
                      <span className={`grid size-10 shrink-0 place-items-center ${state === "done" ? "bg-[#176b52] text-white" : state === "active" ? "bg-[#da4f36] text-white" : state === "error" ? "bg-[#c43f32] text-white" : "bg-[#eef1ef] text-[#89918f]"}`}>
                        {state === "done" ? <Check size={19} /> : state === "active" ? <LoaderCircle className="animate-spin" size={19} /> : state === "error" ? <AlertCircle size={19} /> : <Icon size={19} />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#8a9290]">0{index + 1}</p>
                        <p className="mt-0.5 truncate text-sm font-bold">{step.label}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-5 sm:p-7">
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-[#7a8380]">VIDEO ID · {job.videoId}</p>
                    <p className="mt-2 text-base font-bold">{job.message}</p>
                    {job.error && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#a6382a]">{job.error}</p>}
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#737c79]">
                      <span className="flex items-center gap-1.5"><Clock3 size={14} />{elapsed}</span>
                      {job.segmentCount && <span className="flex items-center gap-1.5"><Circle size={8} fill="currentColor" />{job.segmentCount} 个字幕段</span>}
                    </div>
                  </div>
                  <span className="font-mono text-2xl font-bold tabular-nums">{job.progress}%</span>
                </div>

                <div className="mt-6 h-2 overflow-hidden bg-[#e8ecea]" aria-label={`任务进度 ${job.progress}%`}>
                  <div className={`h-full transition-[width] duration-500 ${job.status === "failed" ? "bg-[#c43f32]" : job.status === "completed" ? "bg-[#176b52]" : "bg-[#da4f36]"}`} style={{ width: `${job.progress}%` }} />
                </div>

                {job.status === "completed" && job.downloads && (
                  <div className="mt-7 flex flex-col gap-3 border-t border-[#e0e5e2] pt-6 sm:flex-row">
                    <a href={job.downloads.markdown} className="flex h-12 items-center justify-center gap-2 bg-[#18201f] px-5 text-sm font-bold text-white transition-colors hover:bg-[#303a38]">
                      <Download size={18} aria-hidden="true" />
                      下载 Markdown
                    </a>
                    <a href={job.downloads.srt} className="flex h-12 items-center justify-center gap-2 border border-[#bfc8c4] bg-white px-5 text-sm font-bold transition-colors hover:bg-[#f4f6f5]">
                      <Download size={18} aria-hidden="true" />
                      下载 SRT
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="mt-4 text-xs leading-5 text-[#7a8380]">
          任务保存在当前服务进程内；服务重启后任务记录会清空。
        </p>
      </section>
    </main>
  );
}
