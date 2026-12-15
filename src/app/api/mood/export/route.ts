import { NextResponse } from "next/server";

import { getAuthenticatedUserIdFromRequest } from "@/lib/auth";
import { formatMoodLogsCsv, getMoodLogs } from "@/lib/mood/service";
import { parseMoodQueryParams } from "@/lib/mood/validation";

/**
 * GET /api/mood/export
 * Mengekspor histori mood check-in ke file CSV menggunakan filter yang sama dengan GET /api/mood.
 * Query opsional: `?dari=YYYY-MM-DD&sampai=YYYY-MM-DD&moodScore=1..5&timezone=Asia/Jakarta`
 */
export async function GET(request: Request) {
  try {
    const userId = await getAuthenticatedUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    // Validasi dan query-nya sengaja disamakan persis dengan GET /api/mood
    const parsedQuery = parseMoodQueryParams(searchParams);

    if (!parsedQuery.success) {
      return NextResponse.json(
        {
          error:
            parsedQuery.error.issues[0]?.message ||
            "Parameter query mood tidak valid.",
        },
        { status: 400 },
      );
    }

    const logs = await getMoodLogs(
      userId,
      parsedQuery.data.date,
      parsedQuery.data.timezone,
      {
        dari: parsedQuery.data.dari,
        sampai: parsedQuery.data.sampai,
        moodScore: parsedQuery.data.moodScore,
      },
    );

    const csv = formatMoodLogsCsv(logs, parsedQuery.data.timezone);

    // Kirim sebagai attachment supaya browser langsung download file mood-logs.csv
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mood-logs.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Mood Export CSV error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengekspor riwayat mood." },
      { status: 500 },
    );
  }
}
