import prisma from "@/lib/prisma";

export function getLocalDateString(date: Date, timeZone: string): string {
  try {
    // 'en-CA' or 'fr-CA' format outputs YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    // fallback if timezone string is invalid, fallback to UTC date
    return date.toISOString().split("T")[0];
  }
}

export function parseDateString(dateStr: string): Date {
  return new Date(dateStr + "T00:00:00Z"); // Parsing simple YYYY-MM-DD as start of day UTC
}

interface CreateMoodLogData {
  userId: string;
  moodScore: number;
  note?: string;
  timezone: string;
}

export async function createMoodLog(data: CreateMoodLogData) {
  return prisma.$transaction(async (tx) => {
    const { userId, moodScore, note, timezone } = data;
    // Serialize same-user submissions before reading the previous mood or streak.
    await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
    const now = new Date();

    // Tanggal saat ini menurut timezone user (e.g. "2024-03-03")
    const currentDateLocal = getLocalDateString(now, timezone);

    // Buat boundary awal hari dan akhir hari (dalam UTC base)
    // Untuk mempermudah filter, lebih baik kita mengandalkan date-only string manipulation,
    // Tapi prisma butuh objek DateTime atau range.
    // Karena kita simpan 'createdAt' di database (yang berbasis UTC),
    // Untuk mengecek "Apakah ada submission HARI INI sesuai timezone user",
    // Kita cek log terakhir dan bandingkan 'getLocalDateString' nya dengan current hari ini

    const lastLog = await tx.moodLog.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { currentStreak: true },
    });

    if (!user) {
      throw new Error("User tidak ditemukan.");
    }

    let finalStreak = user.currentStreak;

    if (lastLog) {
      const lastLogDateLocal = getLocalDateString(lastLog.createdAt, timezone);

      if (lastLogDateLocal === currentDateLocal) {
        throw new Error("Kamu sudah mengisi mood check-in hari ini.");
      }

      // Menghitung delta hari tanpa pusing oleh jam (menggunakan midnight UTC ref)
      const currentRef = parseDateString(currentDateLocal);
      const lastRef = parseDateString(lastLogDateLocal);

      const diffTime = currentRef.getTime() - lastRef.getTime();
      const diffDays = Math.round(diffTime / (1000 * 3600 * 24));

      if (diffDays === 1) {
        // Mengisi di hari yang berurutan
        finalStreak += 1;
      } else if (diffDays > 1) {
        // Bolong lebih dari 1 hari
        finalStreak = 1;
      }
    } else {
      // Log pertama kali seumur hidup
      finalStreak = 1;
    }

    // Gunakan transaction untuk memastikan data integrity
    const newLog = await tx.moodLog.create({
      data: {
        userId,
        moodScore,
        note,
      },
    });
    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: { currentStreak: finalStreak },
    });

    return { newLog, updatedUser };
  });
}

export interface MoodLogFilters {
  dari?: string;
  sampai?: string;
  moodScore?: number;
}

// Ambil histori mood user dengan filter opsional (1 tanggal, rentang dari-sampai, dan skor mood)
export async function getMoodLogs(
  userId: string,
  dateLocalStr?: string,
  timezone?: string,
  filters?: MoodLogFilters,
) {
  const moodScore = filters?.moodScore;
  const dari = filters?.dari;
  const sampai = filters?.sampai;

  const logs = await prisma.moodLog.findMany({
    where: {
      userId,
      ...(moodScore !== undefined ? { moodScore } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  // Kalau tidak ada filter apa-apa, langsung balikin semua log
  const needsDateFilter = Boolean(dateLocalStr || dari || sampai);
  if (!needsDateFilter && moodScore === undefined) {
    return logs;
  }

  const tzToUse = timezone || "UTC";

  return logs.filter((log) => {
    if (moodScore !== undefined && log.moodScore !== moodScore) {
      return false;
    }

    if (needsDateFilter) {
      // Samakan dulu ke tanggal lokal user biar batas harinya sesuai timezone
      const localDate = getLocalDateString(log.createdAt, tzToUse);

      if (dateLocalStr && localDate !== dateLocalStr) {
        return false;
      }
      if (dari && localDate < dari) {
        return false;
      }
      if (sampai && localDate > sampai) {
        return false;
      }
    }

    return true;
  });
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Kasih petik tunggal di depan kalau teks diawali simbol rumus (=, +, -, @) biar aman di Excel
  const safeValue = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;

  // Bungkus pakai tanda kutip ganda kalau ada koma, kutip, atau enter supaya kolomnya tidak berantakan
  if (/[",\r\n]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }

  return safeValue;
}

// Ubah daftar MoodLog jadi teks CSV lengkap dengan baris header buat dibuka di Excel/Sheets
export function formatMoodLogsCsv(
  logs: Array<{
    id: string;
    moodScore: number;
    note: string | null;
    createdAt: Date | string;
  }>,
  timezone?: string,
): string {
  const tzToUse = timezone || "UTC";
  const headers = ["id", "tanggal", "moodScore", "note", "createdAt"];

  const rows = logs.map((log) => {
    const createdAtDate =
      log.createdAt instanceof Date ? log.createdAt : new Date(log.createdAt);
    const isValidDate = !Number.isNaN(createdAtDate.getTime());
    const tanggal = isValidDate
      ? getLocalDateString(createdAtDate, tzToUse)
      : "";
    const createdAtIso = isValidDate ? createdAtDate.toISOString() : "";

    return [
      escapeCsvCell(log.id),
      escapeCsvCell(tanggal),
      escapeCsvCell(log.moodScore),
      escapeCsvCell(log.note ?? ""),
      escapeCsvCell(createdAtIso),
    ].join(",");
  });

  // Tambah BOM UTF-8 di awal dan pakai CRLF biar Excel langsung baca kolom dan karakternya dengan benar
  return "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
}

export async function resetStreakIfMissed(userId: string, timezone: string) {
  const lastLog = await prisma.moodLog.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  if (!lastLog) return;

  const now = new Date();
  const currentDateLocal = getLocalDateString(now, timezone);
  const lastLogDateLocal = getLocalDateString(lastLog.createdAt, timezone);

  const currentRef = parseDateString(currentDateLocal);
  const lastRef = parseDateString(lastLogDateLocal);

  const diffTime = currentRef.getTime() - lastRef.getTime();
  const diffDays = Math.round(diffTime / (1000 * 3600 * 24));

  if (diffDays > 1) {
    await prisma.user.update({
      where: { id: userId },
      data: { currentStreak: 0 },
    });
  }
}
