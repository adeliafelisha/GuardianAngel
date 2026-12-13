import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ transport: vi.fn(), send: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: m.transport } }));
import { sendEmail } from "@/lib/email";
beforeEach(() => {
  vi.resetAllMocks();
  m.transport.mockReturnValue({ sendMail: m.send });
  for (const [key, value] of Object.entries({
    SMTP_HOST: "localhost",
    SMTP_PORT: "2526",
    SMTP_SECURE: "false",
    SMTP_USER: "qa",
    SMTP_PASS: "qa",
    SMTP_FROM: "qa@example.invalid",
  }))
    vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());
describe("QA SMTP transport boundaries", () => {
  it.each(["SMTP_HOST", "SMTP_USER", "SMTP_PASS"])(
    "rejects missing %s before creating transport",
    async (key) => {
      vi.stubEnv(key, "");
      await expect(
        sendEmail({ to: "a@example.invalid", subject: "QA", text: "fixture" }),
      ).rejects.toThrow("configuration");
      expect(m.transport).not.toHaveBeenCalled();
    },
  );
  it("rejects invalid port", async () => {
    vi.stubEnv("SMTP_PORT", "NaN");
    await expect(
      sendEmail({ to: "a@example.invalid", subject: "QA", text: "fixture" }),
    ).rejects.toThrow("configuration");
  });
  it("forwards HTML and attachments with configured security", async () => {
    await sendEmail({
      to: "a@example.invalid",
      subject: "QA",
      text: "fixture",
      html: "<p>QA</p>",
      attachments: [{ filename: "qa.txt", content: "QA" }],
    });
    expect(m.transport).toHaveBeenCalledWith({
      host: "localhost",
      port: 2526,
      secure: false,
      auth: { user: "qa", pass: "qa" },
    });
    expect(m.send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "qa@example.invalid",
        html: "<p>QA</p>",
        attachments: expect.any(Array),
      }),
    );
  });
  it("propagates delivery failure", async () => {
    m.send.mockRejectedValue(new Error("mailbox unavailable"));
    await expect(
      sendEmail({ to: "a@example.invalid", subject: "QA", text: "fixture" }),
    ).rejects.toThrow("mailbox unavailable");
  });
});
