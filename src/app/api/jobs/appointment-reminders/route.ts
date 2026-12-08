import { NextResponse } from "next/server";
import { authorizeReminderJob } from "@/features/reminders/job-auth";
import { runAppointmentReminders } from "@/features/reminders/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Cron do lembrete. Quem dispara hoje é o wa-gateway, a cada 10 min (x-jobs-token).
 * A Vercel Hobby recusa um cron mais de uma vez por dia, então não há entrada em vercel.json.
 * Authorization: Bearer CRON_SECRET continua aceito para um cron da Vercel no plano Pro.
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
