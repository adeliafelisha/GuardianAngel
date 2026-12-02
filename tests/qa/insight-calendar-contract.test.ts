import { expect, it, vi } from "vitest";
vi.mock("openai", () => ({
  default: vi.fn().mockImplementation(function () {
    return {};
  }),
}));
vi.mock("@/lib/prisma", () => ({ default: {} }));
vi.mock("@/lib/subscription/service", () => ({
  syncUserPremiumStatus: vi.fn(),
}));
import { assertDateKey } from "@/lib/insight/service";
it.each(["2026-02-30", "2026-13-01", "2026-00-01"])(
  "QA-BB-025 rejects nonexistent calendar date %s",
  (date) => {
    expect(
      () => assertDateKey(date),
      "Format-only validation must not accept a nonexistent calendar date",
    ).toThrow();
  },
);
