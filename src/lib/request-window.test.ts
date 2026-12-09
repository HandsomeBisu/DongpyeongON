import { describe, expect, it } from "vitest";
import { getSongRequestWindow } from "./request-window";

describe("getSongRequestWindow", () => {
  it.each([
    ["오전 5시 직전", "2026-12-31T19:59:59.999Z", "2026-12-31T15", "2026-12-31T06:00:00.000Z", "2026-12-31T20:00:00.000Z", ["2026-12-31"]],
    ["오전 5시", "2026-12-31T20:00:00.000Z", "2027-01-01T05", "2026-12-31T20:00:00.000Z", "2027-01-01T06:00:00.000Z", ["2026-12-31", "2027-01-01"]],
    ["오후 3시 직전", "2027-01-01T05:59:59.999Z", "2027-01-01T05", "2026-12-31T20:00:00.000Z", "2027-01-01T06:00:00.000Z", ["2026-12-31", "2027-01-01"]],
    ["오후 3시", "2027-01-01T06:00:00.000Z", "2027-01-01T15", "2027-01-01T06:00:00.000Z", "2027-01-01T20:00:00.000Z", ["2027-01-01"]],
  ])("%s의 신청 구간을 계산한다", (_, now, key, start, end, legacyKeys) => {
    const window = getSongRequestWindow(new Date(now));
    expect(window).toEqual({ key, start: new Date(start), end: new Date(end), legacyKeys });
  });
});
