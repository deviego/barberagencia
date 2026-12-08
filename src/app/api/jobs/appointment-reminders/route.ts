import { NextResponse } from "next/server";
import { authorizeReminderJob } from "@/features/reminders/job-auth";
import { runAppointmentReminders } from "@/features/reminders/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Cron do lembrete (Vercel a cada 10 min, ou o wa-gateway).
 * Aceita Authorization: Bearer CRON_SECRET e o header x-jobs-token (JOBS_TOKEN ou REPORT_TOKEN).
 */
async function handle(request: Request) {
  const allowed = authorizeReminderJob({
    jobsTokenHeader: request.headers.get("x-jobs-token"),
    authorizationHeader: request.headers.get("authorization"),
    env: {
      JOBS_TOKEN: process.env.JOBS_TOKEN,
      REPORT_TOKEN: process.env.REPORT_TOKEN,
      CRON_SECRET: process.env.CRON_SECRET,
    },
  });
  if (!allowed) return NextResponse.json({ ok: false }, { status: 401 });
  const result = await runAppointmentReminders();
  return NextResponse.json(result);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
