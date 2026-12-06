import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto/safe-equal";
import { runAppointmentReminders } from "@/features/reminders/run";

/** Cron do wa-gateway. O segredo é o mesmo do relatório (REPORT_TOKEN) ou JOBS_TOKEN. */
export async function POST(request: Request) {
  const expected = process.env.JOBS_TOKEN || process.env.REPORT_TOKEN;
  const header = request.headers.get("x-jobs-token");
  if (!safeEqual(header, expected)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const result = await runAppointmentReminders();
  return NextResponse.json(result);
}
