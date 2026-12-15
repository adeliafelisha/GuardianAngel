import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST, GET } from "@/app/api/mood/route";
import { GET as GET_EXPORT } from "@/app/api/mood/export/route";
import { getAuthenticatedUserIdFromRequest } from "@/lib/auth";
import prisma from "@/lib/prisma";

const { mockAfter, mockGenerateGreeting } = vi.hoisted(() => ({
  mockAfter: vi.fn(),
  mockGenerateGreeting: vi.fn(),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: mockAfter,
}));
vi.mock("@/lib/diary/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/diary/service")>()),
  generateDiaryGreetingFromMood: mockGenerateGreeting,
}));

// Mocking dependencies
vi.mock("@/lib/auth", () => ({
  getAuthenticatedUserIdFromRequest: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    moodLog: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    diary: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
  },
}));

const mockGetAuthenticatedUserIdFromRequest = vi.mocked(
  getAuthenticatedUserIdFromRequest,
);
const mockFindMany = vi.mocked(prisma.moodLog.findMany);
const mockFindFirst = vi.mocked(prisma.moodLog.findFirst);
const mockFindUnique = vi.mocked(prisma.user.findUnique);
const mockTransaction = vi.mocked(prisma.$transaction);
const mockDiaryCreate = vi.mocked(prisma.diary.create);
const mockDiaryFindFirst = vi.mocked(prisma.diary.findFirst);

type MockMoodLog = Awaited<ReturnType<typeof prisma.moodLog.findFirst>>;
type MockUser = Awaited<ReturnType<typeof prisma.user.findUnique>>;

