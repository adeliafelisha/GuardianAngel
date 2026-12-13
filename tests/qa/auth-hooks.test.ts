import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  make: vi.fn((options) => ({ options })),
  send: vi.fn(),
  user: { findUnique: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
  account: { findFirst: vi.fn(), findMany: vi.fn() },
}));
vi.mock("better-auth", () => ({ betterAuth: m.make }));
vi.mock("better-auth/adapters/prisma", () => ({
  prismaAdapter: vi.fn(() => ({})),
}));
vi.mock("better-auth/plugins", () => ({ openAPI: vi.fn(() => ({})) }));
vi.mock("@/lib/email", () => ({ sendEmail: m.send }));
vi.mock("@/lib/prisma", () => ({ default: m }));
async function options() {
  await import("@/lib/auth");
  return m.make.mock.calls[0][0];
}
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3100");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  m.user.findUnique.mockResolvedValue({ status: "Aktif", image: null });
  m.account.findFirst.mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
describe("QA auth production configuration hooks", () => {
  it("keeps privilege, entitlement and streak fields server-owned", async () => {
    const fields = (await options()).user.additionalFields;
    for (const name of ["role", "isPremium", "status", "currentStreak"]) {
      expect(fields[name].input).toBe(false);
    }
    expect(fields.birthYear.input).not.toBe(false);
    expect(fields.gender.input).not.toBe(false);
  });
  it("normalizes configured origin", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "example.invalid/path");
    expect((await options()).baseURL).toBe("https://example.invalid");
  });
  it("uses non-local public origin on Vercel", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://qa.example.invalid/path");
    expect((await options()).baseURL).toBe("https://qa.example.invalid");
  });
  it("falls back to production deployment origin when Vercel app URL is local", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "qa.example.invalid");
    expect((await options()).baseURL).toBe("https://qa.example.invalid");
  });
  it("rejects inactive account before session creation", async () => {
    m.user.findUnique.mockResolvedValue({ status: "Nonaktif" });
    await expect(
      (await options()).databaseHooks.session.create.before({ userId: "u1" }),
    ).rejects.toThrow("dinonaktifkan");
  });
  it("preserves active session payload", async () => {
    const o = await options();
    expect(
      await o.databaseHooks.session.create.before({
        userId: "u1",
        token: "dummy",
      }),
    ).toEqual({ data: { userId: "u1", token: "dummy" } });
  });
  it("does not query status when incoming session has no user ID", async () => {
    await (await options()).databaseHooks.session.create.before({});
    expect(m.user.findUnique).not.toHaveBeenCalled();
  });
  it("sends reset email with app token URL", async () => {
    await (
      await options()
    ).emailAndPassword.sendResetPassword({
      user: { id: "u1", name: "QA", email: "qa@example.invalid" },
      url: "https://auth.example.invalid/reset-password/token-123",
    });
    expect(m.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "qa@example.invalid",
        text: expect.stringContaining(
          "http://localhost:3100/reset-password?token=token-123",
        ),
      }),
    );
  });
  it("uses fallback reset page for malformed provider URL", async () => {
    await (
      await options()
    ).emailAndPassword.sendResetPassword({
      user: { name: "", email: "qa@example.invalid" },
      url: "not a url",
    });
    expect(m.send.mock.calls[0][0].text).toContain(
      "http://localhost:3100/reset-password",
    );
  });
  it("propagates reset delivery failure", async () => {
    m.send.mockRejectedValueOnce(new Error("SMTP down"));
    await expect(
      (await options()).emailAndPassword.sendResetPassword({
        user: { email: "qa@example.invalid" },
        url: "https://example.invalid/token",
      }),
    ).rejects.toThrow("SMTP down");
  });
  it("includes exact verification URL in mail", async () => {
    await (
      await options()
    ).emailVerification.sendVerificationEmail({
      user: { id: "u1", email: "qa@example.invalid" },
      url: "https://example.invalid/verify?token=qa",
    });
    expect(m.send.mock.calls[0][0].text).toContain(
      "https://example.invalid/verify?token=qa",
    );
  });
  it("cleans up registration when verification mail fails", async () => {
    m.send.mockRejectedValueOnce(new Error("SMTP down"));
    await expect(
      (await options()).emailVerification.sendVerificationEmail({
        user: { id: "u1", email: "qa@example.invalid" },
        url: "https://example.invalid",
      }),
    ).rejects.toThrow("Pembuatan akun dibatalkan");
    expect(m.user.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ id: "u1" }, { email: "qa@example.invalid" }] },
    });
  });
  it("does not synchronize picture for credential creation", async () => {
    await (
      await options()
    ).databaseHooks.account.create.after({
      providerId: "credential",
      userId: "u1",
    });
    expect(m.account.findFirst).not.toHaveBeenCalled();
  });
  it("keeps existing image rather than overwriting it", async () => {
    m.user.findUnique.mockResolvedValue({ image: "existing" });
    await (
      await options()
    ).databaseHooks.account.create.after({
      providerId: "google",
      userId: "u1",
    });
    expect(m.user.update).not.toHaveBeenCalled();
  });
  it("copies Google picture from ID-token payload on linked account creation", async () => {
    const payload = Buffer.from(
      JSON.stringify({ picture: "https://example.invalid/avatar" }),
    ).toString("base64url");
    m.account.findFirst.mockResolvedValue({
      idToken: `header.${payload}.signature`,
    });
    await (
      await options()
    ).databaseHooks.account.create.after({
      providerId: "google",
      userId: "u1",
    });
    expect(m.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { image: "https://example.invalid/avatar" },
    });
  });
  it.each([null, "invalid", "header.%%%bad.signature"])(
    "ignores missing/malformed ID token %s",
    async (idToken) => {
      m.account.findFirst.mockResolvedValue({ idToken });
      await (
        await options()
      ).databaseHooks.session.create.after({ userId: "u1" });
      expect(m.user.update).not.toHaveBeenCalled();
    },
  );
  it("reads credential/Google state from actual account rows", async () => {
    m.account.findMany.mockResolvedValue([
      { providerId: "google", password: null },
      { providerId: "credential", password: "hashed" },
    ]);
    const mod = await import("@/lib/auth");
    expect(await mod.getUserSecurityState("u1")).toEqual({
      hasPassword: true,
      isGoogleLinked: true,
      providerIds: ["google", "credential"],
    });
  });
});
