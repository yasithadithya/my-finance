import { currentMonth } from "@/lib/format";
import { loadMonthReport } from "@/lib/monthReport";
import { buildMonthWorkbook } from "@/lib/monthWorkbook";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/export?month=YYYY-MM: the month's finances as an Excel file. */
export async function GET(req: Request) {
  const ym = new URL(req.url).searchParams.get("month") ?? currentMonth();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return new Response("Month must look like 2026-11.", { status: 400 });

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return new Response("Please sign in first.", { status: 401 });

  try {
    const file = await buildMonthWorkbook(await loadMonthReport(supabase, ym)).xlsx.writeBuffer();
    return new Response(file as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="My-Expenses-${ym}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("export failed", e);
    return new Response("Couldn't make the Excel file. Go back and try again.", { status: 500 });
  }
}
