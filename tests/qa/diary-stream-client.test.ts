import { afterEach, describe, expect, it, vi } from "vitest";
import { sendChatMessageStream } from "@/features/diary/services/diaryServices";
const done = {
  aiMessage: { id: "a1", role: "ai", text: "Aku mendengar", time: "10.00" },
  entry: {
    id: "d1",
    date: "2026-11-24",
    dateLabel: "Hari ini",
    preview: "QA",
    mood: 3,
    isToday: true,
  },
  diarySessionsUsedThisMonth: 1,
};
function stream(parts: string[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts)
        controller.enqueue(new TextEncoder().encode(part));
      controller.close();
    },
  });
}
afterEach(() => vi.unstubAllGlobals());
describe("QA streaming client framing and failures", () => {
  it.each([1, 2, 7, 64])(
    "handles SSE split at %s bytes and UTF8 text",
    async (size) => {
      const text = `event: chunk\ndata: {"text":"Aku mendengar"}\n\nevent: done\ndata: ${JSON.stringify(done)}\n\n`;
      const bytes = new TextEncoder().encode(text);
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          for (let i = 0; i < bytes.length; i += size)
            c.enqueue(bytes.slice(i, i + size));
          c.close();
        },
      });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, body }));
      const chunks = vi.fn();
      expect(
        await sendChatMessageStream("today", "QA", { onChunk: chunks }),
      ).toEqual(done);
      expect(chunks).toHaveBeenCalledWith("Aku mendengar");
    },
  );
  it("accepts final event without trailing separator", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        body: stream([`event: done\ndata: ${JSON.stringify(done)}`]),
      }),
    );
    expect(await sendChatMessageStream("today", "QA")).toEqual(done);
  });
  it("propagates server event errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        body: stream([
          'event: error\ndata: {"error":"QA provider unavailable"}\n\n',
        ]),
      }),
    );
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow(
      "QA provider unavailable",
    );
  });
  it("rejects closed connection without done", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        body: stream(['event: chunk\ndata: {"text":"partial"}\n\n']),
      }),
    );
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow(
      "belum lengkap",
    );
  });
  it("rejects malformed done without treating the send as success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        body: stream(['event: done\ndata: {"entry":null}\n\n']),
      }),
    );
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow(
      "tidak valid",
    );
  });
  it("rejects missing stream body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, body: null }));
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow(
      "tidak tersedia",
    );
  });
  it("forwards non-success response reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "quota" }),
      }),
    );
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow("quota");
  });
  it("does not hide a broken reader", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        body: new ReadableStream({
          start(c) {
            c.error(new Error("disconnect"));
          },
        }),
      }),
    );
    await expect(sendChatMessageStream("today", "QA")).rejects.toThrow(
      "disconnect",
    );
  });
});
