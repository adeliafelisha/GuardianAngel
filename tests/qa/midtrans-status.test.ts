import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getVerifiedMidtransPayment } from "@/lib/midtrans-status";
const fetchMock = vi.fn();
const paid = {
  order_id: "QA/order",
  gross_amount: "59000.00",
  status_code: "200",
  transaction_status: "settlement",
  currency: "IDR",
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("MIDTRANS_SERVER_KEY", "qa-only-key");
  vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
  fetchMock.mockResolvedValue({ ok: true, json: async () => paid });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("QA verified Midtrans status trust boundary", () => {
  it("requires a configured key before any network request", async () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "");
    await expect(getVerifiedMidtransPayment("QA/order", 59000)).rejects.toThrow(
      "MIDTRANS_NOT_CONFIGURED",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("uses encoded order, sandbox endpoint, no cache and authenticated request", async () => {
    expect(await getVerifiedMidtransPayment("QA/order", 59000)).toEqual({
      paymentType: null,
      vaNumber: null,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.sandbox.midtrans.com/v2/QA%2Forder/status",
      expect.objectContaining({
        cache: "no-store",
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from("qa-only-key:").toString("base64")}`,
        }),
      }),
    );
  });
  it("selects production only when explicitly configured", async () => {
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "true");
    await getVerifiedMidtransPayment("QA/order", 59000);
    expect(fetchMock.mock.calls[0][0]).toContain("https://api.midtrans.com/");
  });
  it.each([
    { order_id: "other" },
    { gross_amount: "1" },
    { gross_amount: "NaN" },
    { currency: "USD" },
  ])("rejects mismatched authoritative status %j", async (override) => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ ...paid, ...override }),
    });
    await expect(getVerifiedMidtransPayment("QA/order", 59000)).rejects.toThrow(
      "MIDTRANS_STATUS_MISMATCH",
    );
  });
  it.each(["pending", "cancel", "deny", "expire", "challenge"])(
    "does not grant premium for %s",
    async (transaction_status) => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ ...paid, transaction_status }),
      });
      expect(await getVerifiedMidtransPayment("QA/order", 59000)).toBeNull();
    },
  );
  it.each(["accept", "challenge", "deny"])(
    "capture requires accepted fraud status %s",
    async (fraud_status) => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({
          ...paid,
          transaction_status: "capture",
          fraud_status,
          payment_type: "bank_transfer",
          va_numbers: [{ va_number: "123" }],
        }),
      });
      expect(await getVerifiedMidtransPayment("QA/order", 59000)).toEqual(
        fraud_status === "accept"
          ? { paymentType: "bank_transfer", vaNumber: "123" }
          : null,
      );
    },
  );
  it("propagates network errors", async () => {
    fetchMock.mockRejectedValue(new Error("timeout"));
    await expect(getVerifiedMidtransPayment("QA/order", 59000)).rejects.toThrow(
      "timeout",
    );
  });
  it("rejects non-success provider responses", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    await expect(getVerifiedMidtransPayment("QA/order", 59000)).rejects.toThrow(
      "MIDTRANS_STATUS_UNAVAILABLE",
    );
  });
});
