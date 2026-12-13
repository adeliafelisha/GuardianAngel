import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  session: vi.fn(),
  user: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: m.session } } }));
vi.mock("@/lib/prisma", () => ({ default: { user: { findUnique: m.user } } }));
vi.mock("next/headers", () => ({ headers: m.headers }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
import { requireAdminApi } from "@/lib/admin/authorization";
import { requireAdmin } from "@/lib/admin/require-admin";
beforeEach(() => {
  vi.resetAllMocks();
  m.headers.mockResolvedValue(new Headers());
  m.session.mockResolvedValue({ user: { id: "a1", role: "admin" } });
  m.user.mockResolvedValue({ id: "a1", role: "admin" });
  m.redirect.mockImplementation((path) => {
    throw new Error(`redirect:${path}`);
  });
});
afterEach(() => vi.restoreAllMocks());
describe("QA admin access uses current database role", () => {
  it("rejects missing session before querying a user", async () => {
    m.session.mockResolvedValue(null);
    await expect(requireAdminApi()).rejects.toMatchObject({ status: 401 });
    expect(m.user).not.toHaveBeenCalled();
  });
  it.each([null, { id: "a1", role: "user" }])(
    "rejects missing or demoted admin despite cached session role",
    async (user) => {
      m.user.mockResolvedValue(user);
      await expect(requireAdminApi()).rejects.toMatchObject({ status: 403 });
    },
  );
  it("accepts only current admin and forwards request headers", async () => {
    const request = new Request("http://localhost", {
      headers: { "x-qa": "yes" },
    });
    expect(await requireAdminApi(request)).toEqual({ id: "a1", role: "admin" });
    expect(m.session).toHaveBeenCalledWith({ headers: request.headers });
    expect(m.headers).not.toHaveBeenCalled();
  });
  it("redirects unauthenticated server components to login", async () => {
    m.session.mockResolvedValue(null);
    await expect(requireAdmin()).rejects.toThrow("redirect:/login");
  });
  it("redirects a user away from admin pages", async () => {
    m.user.mockResolvedValue({ id: "a1", role: "user" });
    await expect(requireAdmin()).rejects.toThrow("redirect:/home");
  });
  it("propagates infrastructure failure rather than treating it as an allowed admin", async () => {
    m.user.mockRejectedValue(new Error("database unavailable"));
    await expect(requireAdmin()).rejects.toThrow("database unavailable");
    expect(m.redirect).not.toHaveBeenCalled();
  });
});
