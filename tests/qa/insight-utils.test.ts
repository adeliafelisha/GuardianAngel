import { describe, expect, it } from "vitest";
import {
  getMonthData,
  getAverageMood,
  getPeakMood,
  getLowMood,
  countStableDays,
  getDayDifference,
  getRelativeLabel,
  getAvgLabel,
  formatDateID,
} from "@/features/insight/lib/insight-utils";
describe("QA insight date and aggregation boundaries", () => {
  it.each([
    [2024, 1, 29],
    [2025, 1, 28],
    [2026, 0, 31],
    [2026, 3, 30],
  ])("builds calendar %s/%s", (y, m, n) => {
    const result = getMonthData(y, m, {});
    expect(result).toHaveLength(n);
    expect(result.every((x) => x.mood === null)).toBe(true);
  });
  it("uses only recorded days for averages and extremes", () => {
    const data = getMonthData(2026, 10, { "2026-11-01": 2, "2026-11-02": 5 });
    expect(getAverageMood(data)).toBe(3.5);
    expect(getPeakMood(data)).toBe(5);
    expect(getLowMood(data)).toBe(2);
    expect(countStableDays(data)).toBe(1);
  });
  it("returns zero summary without observations", () => {
    const data = getMonthData(2026, 10, {});
    expect([
      getAverageMood(data),
      getPeakMood(data),
      getLowMood(data),
      countStableDays(data),
    ]).toEqual([0, 0, 0, 0]);
  });
  it("handles year boundary without mutating the dates array", () => {
    const dates = ["2026-01-01", "2025-12-31"];
    expect(getDayDifference(dates[0], dates[1])).toBe(1);
    expect(getRelativeLabel(dates[1], dates)).toBe("Kemarin");
    expect(dates).toEqual(["2026-01-01", "2025-12-31"]);
  });
  it.each([
    [4.5, "Sangat baik"],
    [3.5, "Cenderung baik"],
    [2.5, "Cukup stabil"],
    [1.5, "Perlu dijaga"],
    [1, "Perlu perhatian"],
  ])("labels boundary score %s", (n, label) => {
    expect(getAvgLabel(n)).toBe(label);
  });
  it("formats Indonesian dates", () => {
    expect(formatDateID("2026-11-24")).toBe("24 November 2026");
  });
});
