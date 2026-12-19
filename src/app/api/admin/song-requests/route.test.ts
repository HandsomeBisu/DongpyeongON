import { beforeEach, expect, it, vi } from "vitest";
import { PATCH } from "./route";

const { get, update, verify } = vi.hoisted(() => ({
  get: vi.fn(), update: vi.fn(), verify: vi.fn(),
}));

vi.mock("@/lib/admin-session", () => ({ verifyAdminCategoryRequest: verify }));
vi.mock("@/lib/api-auth", () => ({ apiError: (error: unknown) => { throw error; } }));
vi.mock("@/lib/verified-users-admin", () => ({ getVerifiedUserIds: vi.fn() }));
vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    doc: () => "settings",
    collection: () => ({ orderBy: () => ({ limit: () => "requests" }) }),
    runTransaction: (run: (tx: unknown) => unknown) => run({ get, update }),
  }),
}));

function move(ids = ["a", "b"]) {
  return PATCH(new Request("https://example.com/api/admin/song-requests", {
    method: "PATCH", body: JSON.stringify({ ids, from: 0, to: 1 }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  get.mockImplementation((ref) => ref === "settings" ? { get: () => true } : {
    docs: ["a", "b", "c"].map((id) => ({
      id, ref: id,
      get: (key: string) => key === "status" ? (id === "c" ? "pending" : "approved") : undefined,
    })),
  });
});

it("기능이 꺼져 있으면 저장을 차단한다", async () => {
  get.mockResolvedValueOnce({ get: () => false });
  expect((await move()).status).toBe(403);
  expect(update).not.toHaveBeenCalled();
});

it("이미 변경된 목록이나 미승인 곡이 포함된 요청은 무시한다", async () => {
  expect((await move(["b", "a"])).status).toBe(409);
  expect((await move(["a", "c"])).status).toBe(409);
  expect(update).not.toHaveBeenCalled();
});

it("노래 신청 관리 권한을 확인하고 승인된 곡의 순서만 저장한다", async () => {
  expect((await move()).status).toBe(200);
  expect(verify).toHaveBeenCalledWith(expect.any(Request), "music");
  expect(update.mock.calls).toEqual([["b", { queuePosition: 0 }], ["a", { queuePosition: 1 }]]);
});