describe("Mood API Routes (/api/mood)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTransaction.mockImplementation(async (callback) =>
      (callback as (tx: typeof prisma) => Promise<unknown>)(prisma),
    );
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);
    vi.mocked(prisma.moodLog.create).mockImplementation(
      ({ data }) => Promise.resolve({ id: "m1", ...data }) as never,
    );
    vi.mocked(prisma.user.update).mockImplementation(
      ({ data }) => Promise.resolve({ id: "user1", ...data }) as never,
    );
    mockDiaryCreate.mockResolvedValue({ id: "d1" } as never);
  });

  describe("GET /api/mood", () => {
    it("Harus return 401 jika user belum login", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue(null);
      const req = new Request("http://localhost/api/mood", { method: "GET" });
      const res = await GET(req);

      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toBe("Unauthorized");
    });

    it("Harus mengembalikan daftar mood dari user yang login", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      const mockLogs = [{ id: "m1", moodScore: 4 }];
      mockFindMany.mockResolvedValue(
        mockLogs as unknown as Awaited<
          ReturnType<typeof prisma.moodLog.findMany>
        >,
      );

      const req = new Request("http://localhost/api/mood", { method: "GET" });
      const res = await GET(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data).toEqual(mockLogs);
    });

    it("Harus return 400 jika query date invalid", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

      const req = new Request("http://localhost/api/mood?date=salah", {
        method: "GET",
      });
      const res = await GET(req);

      expect(res.status).toBe(400);
    });

    it("Harus return 500 jika get mood logs gagal", async () => {
      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindMany.mockRejectedValue(new Error("DB down"));

      const req = new Request("http://localhost/api/mood", { method: "GET" });
      const res = await GET(req);

      expect(res.status).toBe(500);
      consoleSpy.mockRestore();
    });

    it("Harus mendukung gabungan filter moodScore + dari + sampai pada daftar", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindMany.mockResolvedValue([
        {
          id: "m1",
          moodScore: 4,
          note: "Cukup baik",
          createdAt: new Date("2026-12-10T05:00:00.000Z"),
        },
        {
          id: "m2",
          moodScore: 2,
          note: "Capek",
          createdAt: new Date("2026-12-10T06:00:00.000Z"),
        },
        {
          id: "m3",
          moodScore: 4,
          note: "Di luar rentang",
          createdAt: new Date("2026-12-20T05:00:00.000Z"),
        },
      ] as never);

      const req = new Request(
        "http://localhost/api/mood?moodScore=4&dari=2026-12-01&sampai=2026-12-15&timezone=Asia/Jakarta",
        { method: "GET" },
      );
      const res = await GET(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data).toHaveLength(1);
      expect(json.data[0].id).toBe("m1");
    });

    it.each([
      "http://localhost/api/mood?dari=2026/12/01",
      "http://localhost/api/mood?dari=2026-02-30",
      "http://localhost/api/mood?sampai=salah",
      "http://localhost/api/mood?dari=2026-12-15&sampai=2026-12-01",
      "http://localhost/api/mood?moodScore=6",
      "http://localhost/api/mood?date=2026-12-01&dari=2026-12-01",
    ])("Harus return 400 untuk query invalid: %s", async (url) => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

      const res = await GET(new Request(url, { method: "GET" }));

      expect(res.status).toBe(400);
      expect(mockFindMany).not.toHaveBeenCalled();
    });
  });

  describe("GET /api/mood/export", () => {
    it("Harus return 401 jika user belum login", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue(null);

      const res = await GET_EXPORT(
        new Request("http://localhost/api/mood/export", { method: "GET" }),
      );

      expect(res.status).toBe(401);
    });

    it("Harus mengekspor CSV dengan hasil yang sama persis dengan GET /api/mood", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindMany.mockResolvedValue([
        {
          id: "m1",
          moodScore: 4,
          note: 'Senang, lalu "tenang"',
          createdAt: new Date("2026-12-10T05:00:00.000Z"),
        },
        {
          id: "m2",
          moodScore: 2,
          note: "Lelah",
          createdAt: new Date("2026-12-10T06:00:00.000Z"),
        },
        {
          id: "m3",
          moodScore: 4,
          note: "Di luar rentang",
          createdAt: new Date("2026-12-20T05:00:00.000Z"),
        },
      ] as never);

      const query =
        "moodScore=4&dari=2026-12-01&sampai=2026-12-15&timezone=Asia/Jakarta";
      const listRes = await GET(
        new Request(`http://localhost/api/mood?${query}`, { method: "GET" }),
      );
      const csvRes = await GET_EXPORT(
        new Request(`http://localhost/api/mood/export?${query}`, {
          method: "GET",
        }),
      );

      expect(listRes.status).toBe(200);
      const listJson = await listRes.json();
      expect(listJson.data).toHaveLength(1);
      expect(listJson.data[0].id).toBe("m1");

      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("content-type")).toBe(
        "text/csv; charset=utf-8",
      );
      expect(csvRes.headers.get("content-disposition")).toBe(
        'attachment; filename="mood-logs.csv"',
      );

      const rawBytes = Buffer.from(await csvRes.arrayBuffer()).toString("utf8");
      expect(rawBytes.startsWith("\uFEFF")).toBe(true);
      const lines = rawBytes.slice(1).split("\r\n");
      expect(lines).toHaveLength(2);
      expect(lines[0]).toBe("id,tanggal,moodScore,note,createdAt");
      expect(lines[1]).toBe(
        'm1,2026-12-10,4,"Senang, lalu ""tenang""",2026-12-10T05:00:00.000Z',
      );
    });

    it.each([
      "http://localhost/api/mood/export?dari=2026-13-01",
      "http://localhost/api/mood/export?dari=2026-12-15&sampai=2026-12-01",
      "http://localhost/api/mood/export?moodScore=abc",
    ])(
      "Harus return 400 untuk query invalid di CSV export: %s",
      async (url) => {
        mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

        const res = await GET_EXPORT(new Request(url, { method: "GET" }));

        expect(res.status).toBe(400);
        expect(mockFindMany).not.toHaveBeenCalled();
      },
    );
  });

  describe("POST /api/mood", () => {
    it("Harus return 401 jika user belum login", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue(null);
      const req = new Request("http://localhost/api/mood", { method: "POST" });
      const res = await POST(req);

      expect(res.status).toBe(401);
    });

    it("Harus return 400 jika payload tidak valid", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({ moodScore: 10 }), // max is 5, timezone missing
      });
      const res = await POST(req);

      expect(res.status).toBe(400);
    });

    it("Harus menerima note tepat 100 kata", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindFirst.mockResolvedValue(null);
      mockFindUnique.mockResolvedValue({
        currentStreak: 1,
      } as unknown as MockUser);
      mockDiaryFindFirst.mockResolvedValue(null);

      const note = Array.from(
        { length: 100 },
        (_, index) => `kata${index}`,
      ).join(" ");
      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 4,
          note,
          timezone: "Asia/Jakarta",
        }),
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
    });

    it("Harus return 400 jika note lebih dari 100 kata", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      const note = Array.from(
        { length: 101 },
        (_, index) => `kata${index}`,
      ).join(" ");

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 4,
          note,
          timezone: "Asia/Jakarta",
        }),
      });
      const res = await POST(req);

      expect(res.status).toBe(400);
      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("Harus menerima note kosong sebagai opsional", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindFirst.mockResolvedValue(null);
      mockFindUnique.mockResolvedValue({
        currentStreak: 1,
      } as unknown as MockUser);
      mockDiaryFindFirst.mockResolvedValue(null);

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 3,
          note: "",
          timezone: "Asia/Jakarta",
        }),
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
    });

    it("Harus return 200 dan menambah streak jika valid dan berhasil tambah", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

      // A previous-day log is needed to increment, not reset, the streak.
      mockFindFirst.mockResolvedValue({
        createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      } as MockMoodLog);
      mockFindUnique.mockResolvedValue({
        currentStreak: 3,
      } as unknown as MockUser);
      mockDiaryFindFirst.mockResolvedValue(null);

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 5,
          timezone: "Asia/Jakarta",
        }),
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.data.currentStreak).toBe(4);
    });

    it("Harus return diary ready jika diary hari ini sudah ada pesan", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindFirst.mockResolvedValue(null);
      mockFindUnique.mockResolvedValue({
        currentStreak: 2,
      } as unknown as MockUser);
      mockDiaryFindFirst.mockResolvedValue({
        id: "existing-diary",
        messages: [{ id: "msg-1" }],
      } as never);

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 4,
          timezone: "Asia/Jakarta",
        }),
      });
      const res = await POST(req);

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.diary).toEqual({
        id: "existing-diary",
        greetingStatus: "ready",
      });
    });

    it("tetap memeriksa catatan mood saat diary sudah berisi chat dan membawa ID pemicu", async () => {
      vi.mocked(prisma.moodLog.create).mockImplementation(
        ({ data }) => Promise.resolve({ id: "m-safety", ...data }) as never,
      );
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");
      mockFindFirst.mockResolvedValue(null);
      mockFindUnique.mockResolvedValue({
        currentStreak: 2,
      } as unknown as MockUser);
      mockDiaryFindFirst.mockResolvedValue({
        id: "existing-diary",
        messages: [{ id: "msg-1" }],
      } as never);
      const note = "Aku merasa tidak aman sekarang.";
      const response = await POST(
        new Request("http://localhost/api/mood", {
          method: "POST",
          body: JSON.stringify({
            moodScore: 1,
            note,
            timezone: "Asia/Jakarta",
          }),
        }),
      );
      expect(response.status).toBe(200);
      expect(mockAfter).toHaveBeenCalledTimes(1);
      await mockAfter.mock.calls[0][0]();
      expect(mockGenerateGreeting).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user1",
          moodLogId: "m-safety",
          notes: note,
          diaryId: "existing-diary",
        }),
      );
    });

    it("Harus menolak dengan 409 jika submit berkali-kali di hari yang sama (lokal)", async () => {
      mockGetAuthenticatedUserIdFromRequest.mockResolvedValue("user1");

      // Simulasikan udah mengisi hari ini (jam terserah dalam UTC, formatter lokal sama)
      const now = new Date();
      mockFindFirst.mockResolvedValue({
        createdAt: now,
      } as unknown as MockMoodLog);
      mockFindUnique.mockResolvedValue({
        currentStreak: 3,
      } as unknown as MockUser);

      const req = new Request("http://localhost/api/mood", {
        method: "POST",
        body: JSON.stringify({
          moodScore: 3,
          timezone: "Asia/Jakarta", // local eval
        }),
      });

      const res = await POST(req);

      // Sesuai implementasi kita: return NextResponse config error.status 409
      expect(res.status).toBe(409);
      const json = await res.json();
      expect(json.error).toMatch(/sudah mengisi/i);
    });
  });
});
