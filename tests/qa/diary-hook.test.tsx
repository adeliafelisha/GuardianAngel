// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  getDiaryEntries: vi.fn(),
  getDiaryMessages: vi.fn(),
  getDiaryConversationStarters: vi.fn(),
  sendChatMessageStream: vi.fn(),
}));
vi.mock("@/features/diary/services/diaryServices", () => m);
import { useDiary } from "@/features/diary/hooks/useDiary";
const now = new Date(),
  date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const entry = {
  id: "d1",
  date,
  dateLabel: "Today",
  preview: "QA",
  mood: 3 as const,
  isToday: true,
};
const initial = { id: "u1", name: "QA", plan: "free" as const, streakDays: 1 };
const reply = {
  aiMessage: { id: "a1", role: "ai", text: "Reply", time: "10.00" },
  entry,
  diarySessionsUsedThisMonth: 1,
};
beforeEach(() => {
  vi.resetAllMocks();
  m.getDiaryEntries.mockResolvedValue({
    entries: [entry],
    diarySessionsUsedThisMonth: 1,
  });
  m.getDiaryMessages.mockResolvedValue({
    messages: [{ id: "a0", role: "ai", text: "Hello", time: "09.00" }],
    conversation: null,
  });
  m.getDiaryConversationStarters.mockResolvedValue([
    { id: "s1", label: "Start", messageText: "Hello" },
  ]);
  m.sendChatMessageStream.mockResolvedValue(reply);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function ready() {
  const hook = renderHook(() => useDiary("d1", initial));
  await waitFor(() => expect(hook.result.current.selectedEntry?.id).toBe("d1"));
  await waitFor(() =>
    expect(hook.result.current.isMessagesLoading).toBe(false),
  );
  return hook;
}
describe("QA real useDiary send and recovery state", () => {
  it("loads entries, messages and starters", async () => {
    const { result } = await ready();
    expect(result.current.starters).toHaveLength(1);
    expect(result.current.messages[0].text).toBe("Hello");
    expect(result.current.isReadOnly).toBe(false);
  });
  it("does not send whitespace", async () => {
    const { result } = await ready();
    act(() => result.current.setInputValue(" "));
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(m.sendChatMessageStream).not.toHaveBeenCalled();
  });
  it("commits streaming reply and clears input", async () => {
    const { result } = await ready();
    act(() => result.current.setInputValue("QA message"));
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(result.current.messages.at(-1)?.text).toBe("Reply");
    expect(result.current.inputValue).toBe("");
    expect(result.current.isAiTyping).toBe(false);
  });
  it("prevents duplicate concurrent sends", async () => {
    let finish!: (value: typeof reply) => void;
    m.sendChatMessageStream.mockImplementation(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    const { result } = await ready();
    act(() => result.current.setInputValue("QA message"));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.handleSendMessage();
    });
    await act(async () => {
      await result.current.handleSendMessage();
      finish(reply);
      await pending;
    });
    expect(m.sendChatMessageStream).toHaveBeenCalledTimes(1);
  });
  it("restores input on failed send with confirmed absent persistence", async () => {
    const { result } = await ready();
    m.sendChatMessageStream.mockRejectedValue(new Error("offline"));
    m.getDiaryMessages.mockResolvedValue({ messages: [], conversation: null });
    act(() => result.current.setInputValue("QA message"));
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(result.current.inputValue).toBe("QA message");
    expect(result.current.sendError).toContain("offline");
    expect(result.current.isSendStatusUnknown).toBe(false);
  });
  it("blocks retry when reconciliation is also unavailable", async () => {
    const { result } = await ready();
    m.sendChatMessageStream.mockRejectedValue(new Error("offline"));
    m.getDiaryMessages.mockRejectedValue(new Error("cannot reconcile"));
    act(() => result.current.setInputValue("QA message"));
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(result.current.isSendStatusUnknown).toBe(true);
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(m.sendChatMessageStream).toHaveBeenCalledTimes(1);
  });
  it("retains saved message without restoring duplicate input after disconnect", async () => {
    const { result } = await ready();
    m.sendChatMessageStream.mockRejectedValue(new Error("disconnect"));
    m.getDiaryMessages.mockResolvedValue({
      messages: [
        { role: "user", text: "QA message", time: "10.00" },
        { role: "ai", text: "Saved reply", time: "10.00" },
      ],
      conversation: null,
    });
    act(() => result.current.setInputValue("QA message"));
    await act(async () => {
      await result.current.handleSendMessage();
    });
    expect(result.current.messages.at(-1)?.text).toBe("Saved reply");
    expect(result.current.inputValue).toBe("");
    expect(result.current.isSendStatusUnknown).toBe(false);
  });
  it("ignores stale response after selecting another entry", async () => {
    const olderDate = new Date(now.getTime() - 86400000);
    const older = {
      ...entry,
      id: "d2",
      date: `${olderDate.getFullYear()}-${String(olderDate.getMonth() + 1).padStart(2, "0")}-${String(olderDate.getDate()).padStart(2, "0")}`,
      isToday: false,
    };
    m.getDiaryEntries.mockResolvedValue({
      entries: [entry, older],
      diarySessionsUsedThisMonth: 2,
    });
    let finish!: (value: typeof reply) => void;
    m.sendChatMessageStream.mockImplementation(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    const { result } = await ready();
    act(() => result.current.setInputValue("QA message"));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.handleSendMessage();
    });
    act(() => result.current.setSelectedEntry(older));
    await waitFor(() => expect(result.current.selectedEntry?.id).toBe("d2"));
    await act(async () => {
      finish(reply);
      await pending;
    });
    expect(result.current.selectedEntry?.id).toBe("d2");
    expect(result.current.messages.some((x) => x.text === "Reply")).toBe(false);
  });
  it("exposes starter failure without preventing diary access", async () => {
    m.getDiaryConversationStarters.mockRejectedValue(new Error("starter down"));
    const { result } = await ready();
    expect(result.current.startersError).toBe("starter down");
    expect(result.current.selectedEntry?.id).toBe("d1");
  });
});
