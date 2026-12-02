import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@/app/generated/prisma/client");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  return {
    default: new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.QA_DATABASE_URL }),
    }),
  };
});
import db from "@/lib/prisma";
import { createMoodLog } from "@/lib/mood/service";
import { submitBraveChoiceAnswerForUser } from "@/lib/diary/brave-choice-service";
import { FREE_QUIZ_LIMIT_PER_DAY } from "@/lib/subscription/plans";
const prefix = `qa-race-${randomUUID()}`,
  moodUser = prefix + "-mood",
  quizUser = prefix + "-quiz";
let questionId: string;
beforeAll(async () => {
  await db.user.createMany({
    data: [moodUser, quizUser].map((id) => ({
      id,
      email: id + "@example.invalid",
      name: "QA Race",
      birthYear: new Date().getFullYear() - 16,
    })),
  });
  questionId = (
    await db.quizQuestion.create({
      data: {
        ageSegment: "REMAJA",
        category: "QA",
        scenario: "QA",
        optionA: "Help",
        optionB: "Wait",
        correctOption: "A",
        explanationCorrect: "Help",
        explanationIncorrect: "Ask for help",
      },
    })
  ).id;
  await db.quizLog.createMany({
    data: Array.from({ length: FREE_QUIZ_LIMIT_PER_DAY - 1 }, () => ({
      userId: quizUser,
      questionId,
      chosenOption: "B",
      isCorrect: false,
    })),
  });
});
afterAll(async () => {
  try {
    await db.user.deleteMany({ where: { id: { in: [moodUser, quizUser] } } });
    if (questionId)
      await db.quizQuestion.deleteMany({ where: { id: questionId } });
  } finally {
    await db.$disconnect();
  }
});
describe("QA real concurrent quota invariants", () => {
  it("QA-BB-010 allows at most one mood check-in for concurrent same-day requests", async () => {
    // Start real requests together; a barrier inside the locked read would deadlock.
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        createMoodLog({
          userId: moodUser,
          moodScore: 3,
          timezone: "Asia/Jakarta",
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    for (const result of results) {
      if (result.status === "rejected") {
        expect(result.reason.message).toBe(
          "Kamu sudah mengisi mood check-in hari ini.",
        );
      }
    }
    expect(
      await db.moodLog.count({ where: { userId: moodUser } }),
      "Same-day duplicate requests must not create multiple mood logs",
    ).toBe(1);
  });
  it("QA-BB-019 never exceeds the free quota during concurrent submissions", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        submitBraveChoiceAnswerForUser({
          userId: quizUser,
          questionId,
          chosenOption: "B",
          timezone: "Asia/Jakarta",
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    for (const result of results) {
      if (result.status === "rejected")
        expect(result.reason.code).toBe("QUIZ_QUOTA_EXCEEDED");
    }
    expect(
      await db.quizLog.count({ where: { userId: quizUser } }),
      "Read-count then create must not bypass daily quota",
    ).toBeLessThanOrEqual(FREE_QUIZ_LIMIT_PER_DAY);
  });
});
