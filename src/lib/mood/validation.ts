import { z } from "zod";

function countWords(value: string) {
  return value.trim().match(/\S+/g)?.length ?? 0;
}

// Cek tanggal asli di kalender supaya tanggal yang tidak ada (mis. 2026-02-30) ketolak,
// tapi tanggal kabisat valid (mis. 2024-02-29) tetap diterima.
export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.")
  .refine(isValidCalendarDate, "Tanggal kalender tidak valid.");

/**
 * Validasi untuk request payload dari submit mood check-in.
 */
export const moodSubmitSchema = z.object({
  moodScore: z
    .number()
    .int("Skor mood harus berupa bilangan bulat.")
    .min(1, "Skor mood minimal adalah 1.")
    .max(5, "Skor mood maksimal adalah 5."),
  note: z
    .string()
    .refine((value) => countWords(value) <= 100, {
      message: "Catatan mood maksimal 100 kata.",
    })
    .optional(),
  timezone: z.string().min(3, "Timezone tidak valid."),
});

// Skema query dipakai bareng oleh GET /api/mood dan GET /api/mood/export
export const moodHistoryQuerySchema = z
  .object({
    date: calendarDateSchema.optional(),
    dari: calendarDateSchema.optional(),
    sampai: calendarDateSchema.optional(),
    // Skor mood dibatasi 1 sampai 5 saja
    moodScore: z
      .string()
      .regex(/^[1-5]$/, "Skor mood harus berupa angka 1 sampai 5.")
      .transform(Number)
      .optional(),
    timezone: z.string().min(3, "Timezone tidak valid.").optional(),
  })
  .refine(
    (data) => {
      // Tanggal awal tidak boleh lebih besar dari tanggal akhir
      if (data.dari && data.sampai) {
        return data.dari <= data.sampai;
      }
      return true;
    },
    {
      message: "Tanggal 'dari' tidak boleh lebih besar dari tanggal 'sampai'.",
      path: ["dari"],
    },
  )
  .refine((data) => !(data.date && (data.dari || data.sampai)), {
    // Filter 1 hari (?date=) tidak dicampur dengan rentang (?dari=&sampai=) biar tidak bentrok
    message:
      "Parameter 'date' tidak dapat digabung dengan 'dari' atau 'sampai'.",
    path: ["date"],
  });

// Ubah parameter kosong ("") jadi undefined supaya ?dari=&sampai= tetap dianggap opsional
export function parseMoodQueryParams(searchParams: URLSearchParams) {
  const optionalParam = (key: string) => {
    const value = searchParams.get(key);
    return value === null || value === "" ? undefined : value;
  };

  return moodHistoryQuerySchema.safeParse({
    date: optionalParam("date"),
    dari: optionalParam("dari"),
    sampai: optionalParam("sampai"),
    moodScore: optionalParam("moodScore"),
    timezone: optionalParam("timezone"),
  });
}

/**
 * Validasi payload untuk PATCH /api/mood/streak.
 */
export const moodStreakPatchSchema = z.object({
  timezone: z
    .string({ error: "Timezone identifier (misal: Asia/Jakarta) diperlukan." })
    .min(3, "Timezone tidak valid."),
});
