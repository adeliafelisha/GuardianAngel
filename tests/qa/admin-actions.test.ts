import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  cache: vi.fn(),
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  payment: { create: vi.fn() },
  subscription: { create: vi.fn(), updateMany: vi.fn() },
  session: { deleteMany: vi.fn() },
  transaction: vi.fn(),
}));
vi.mock("@/lib/admin/require-admin", () => ({ requireAdmin: m.admin }));
vi.mock("next/cache", () => ({ revalidatePath: m.cache }));
vi.mock("@/lib/prisma", () => ({
  default: { ...m, $transaction: m.transaction },
}));
import {
  createUserAction,
  updateUserAction,
  deleteUserAction,
  toggleStatusAction,
  togglePremiumAction,
} from "@/lib/admin/action";

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-24T09:00:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.admin.mockResolvedValue({ id: "admin" });
  m.user.findUnique.mockResolvedValue(null);
  m.payment.create.mockResolvedValue({ id: "payment" });
  m.transaction.mockImplementation((fn) => fn(m));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe("QA-WB-001 admin mutation contracts", () => {
  const valid = {
    name: " QA User ",
    email: " QA@Example.invalid ",
    isPremium: false,
    status: "Aktif" as const,
  };
  const update = {
    id: "u1",
    name: "Revised",
    isPremium: false,
    status: "Aktif" as const,
  };
  it.each([
    ["create", () => createUserAction(valid)],
    ["update", () => updateUserAction(update)],
    ["delete", () => deleteUserAction("u1")],
    ["status", () => toggleStatusAction("u1")],
    ["premium", () => togglePremiumAction("u1")],
  ])(
    "rejects %s before database access when admin check fails",
    async (_, action) => {
      m.admin.mockRejectedValue(new Error("Forbidden"));
      expect(await action()).toEqual({ success: false, error: "Forbidden" });
      expect(m.user.findUnique).not.toHaveBeenCalled();
      expect(m.transaction).not.toHaveBeenCalled();
      expect(m.user.delete).not.toHaveBeenCalled();
      expect(m.cache).not.toHaveBeenCalled();
    },
  );
  it.each([
    { name: "", email: "qa@example.invalid" },
    { name: "QA", email: "invalid" },
    { name: "x".repeat(121), email: "qa@example.invalid" },
  ])("rejects invalid create %j", async (input) => {
    expect(await createUserAction({ ...valid, ...input })).toMatchObject({
      success: false,
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });
  it("normalizes identity and creates a basic user without entitlement", async () => {
    expect(await createUserAction(valid)).toMatchObject({ success: true });
    expect(m.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "QA User",
        email: "qa@example.invalid",
        role: "user",
        isPremium: false,
      }),
    });
    expect(m.subscription.create).not.toHaveBeenCalled();
    expect(m.cache).toHaveBeenCalledWith("/admin/users");
  });
  it("does not write a duplicate email", async () => {
    m.user.findUnique.mockResolvedValue({ id: "existing" });
    expect(await createUserAction(valid)).toEqual({
      success: false,
      error: "Email sudah terdaftar",
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });
  it("creates linked payment and subscription for an admin premium grant", async () => {
    expect(await createUserAction({ ...valid, isPremium: true })).toMatchObject(
      { success: true },
    );
    const userId = m.user.create.mock.calls[0][0].data.id;
    expect(m.payment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId,
        grossAmount: 0,
        status: "settlement",
        durationMonths: 1200,
      }),
    });
    expect(m.subscription.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId,
        paymentId: "payment",
        isActive: true,
        expiresAt: new Date("2126-11-24T09:00:00Z"),
      }),
    });
  });
  it.each([false, true])(
    "updates without duplicate entitlement when premium remains %s",
    async (isPremium) => {
      m.user.findUnique.mockResolvedValue({ isPremium });
      expect(await updateUserAction({ ...update, isPremium })).toMatchObject({
        success: true,
      });
      expect(m.payment.create).not.toHaveBeenCalled();
      expect(m.subscription.updateMany).not.toHaveBeenCalled();
    },
  );
  it("grants premium during update", async () => {
    m.user.findUnique.mockResolvedValue({ isPremium: false });
    await updateUserAction({ ...update, isPremium: true });
    expect(m.subscription.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "u1", paymentId: "payment" }),
    });
  });
  it("revokes entitlement and sessions when updating to inactive basic", async () => {
    m.user.findUnique.mockResolvedValue({ isPremium: true });
    await updateUserAction({ ...update, status: "Nonaktif" });
    expect(m.subscription.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", isActive: true },
      data: { isActive: false },
    });
    expect(m.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
  });
  it.each(["", "x".repeat(121)])(
    "rejects invalid update name",
    async (name) => {
      expect(await updateUserAction({ ...update, name })).toMatchObject({
        success: false,
      });
      expect(m.transaction).not.toHaveBeenCalled();
    },
  );
  it.each([
    updateUserAction.bind(null, update),
    toggleStatusAction.bind(null, "missing"),
    togglePremiumAction.bind(null, "missing"),
  ])("rejects missing mutation target", async (action) => {
    expect(await action()).toEqual({
      success: false,
      error: "User tidak ditemukan",
    });
    expect(m.transaction).not.toHaveBeenCalled();
  });
  it("prevents self deletion", async () => {
    expect(await deleteUserAction("admin")).toMatchObject({ success: false });
    expect(m.user.delete).not.toHaveBeenCalled();
  });
  it("deletes the selected user and refreshes admin pages", async () => {
    expect(await deleteUserAction("u1")).toMatchObject({ success: true });
    expect(m.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
    expect(m.cache).toHaveBeenCalledWith("/admin");
  });
  it.each(["Aktif", "Nonaktif"])(
    "toggles %s and invalidates sessions only on deactivation",
    async (status) => {
      m.user.findUnique.mockResolvedValue({ status });
      await toggleStatusAction("u1");
      expect(m.user.update).toHaveBeenCalledWith({
        where: { id: "u1" },
        data: { status: status === "Aktif" ? "Nonaktif" : "Aktif" },
      });
      expect(m.session.deleteMany).toHaveBeenCalledTimes(
        status === "Aktif" ? 1 : 0,
      );
    },
  );
  it.each([false, true])(
    "toggles premium from %s with matching subscription effect",
    async (isPremium) => {
      m.user.findUnique.mockResolvedValue({ isPremium });
      expect(await togglePremiumAction("u1")).toMatchObject({ success: true });
      expect(m.subscription.create).toHaveBeenCalledTimes(isPremium ? 0 : 1);
      expect(m.subscription.updateMany).toHaveBeenCalledTimes(
        isPremium ? 1 : 0,
      );
    },
  );
  it("does not report success or refresh caches when transaction rejects", async () => {
    m.transaction.mockRejectedValue(new Error("transaction aborted"));
    expect(await createUserAction(valid)).toEqual({
      success: false,
      error: "transaction aborted",
    });
    expect(m.cache).not.toHaveBeenCalled();
  });
});
