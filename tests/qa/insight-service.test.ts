import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  premium: vi.fn(),
  model: vi.fn(),
  decrypt: vi.fn(),
  insight: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  moodLog: { findMany: vi.fn() },
  diary: { findMany: vi.fn() },
}));
vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(function () {
    return { chat: { completions: { create: m.model } } };
  }),
}));
vi.mock("@/lib/prisma", () => ({ default: m }));
vi.mock("@/lib/subscription/service", () => ({
  syncUserPremiumStatus: m.premium,
}));
vi.mock("@/lib/encryption", () => ({ decrypt: m.decrypt }));
import {
  generateDailyInsight,
  getInsightMapForUser,
  normalizeTimezone,
  assertDateKey,
} from "@/lib/insight/service";
const input = { userId: "u1", date: "2026-11-24", timezone: "Asia/Jakarta" };
const response = (content: string) => ({ choices: [{ message: { content } }] });
beforeEach(() => {
  vi.resetAllMocks();
  m.premium.mockResolvedValue({ isPremium: true });
  m.insight.findFirst.mockResolvedValue(null);
  m.insight.findMany.mockResolvedValue([]);
  m.insight.create.mockImplementation(async (x) => x.data);
  m.moodLog.findMany.mockResolvedValue([]);
  m.diary.findMany.mockResolvedValue([
    {
      messages: [
        { senderType: "USER", content: "private", createdAt: new Date() },
      ],
    },
  ]);
  m.decrypt.mockReturnValue("My personal diary text must not be repeated");
  m.model.mockResolvedValue(
    response(
      JSON.stringify({
        averageScore: 4,
        analysisText: "A calmer day",
        recommendations: [],
      }),
    ),
  );
});
describe("QA-WB-006 insight business branches", () => {
  it.each(["2024-02-29", "2026-02-28", "2000-02-29", "2026-12-31"])(
    "accepts real calendar date %s",
    (date) => expect(assertDateKey(date)).toBe(date),
  );
  it.each(["2026-02-29", "1900-02-29", "2026-04-31"])(
    "rejects impossible calendar date %s",
    (date) => expect(() => assertDateKey(date)).toThrow(),
  );
  it.each([undefined, null, "", "  "])("uses default timezone for %s", (tz) => {
    expect(normalizeTimezone(tz)).toBe("Asia/Jakarta");
  });
  it("trims supplied timezone", () => {
    expect(normalizeTimezone(" UTC ")).toBe("UTC");
  });
  it.each(["24-11-2026", "2026-1-01", "invalid", ""])(
    "rejects invalid date format %s",
    (date) => {
      expect(() => assertDateKey(date)).toThrow();
    },
  );
  it.each([
    generateDailyInsight.bind(null, input),
    getInsightMapForUser.bind(null, "u1"),
  ])("rejects basic entitlement before insight access", async (action) => {
    m.premium.mockResolvedValue({ isPremium: false });
    await expect(action()).rejects.toMatchObject({
      status: 403,
      code: "PREMIUM_REQUIRED",
    });
    expect(m.insight.findFirst).not.toHaveBeenCalled();
    expect(m.insight.findMany).not.toHaveBeenCalled();
    expect(m.model).not.toHaveBeenCalled();
  });
  it("rejects existing insight without calling model", async () => {
    m.insight.findFirst.mockResolvedValue({ id: "existing" });
    await expect(generateDailyInsight(input)).rejects.toMatchObject({
      code: "INSIGHT_EXISTS",
    });
    expect(m.model).not.toHaveBeenCalled();
  });
  it.each([{ diaries: [] }, { diaries: [{ messages: [] }] }])(
    "requires diary conversation",
    async ({ diaries }) => {
      m.diary.findMany.mockResolvedValue(diaries);
      await expect(generateDailyInsight(input)).rejects.toMatchObject({
        code: "NO_DIARY_MESSAGES",
      });
      expect(m.model).not.toHaveBeenCalled();
    },
  );
  it("does not call model for whitespace-only decrypted messages", async () => {
    m.decrypt.mockReturnValue("  ");
    await expect(generateDailyInsight(input)).rejects.toMatchObject({
      code: "NO_DIARY_MESSAGES",
    });
    expect(m.model).not.toHaveBeenCalled();
  });
  it.each([
    ["", "EMPTY_MODEL_RESPONSE"],
    ["not JSON", "INVALID_MODEL_JSON"],
  ])(
    "rejects invalid model response %s before persistence",
    async (content, code) => {
      m.model.mockResolvedValue(response(content));
      await expect(generateDailyInsight(input)).rejects.toMatchObject({ code });
      expect(m.insight.create).not.toHaveBeenCalled();
    },
  );
  it.each([
    [-3, 1],
    [9, 5],
    [3.456, 3.5],
  ])("clamps score %s to %s", async (score, expected) => {
    m.model.mockResolvedValue(
      response(JSON.stringify({ averageScore: score })),
    );
    expect(await generateDailyInsight(input)).toMatchObject({
      averageScore: expected,
    });
  });
  it("limits recommendations and normalizes unknown priority", async () => {
    m.model.mockResolvedValue(
      response(
        JSON.stringify({
          averageScore: 3,
          recommendations: Array.from({ length: 5 }, (_, i) => ({
            priority: i === 0 ? "TINGGI" : "unknown",
            label: "Step",
            desc: "Rest",
          })),
        }),
      ),
    );
    await generateDailyInsight(input);
    const rec = m.insight.create.mock.calls[0][0].data.recommendations.create;
    expect(rec).toHaveLength(3);
    expect(rec[0].priority).toBe("TINGGI");
    expect(rec[1].priority).toBe("SEDANG");
  });
  it("does not leak exact sensitive text in any persisted output", async () => {
    const secret = "My personal diary text must not be repeated";
    m.model.mockResolvedValue(
      response(
        JSON.stringify({
          analysisText: secret,
          cognitivePattern: secret,
          affirmation: secret,
          recommendations: [{ label: secret, desc: secret }],
        }),
      ),
    );
    await generateDailyInsight(input);
    expect(
      JSON.stringify(m.insight.create.mock.calls[0][0].data),
    ).not.toContain(secret);
  });
  it("propagates model failure without writing", async () => {
    m.model.mockRejectedValue(new Error("timeout"));
    await expect(generateDailyInsight(input)).rejects.toThrow("timeout");
    expect(m.insight.create).not.toHaveBeenCalled();
  });
  it("propagates decrypt failure before model access", async () => {
    m.decrypt.mockImplementation(() => {
      throw new Error("cipher failure");
    });
    await expect(generateDailyInsight(input)).rejects.toThrow("cipher failure");
    expect(m.model).not.toHaveBeenCalled();
  });
  it("does not hide persistence failure", async () => {
    m.insight.create.mockRejectedValue(new Error("write failed"));
    await expect(generateDailyInsight(input)).rejects.toThrow("write failed");
  });
  it("maps date and legacy/malformed recommendation text", async () => {
    m.insight.findMany.mockResolvedValue([
      {
        date: new Date("2026-11-24T00:00:00Z"),
        averageScore: 4,
        analysisText: "reflection",
        recommendations: [
          {
            priority: "TINGGI",
            actionText: JSON.stringify({ label: "Step", desc: "Rest" }),
          },
          { priority: "RENDAH", actionText: "legacy text" },
          { priority: "SEDANG", actionText: '{"label":false}' },
        ],
      },
    ]);
    const result = await getInsightMapForUser("u1");
    expect(result["2026-11-24"].actions).toEqual([
      { priority: "High", label: "Step", desc: "Rest" },
      { priority: "Low", label: "Tindakan", desc: "legacy text" },
      { priority: "Medium", label: "Tindakan", desc: '{"label":false}' },
    ]);
  });
});
