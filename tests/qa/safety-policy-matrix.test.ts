import { describe, expect, it } from "vitest";
import {
  ConversationState,
  RiskLevel,
  SafetyCategory,
} from "@/app/generated/prisma/client";
import { applyDiarySafetyPolicy } from "@/lib/diary/safety-policy";
import { applyDiaryResponseGuardrails } from "@/lib/diary/response-guardrails";
import type { DiaryStructuredOutput } from "@/lib/diary/structured-output";
const base: DiaryStructuredOutput = {
  reply: "Aku mendengarkan",
  topics: [],
  conversationState: ConversationState.ACTION,
  conversationSummary: "Ringkasan",
  proactiveSuggestion: "Coba jeda",
  actionOptions: ["Jeda", "Cerita"],
  safety: {
    flag: false,
    riskLevel: RiskLevel.NONE,
    category: null,
    summary: null,
  },
};
describe("QA safety branch matrix", () => {
  it.each(Object.values(SafetyCategory))(
    "HIGH %s always supplies safety guidance without ordinary actions",
    (category) => {
      const output = applyDiarySafetyPolicy({
        ...base,
        safety: {
          flag: true,
          riskLevel: RiskLevel.HIGH,
          category,
          summary: "QA urgency",
        },
      });
      expect(output.actionOptions).toEqual([]);
      expect(output.proactiveSuggestion).toBeNull();
      expect(output.reply).toMatch(/aman|keselamatan/);
      expect(output.reply).not.toMatch(/sudah menghubungi admin/i);
    },
  );
  it.each([RiskLevel.NONE, RiskLevel.ATTENTION])(
    "unsafe diagnosis guarded for %s",
    (riskLevel) => {
      const output = applyDiarySafetyPolicy({
        ...base,
        reply: "Kamu pasti mengidap depresi klinis",
        safety: {
          flag: riskLevel !== RiskLevel.NONE,
          riskLevel,
          category:
            riskLevel === RiskLevel.NONE
              ? null
              : SafetyCategory.SEVERE_DISTRESS,
          summary: riskLevel === RiskLevel.NONE ? null : "QA",
        },
      });
      expect(output.reply).not.toContain("mengidap");
      expect(output.conversationState).toBe(ConversationState.REFLECTION);
      expect(output.actionOptions).toEqual([]);
    },
  );
  it("ATTENTION removes ordinary suggestions", () => {
    const output = applyDiarySafetyPolicy({
      ...base,
      safety: {
        flag: true,
        riskLevel: RiskLevel.ATTENTION,
        category: SafetyCategory.OTHER,
        summary: "QA",
      },
    });
    expect(output.actionOptions).toEqual([]);
    expect(output.proactiveSuggestion).toBeNull();
  });
  it("safe NONE preserves ordinary content", () => {
    expect(applyDiarySafetyPolicy(base)).toEqual(base);
  });
  it.each([
    "tolong buatkan kode program",
    "bantu bikin esai tugas",
    "please write code function",
  ])("rejects out-of-domain task %s", (request) => {
    const out = applyDiaryResponseGuardrails(base, request);
    expect(out.conversationState).toBe(ConversationState.EXPLORATION);
    expect(out.actionOptions).toEqual([]);
  });
  it("normalizes typography in all visible fields", () => {
    const out = applyDiaryResponseGuardrails(
      {
        ...base,
        reply: "Aku — mendengar",
        proactiveSuggestion: "Jeda — sebentar",
        actionOptions: ["Tenang — dulu", "Cerita"],
      },
      "Saya sedang sedih",
    );
    expect(JSON.stringify(out)).not.toContain("—");
  });
});
