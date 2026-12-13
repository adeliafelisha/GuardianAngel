import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
  user: { findUnique: vi.fn() },
  quizQuestion: { count: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  quizLog: { findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ default: db }));
import {
  getBraveChoiceQuizForUser,
  getBraveChoiceStatusForUser,
  submitBraveChoiceAnswerForUser,
  resetBraveChoiceProgressForUser,
  getBraveChoiceStatsForUser,
} from "@/lib/diary/brave-choice-service";
import { FREE_QUIZ_LIMIT_PER_DAY } from "@/lib/subscription/plans";
const input = { userId: "u1", timezone: "Asia/Jakarta" };
const q = {
  id: "q1",
  ageSegment: "REMAJA",
  isActive: true,
  correctOption: "A",
  category: "Safety",
  scenario: "Story",
  optionA: "Help",
  optionB: "Silence",
  explanationCorrect: "Right",
  explanationIncorrect: "Try help",
};
beforeEach(() => {
  vi.resetAllMocks();
  db.$transaction.mockImplementation(async (callback) => callback(db));
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-24T17:30:00Z"));
  db.user.findUnique.mockResolvedValue({ birthYear: 2010, isPremium: false });
  db.quizLog.findMany.mockResolvedValue([]);
  db.quizQuestion.count.mockResolvedValue(1);
  db.quizQuestion.findMany.mockResolvedValue([q]);
  db.quizQuestion.findUnique.mockResolvedValue(q);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe("QA-WB-003 real Brave Choice service with isolated persistence", () => {
  it.each([
    [2014, "ANAK"],
    [2013, "REMAJA"],
    [2009, "REMAJA"],
    [2008, "MAHASISWA"],
    [2002, "MAHASISWA"],
    [2001, "DEWASA_MUDA"],
    [null, "REMAJA"],
    [2027, "REMAJA"],
    [1899, "REMAJA"],
  ])("selects segment for birth year %s", async (birthYear, ageSegment) => {
    db.user.findUnique.mockResolvedValue({ birthYear, isPremium: false });
    await getBraveChoiceStatusForUser(input);
    expect(db.quizQuestion.count).toHaveBeenCalledWith({
      where: { ageSegment, isActive: true },
    });
  });
  it("rejects missing user", async () => {
    db.user.findUnique.mockResolvedValue(null);
    await expect(getBraveChoiceStatusForUser(input)).rejects.toMatchObject({
      code: "USER_NOT_FOUND",
      status: 404,
    });
  });
  it("counts usage by local day and excludes solved questions", async () => {
    db.quizLog.findMany.mockImplementation(({ select }) =>
      Promise.resolve(
        select.createdAt
          ? [
              { createdAt: new Date("2026-11-24T17:00:00Z") },
              { createdAt: new Date("2026-11-24T16:59:00Z") },
            ]
          : [{ questionId: "solved" }],
      ),
    );
    const result = await getBraveChoiceStatusForUser(input);
    expect(result.quizUsedToday).toBe(1);
    expect(db.quizQuestion.count).toHaveBeenCalledWith({
      where: {
        isActive: true,
        ageSegment: "REMAJA",
        id: { notIn: ["solved"] },
      },
    });
  });
  it.each([undefined, "", "Invalid/Timezone"])(
    "falls back safely for timezone %s",
    async (timezone) => {
      expect(
        await getBraveChoiceStatusForUser({ userId: "u1", timezone }),
      ).toMatchObject({ quizUsedToday: 0, isQuotaReached: false });
    },
  );
  it("stops free users at the quota without selecting a question", async () => {
    db.quizLog.findMany.mockResolvedValue(
      Array.from({ length: FREE_QUIZ_LIMIT_PER_DAY }, () => ({
        createdAt: new Date(),
      })),
    );
    expect(await getBraveChoiceQuizForUser(input)).toEqual({
      quiz: null,
      quizUsedToday: FREE_QUIZ_LIMIT_PER_DAY,
      isQuotaReached: true,
    });
    expect(db.quizQuestion.findMany).not.toHaveBeenCalled();
  });
  it("allows premium beyond the free quota", async () => {
    db.user.findUnique.mockResolvedValue({ birthYear: 2010, isPremium: true });
    db.quizLog.findMany.mockImplementation(({ select }) =>
      Promise.resolve(
        select.createdAt
          ? Array.from({ length: FREE_QUIZ_LIMIT_PER_DAY + 1 }, () => ({
              createdAt: new Date(),
            }))
          : [],
      ),
    );
    expect(await getBraveChoiceQuizForUser(input)).toMatchObject({
      isQuotaReached: false,
      quiz: { id: "q1" },
    });
  });
  it("reports exhausted pool separately from exhausted quota", async () => {
    db.quizQuestion.findMany.mockResolvedValue([]);
    expect(await getBraveChoiceQuizForUser(input)).toEqual({
      quiz: null,
      quizUsedToday: 0,
      isQuotaReached: false,
    });
  });
  it("builds the selected question DTO deterministically", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const result = await getBraveChoiceQuizForUser(input);
    expect(result.quiz?.options).toEqual([
      { label: "A", text: "Help", isBrave: true },
      { label: "B", text: "Silence", isBrave: false },
    ]);
  });
  it.each(["A", " a ", "b"])(
    "normalizes submitted option %s and scores it",
    async (chosenOption) => {
      const result = await submitBraveChoiceAnswerForUser({
        ...input,
        questionId: "q1",
        chosenOption,
      });
      expect(result).toMatchObject({
        chosenOption: chosenOption.trim().toUpperCase(),
        isCorrect: chosenOption.trim().toUpperCase() === "A",
        quizUsedToday: 1,
      });
      expect(db.quizLog.create).toHaveBeenCalledTimes(1);
    },
  );
  it.each(["", "C", "optionA"])(
    "rejects invalid option %s without writing",
    async (chosenOption) => {
      await expect(
        submitBraveChoiceAnswerForUser({
          ...input,
          questionId: "q1",
          chosenOption,
        }),
      ).rejects.toMatchObject({ code: "INVALID_OPTION" });
      expect(db.quizLog.create).not.toHaveBeenCalled();
    },
  );
  it.each([
    [null, "QUESTION_NOT_FOUND"],
    [{ ...q, isActive: false }, "QUESTION_NOT_FOUND"],
    [{ ...q, ageSegment: "ANAK" }, "AGE_SEGMENT_MISMATCH"],
    [{ ...q, correctOption: "C" }, "INVALID_QUESTION_OPTION"],
  ])("rejects unavailable or invalid question", async (question, code) => {
    db.quizQuestion.findUnique.mockResolvedValue(question);
    await expect(
      submitBraveChoiceAnswerForUser({
        ...input,
        questionId: "q1",
        chosenOption: "A",
      }),
    ).rejects.toMatchObject({ code });
    expect(db.quizLog.create).not.toHaveBeenCalled();
  });
  it("does not mask persistence failures", async () => {
    db.quizLog.create.mockRejectedValue(new Error("write failed"));
    await expect(
      submitBraveChoiceAnswerForUser({
        ...input,
        questionId: "q1",
        chosenOption: "A",
      }),
    ).rejects.toThrow("write failed");
  });
  it("resets only the caller's progress", async () => {
    db.quizLog.updateMany.mockResolvedValue({ count: 2 });
    expect(await resetBraveChoiceProgressForUser(input)).toEqual({
      resetCount: 2,
    });
    expect(db.quizLog.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
      data: { isCorrect: false },
    });
  });
  it("recomputes statistics from actual answers even after reset", async () => {
    db.quizLog.findMany.mockResolvedValue([
      {
        chosenOption: "a",
        question: { correctOption: "A" },
        createdAt: new Date(),
      },
      {
        chosenOption: "B",
        question: { correctOption: "A" },
        createdAt: new Date(),
      },
    ]);
    expect(await getBraveChoiceStatsForUser("u1")).toEqual({
      total: 2,
      correct: 1,
      pct: 50,
    });
  });
  it("returns zero statistics without history", async () => {
    expect(await getBraveChoiceStatsForUser("u1")).toEqual({
      total: 0,
      correct: 0,
      pct: 0,
    });
  });
});
