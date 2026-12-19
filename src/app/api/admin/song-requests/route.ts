import { Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { compareQueue, moveSong } from "@/lib/song-queue";
import { verifyAdminCategoryRequest } from "@/lib/admin-session";
import { apiError } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getVerifiedUserIds } from "@/lib/verified-users-admin";

function date(value: unknown) {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

function recentRequests() {
  return getAdminDb().collection("songRequests").orderBy("createdAt", "desc").limit(100);
}

export async function GET(request: Request) {
  try {
    await verifyAdminCategoryRequest(request, "music");
    const [snapshot, music] = await Promise.all([
      recentRequests().get(),
      getAdminDb().doc("adminSettings/music").get(),
    ]);
    const verifiedUsers = await getVerifiedUserIds(
      snapshot.docs.map((document) => String(document.data().requestedBy ?? "")),
    );
    return Response.json({
      reorderEnabled: music.get("reorderEnabled") === true,
      requests: snapshot.docs.map((document) => {
        const data = document.data();
        return {
          ...data, id: document.id,
          requestedByVerified: verifiedUsers.has(String(data.requestedBy ?? "")),
          createdAt: date(data.createdAt), updatedAt: date(data.updatedAt),
          approvedAt: date(data.approvedAt), rejectedAt: date(data.rejectedAt),
          playedAt: date(data.playedAt), limitResetsAt: date(data.limitResetsAt),
        };
      }),
    });
  } catch (error) {
    return apiError(error);
  }
}

const moveSchema = z.object({
  ids: z.array(z.string()).min(2).max(100),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
}).refine(({ ids, from, to }) => from < ids.length && to < ids.length && from !== to);

export async function PATCH(request: Request) {
  try {
    await verifyAdminCategoryRequest(request, "music");
    const parsed = moveSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "이동할 위치를 확인해 주세요." }, { status: 400 });
    const { ids, from, to } = parsed.data;
    const db = getAdminDb();
    return await db.runTransaction(async (transaction) => {
      const settings = await transaction.get(db.doc("adminSettings/music"));
      if (settings.get("reorderEnabled") !== true)
        return Response.json({ error: "사용자 관리에서 순서 변경이 꺼져 있어요." }, { status: 403 });

      const snapshot = await transaction.get(recentRequests());
      const queue = snapshot.docs
        .filter((doc) => doc.get("status") === "approved")
        .map((doc) => ({
          doc, createdAt: date(doc.get("createdAt")), queuePosition: doc.get("queuePosition"),
        }))
        .sort(compareQueue);
      if (queue.length !== ids.length || queue.some(({ doc }, i) => doc.id !== ids[i]))
        return Response.json({ error: "재생 목록이 바뀌었어요. 새로고침 후 다시 시도해 주세요." }, { status: 409 });

      moveSong(queue, from, to).forEach(({ doc, queuePosition }, index) => {
        if (queuePosition !== index) transaction.update(doc.ref, { queuePosition: index });
      });
      return Response.json({ ok: true });
    });
  } catch (error) {
    return apiError(error);
  }
}
