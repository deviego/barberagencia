import { NextResponse } from "next/server";
import { saoPauloDayRange } from "@/lib/datetime";
import { getMonthlyReport, getBarbershopReport } from "@/features/platform/report";
import { authorizeReport } from "./_auth";

export const dynamic = "force-dynamic";

function parseDate(s: string | null): Date | undefined {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  return saoPauloDayRange(s).start;
}

/**
 * Relatório em JSON: { kind, report }.
 * - Plataforma:  /api/master/report?ym=YYYY-MM
 * - Barbearia:   /api/master/report?tenant=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!(await authorizeReport(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const tenant = url.searchParams.get("tenant");
  if (tenant) {
    const from = parseDate(url.searchParams.get("from"));
    const toKey = url.searchParams.get("to");
    const to = toKey && /^\d{4}-\d{2}-\d{2}$/.test(toKey) ? saoPauloDayRange(toKey).end : undefined;
    const report = await getBarbershopReport(tenant, from, to);
    if (!report) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ kind: "barbershop", report });
  }

  const ym = url.searchParams.get("ym");
  let ref: Date | undefined;
  if (ym && /^\d{4}-\d{2}$/.test(ym)) {
    const [y, m] = ym.split("-").map(Number);
    ref = new Date(y, m - 1, 15);
  }
  const report = await getMonthlyReport(ref);
  return NextResponse.json({ kind: "platform", report });
}
