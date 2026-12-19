import { describe, expect, it } from "vitest";
import { compareQueue, moveSong } from "./song-queue";

describe("신청곡 재생 순서", () => {
  const first = { createdAt: "2026-10-01" };
  const second = { createdAt: "2026-10-02" };
  const third = { createdAt: "2026-10-03" };

  it("저장된 순서가 없으면 신청순으로 재생한다", () => {
    expect([third, first, second].sort(compareQueue)).toEqual([first, second, third]);
  });

  it("양방향으로 이동해도 나머지 곡의 순서를 유지한다", () => {
    const queue = [first, second, third];
    const moved = moveSong(queue, 0, 2);
    expect(moved).toEqual([second, third, first]);
    expect(moveSong(moved, 2, 0)).toEqual([first, second, third]);
    expect(queue).toEqual([first, second, third]);
  });

  it("저장된 순서를 복원하고 새로 승인된 곡은 뒤에 둔다", () => {
    const a = { ...second, queuePosition: 2 };
    const b = { ...third, queuePosition: 0 };
    expect([first, a, b].sort(compareQueue)).toEqual([b, a, first]);
  });
});
