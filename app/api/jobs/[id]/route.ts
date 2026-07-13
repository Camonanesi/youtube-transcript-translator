import { NextResponse } from "next/server";
import { getJob, toPublicJob } from "@/lib/job-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const job = getJob(id);
  if (!job) return NextResponse.json({ error: "任务不存在或服务已重启。" }, { status: 404 });
  return NextResponse.json(toPublicJob(job), {
    headers: { "Cache-Control": "no-store" },
  });
}
