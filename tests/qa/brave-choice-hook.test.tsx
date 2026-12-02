// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  getBraveChoiceStatus: vi.fn(),
  getBraveChoiceQuiz: vi.fn(),
  submitQuizAnswer: vi.fn(),
  resetBraveChoiceProgress: vi.fn(),
}));
vi.mock("@/features/diary/services/diaryServices", () => api);
import { useBraveChoice } from "@/features/diary/hooks/useBraveChoice";
import type { UserProfile } from "@/features/diary/types";
import { PLAN_CONFIG } from "@/features/diary/constants/planConfig";
const user: UserProfile = {
  id: "u1",
  name: "QA",
  plan: "free",
  quizUsedToday: 0,
  diarySessionsUsedThisMonth: 0,
  streakDays: 0,
  totalEntries: 0,
};
beforeEach(() => {
  vi.resetAllMocks();
  api.getBraveChoiceStatus.mockResolvedValue({
    quizUsedToday: 0,
    isQuotaReached: false,
    hasAvailableQuestion: true,
  });
  api.getBraveChoiceQuiz.mockResolvedValue({
    quiz: { id: "q1" },
    quizUsedToday: 0,
    isQuotaReached: false,
  });
});
afterEach(() => cleanup());
describe("QA real Brave Choice hook", () => {
  it("does not request authenticated status without user", () => {
    renderHook(() => useBraveChoice(null));
    expect(api.getBraveChoiceStatus).not.toHaveBeenCalled();
  });
  it("synchronizes status and opens a loaded quiz", async () => {
    const { result } = renderHook(() => useBraveChoice(user));
    await waitFor(() => expect(api.getBraveChoiceStatus).toHaveBeenCalled());
    await act(async () => {
      await result.current.loadQuiz();
    });
    expect(result.current.showModal).toBe(true);
    expect(result.current.currentQuiz?.id).toBe("q1");
    expect(result.current.isLoading).toBe(false);
  });
  it("does not fetch a question after free quota reached", async () => {
    api.getBraveChoiceStatus.mockResolvedValue({
      quizUsedToday: PLAN_CONFIG.free.quizPerDay,
      isQuotaReached: true,
      hasAvailableQuestion: true,
    });
    const { result } = renderHook(() => useBraveChoice(user));
    await waitFor(() => expect(result.current.isQuotaReached).toBe(true));
    await act(async () => {
      await result.current.loadQuiz();
    });
    expect(api.getBraveChoiceQuiz).not.toHaveBeenCalled();
    expect(result.current.showModal).toBe(true);
  });
  it("distinguishes exhausted pool from quota", async () => {
    api.getBraveChoiceQuiz.mockResolvedValue({
      quiz: null,
      quizUsedToday: 0,
      isQuotaReached: false,
    });
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      await result.current.loadQuiz();
    });
    expect(result.current.isQuestionPoolExhausted).toBe(true);
    expect(result.current.isQuotaReached).toBe(false);
  });
  it("exposes load failure and clears it on retry", async () => {
    api.getBraveChoiceQuiz.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      await result.current.loadQuiz();
    });
    expect(result.current.loadError).toBe(true);
    await act(async () => {
      await result.current.loadQuiz();
    });
    expect(result.current.loadError).toBe(false);
    expect(result.current.currentQuiz?.id).toBe("q1");
  });
  it("returns false when answer is not saved", async () => {
    api.submitQuizAnswer.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      expect(await result.current.handleAnswerSubmit("q1", "A")).toBe(false);
    });
    expect(result.current.quizUsedToday).toBe(0);
  });
  it("updates quota from persisted answer", async () => {
    api.submitQuizAnswer.mockResolvedValue({
      quizUsedToday: PLAN_CONFIG.free.quizPerDay,
    });
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      expect(await result.current.handleAnswerSubmit("q1", "A")).toBe(true);
    });
    expect(result.current.isQuotaReached).toBe(true);
    expect(result.current.quizRemaining).toBe(0);
  });
  it("does not cap premium at the free limit", async () => {
    api.submitQuizAnswer.mockResolvedValue({ quizUsedToday: 99 });
    const { result } = renderHook(() =>
      useBraveChoice({ ...user, plan: "premium" }),
    );
    await act(async () => {
      await result.current.handleAnswerSubmit("q1", "A");
    });
    expect(result.current.quizRemaining).toBe(Infinity);
    expect(result.current.isQuotaReached).toBe(false);
  });
  it("resets progress then loads next question", async () => {
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      await result.current.handleResetQuestions();
    });
    expect(api.resetBraveChoiceProgress).toHaveBeenCalledOnce();
    expect(result.current.currentQuiz?.id).toBe("q1");
    expect(result.current.isResetting).toBe(false);
  });
  it("retains exhausted state after reset failure", async () => {
    api.resetBraveChoiceProgress.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      await result.current.handleResetQuestions();
    });
    expect(result.current.isQuestionPoolExhausted).toBe(true);
    expect(result.current.isResetting).toBe(false);
  });
  it("clears modal state on close", async () => {
    const { result } = renderHook(() => useBraveChoice(user));
    await act(async () => {
      await result.current.loadQuiz();
    });
    act(() => result.current.closeModal());
    expect(result.current.showModal).toBe(false);
    expect(result.current.currentQuiz).toBeNull();
  });
});
