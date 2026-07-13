import { NextResponse } from "next/server";
import { createJob, toPublicJob } from "@/lib/job-store";
import { getYouTubeVideoId } from "@/lib/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求内容必须是 JSON。" }, { status: 400 });
  }

  const url = typeof body === "object" && body !== null && "url" in body ? String(body.url).trim() : "";
  const videoId = getYouTubeVideoId(url);

  if (!videoId) {
    return NextResponse.json({ error: "请输入有效的 YouTube 视频链接。" }, { status: 400 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json({ error: "服务端尚未配置 OPENAI_API_KEY。" }, { status: 503 });
  }

  const job = createJob(url, videoId);
  return NextResponse.json(toPublicJob(job), { status: 202 });
}
