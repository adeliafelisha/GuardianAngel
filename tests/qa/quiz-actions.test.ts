import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  cache: vi.fn(),
  quizQuestion: {
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findUnique: vi.fn(),
  },
}));
vi.mock("@/lib/admin/require-admin", () => ({ requireAdmin: m.admin }));
vi.mock("next/cache", () => ({ revalidatePath: m.cache }));
vi.mock("@/lib/prisma", () => ({ default: m }));
import { Prisma } from "@/app/generated/prisma/client";
import {
  createQuizQuestionAction,
  updateQuizQuestionAction,
  deleteQuizQuestionAction,
  toggleQuizQuestionActiveAction,
} from "@/lib/admin/quiz-action";
const question = {
  scenario: " QA scenario ",
  category: "Safety",
  optionA: "Ask for help",
  optionB: "Stay silent",
  correctOption: "A" as const,
  explanationCorrect: "Get support",
  explanationIncorrect: "Seek support",
  ageSegment: "REMAJA" as const,
  isActive: true,
};
beforeEach(() => {
  vi.resetAllMocks();
  m.admin.mockResolvedValue({ id: "a1" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
describe("QA-WB-002 quiz CMS server actions", () => {
  it.each([
    () => createQuizQuestionAction(question),
    () => updateQuizQuestionAction({ ...question, id: "q1" }),
    () => deleteQuizQuestionAction("q1"),
    () => toggleQuizQuestionActiveAction("q1"),
  ])(
    "rejects unauthorized mutation before touching quiz data",
    async (action) => {
      m.admin.mockRejectedValue(new Error("Forbidden"));
      expect(await action()).toMatchObject({ success: false });
      for (const fn of Object.values(m.quizQuestion))
        expect(fn).not.toHaveBeenCalled();
    },
  );
  it.each(["scenario", "category", "optionA", "optionB"] as const)(
    "rejects blank %s",
    async (field) => {
      expect(
        await createQuizQuestionAction({ ...question, [field]: " " }),
      ).toMatchObject({ success: false });
      expect(m.quizQuestion.create).not.toHaveBeenCalled();
    },
  );
  it.each(["ANAK", "REMAJA", "MAHASISWA", "DEWASA_MUDA"] as const)(
    "creates question for %s",
    async (ageSegment) => {
      expect(
        await createQuizQuestionAction({ ...question, ageSegment }),
      ).toMatchObject({ success: true });
      expect(m.quizQuestion.create).toHaveBeenCalledWith({
        data: { ...question, scenario: "QA scenario", ageSegment },
      });
      expect(m.cache).toHaveBeenCalledWith("/admin/quiz");
    },
  );
  it("updates only selected question", async () => {
    expect(
      await updateQuizQuestionAction({ ...question, id: "q1" }),
    ).toMatchObject({ success: true });
    expect(m.quizQuestion.update).toHaveBeenCalledWith({
      where: { id: "q1" },
      data: { ...question, scenario: "QA scenario" },
    });
  });
  it("rejects missing update id", async () => {
    expect(
      await updateQuizQuestionAction({ ...question, id: "" }),
    ).toMatchObject({ success: false });
    expect(m.quizQuestion.update).not.toHaveBeenCalled();
  });
  it("offers deactivation rather than deleting referenced content", async () => {
    m.quizQuestion.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("FK", {
        code: "P2003",
        clientVersion: "qa",
      }),
    );
    expect(await deleteQuizQuestionAction("q1")).toMatchObject({
      success: false,
      error: expect.stringContaining("Nonaktifkan"),
    });
    expect(m.cache).not.toHaveBeenCalled();
  });
  it("deletes unreferenced question", async () => {
    expect(await deleteQuizQuestionAction("q1")).toMatchObject({
      success: true,
    });
    expect(m.quizQuestion.delete).toHaveBeenCalledWith({ where: { id: "q1" } });
  });
  it.each([true, false])("toggles active from %s", async (isActive) => {
    m.quizQuestion.findUnique.mockResolvedValue({ isActive });
    await toggleQuizQuestionActiveAction("q1");
    expect(m.quizQuestion.update).toHaveBeenCalledWith({
      where: { id: "q1" },
      data: { isActive: !isActive },
    });
  });
  it("rejects a missing question", async () => {
    m.quizQuestion.findUnique.mockResolvedValue(null);
    expect(await toggleQuizQuestionActiveAction("missing")).toMatchObject({
      success: false,
    });
    expect(m.quizQuestion.update).not.toHaveBeenCalled();
  });
  it("does not refresh after database failure", async () => {
    m.quizQuestion.create.mockRejectedValue(new Error("offline"));
    expect(await createQuizQuestionAction(question)).toEqual({
      success: false,
      error: "offline",
    });
    expect(m.cache).not.toHaveBeenCalled();
  });
});
