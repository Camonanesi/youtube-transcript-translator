import { getJob } from "@/lib/job-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const job = getJob(id);
  if (!job) return Response.json({ error: "任务不存在或服务已重启。" }, { status: 404 });
  if (job.status !== "completed" || !job.result) {
    return Response.json({ error: "任务尚未完成。" }, { status: 409 });
  }

  const format = new URL(request.url).searchParams.get("format");
  if (format !== "markdown" && format !== "srt") {
    return Response.json({ error: "format 仅支持 markdown 或 srt。" }, { status: 400 });
  }

  const isMarkdown = format === "markdown";
  const content = isMarkdown ? job.result.markdown : job.result.srt;
  const extension = isMarkdown ? "md" : "srt";
  const contentType = isMarkdown ? "text/markdown" : "application/x-subrip";

  return new Response(`\uFEFF${content}`, {
    headers: {
      "Content-Type": `${contentType}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${job.videoId}.zh-CN.${extension}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
