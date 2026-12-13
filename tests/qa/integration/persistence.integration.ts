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
import { activateSubscription } from "@/lib/subscription/service";
import { reviewSafetyAlert } from "@/lib/safety-alerts/service";
import { encrypt, decrypt } from "@/lib/encryption";
import { submitBraveChoiceAnswerForUser } from "@/lib/diary/brave-choice-service";

const prefix = `qa-${randomUUID()}`;
const userId = `${prefix}-user`,
  adminId = `${prefix}-admin`;
let questionId: string, alertId: string, paymentId: string;
beforeAll(async () => {
  vi.stubEnv("ENCRYPTION_KEY", "a".repeat(64));
  await db.user.createMany({
    data: [
      {
        id: userId,
        email: `${prefix}@example.invalid`,
        name: "QA",
        birthYear: new Date().getFullYear() - 16,
      },
      {
        id: adminId,
        email: `${prefix}-admin@example.invalid`,
        name: "QA Reviewer",
        role: "admin",
      },
    ],
  });
  const question = await db.quizQuestion.create({
    data: {
      ageSegment: "REMAJA",
      category: "QA",
      scenario: "Dummy",
      optionA: "Ask for help",
      optionB: "Wait",
      correctOption: "A",
      explanationCorrect: "Support",
      explanationIncorrect: "Ask for support",
    },
  });
  questionId = question.id;
  const diary = await db.diary.create({
    data: { userId, date: new Date("2026-11-24T00:00:00Z") },
  });
  const message = await db.diaryMessage.create({
    data: {
      diaryId: diary.id,
      senderType: "USER",
      content: encrypt("QA fixture"),
    },
  });
  const alert = await db.safetyAlert.create({
    data: {
      diaryId: diary.id,
      triggerMessageId: message.id,
      riskLevel: "HIGH",
      category: "OTHER",
      summary: encrypt("QA summary"),
    },
  });
  alertId = alert.id;
  paymentId = (
    await db.payment.create({
      data: {
        orderId: `${prefix}-order`,
        userId,
        grossAmount: 59000,
        status: "settlement",
      },
    })
  ).id;
});
afterAll(async () => {
  // Scope cleanup by exact generated IDs, never delete an existing user's data.
  try {
    await db.user.deleteMany({ where: { id: { in: [userId, adminId] } } });
    if (questionId)
      await db.quizQuestion.deleteMany({ where: { id: questionId } });
  } finally {
    await db.$disconnect();
    vi.unstubAllEnvs();
  }
});
describe("QA PostgreSQL integration, no Prisma mocks", () => {
  it("rolls back a real failed transaction", async () => {
    await expect(
      db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { name: "must roll back" },
        });
        throw new Error("abort fixture");
      }),
    ).rejects.toThrow("abort fixture");
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: userId } })).name,
    ).toBe("QA");
  });
  it("serializes duplicate payment activation into one entitlement", async () => {
    const input = { userId, paymentId, durationMonths: 1 };
    await Promise.all([
      activateSubscription(input),
      activateSubscription(input),
    ]);
    expect(await db.subscription.count({ where: { paymentId } })).toBe(1);
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: userId } })).isPremium,
    ).toBe(true);
  });
  it("does not overwrite a competing safety review", async () => {
    const initial = await db.safetyAlert.findUniqueOrThrow({
      where: { id: alertId },
    });
    const input = {
      status: "REVIEWED" as const,
      reviewNote: "QA reviewed",
      expectedUpdatedAt: initial.updatedAt.toISOString(),
    };
    const outcomes = await Promise.allSettled([
      reviewSafetyAlert(alertId, adminId, input),
      reviewSafetyAlert(alertId, adminId, input),
    ]);
    expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const rejected = outcomes.find(
      (x) => x.status === "rejected",
    ) as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ status: 409 });
    const saved = await db.safetyAlert.findUniqueOrThrow({
      where: { id: alertId },
    });
    expect(saved.reviewNote).not.toBe("QA reviewed");
    expect(decrypt(saved.reviewNote!, { allowLegacyPlaintext: false })).toBe(
      "QA reviewed",
    );
  });
  it("persists a real Brave Choice answer and actual correctness", async () => {
    const result = await submitBraveChoiceAnswerForUser({
      userId,
      questionId,
      chosenOption: " a ",
      timezone: "Asia/Jakarta",
    });
    expect(result.isCorrect).toBe(true);
    expect(
      await db.quizLog.findFirst({ where: { userId, questionId } }),
    ).toMatchObject({ chosenOption: "A", isCorrect: true });
  });
  it("applies unique email constraints under concurrent inserts", async () => {
    const email = `${prefix}-duplicate@example.invalid`,
      ids = [`${prefix}-dup1`, `${prefix}-dup2`];
    try {
      const result = await Promise.allSettled(
        ids.map((id) =>
          db.user.create({ data: { id, email, name: "QA duplicate" } }),
        ),
      );
      expect(result.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    } finally {
      await db.user.deleteMany({ where: { id: { in: ids } } });
    }
  });
});
