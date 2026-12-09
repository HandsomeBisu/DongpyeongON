import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { apiError, verifyOnboardedApiRequest } from "@/lib/api-auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getSongRequestWindow, SONG_REQUEST_LIMIT } from "@/lib/request-window";
import { getSpotifyTrack, SpotifyApiError } from "@/lib/spotify";

const requestSchema = z.object({
  trackId: z.string().regex(/^[A-Za-z0-9]{22}$/),
});

function serialize(data: FirebaseFirestore.DocumentData, id: string) {
  const date = (value: unknown) =>
    value instanceof Timestamp ? value.toDate().toISOString() : null;
  return {
    ...data,
    id,
    createdAt: date(data.createdAt),
    updatedAt: date(data.updatedAt),
    limitResetsAt: date(data.limitResetsAt),
  };
}

function userRequestReferences(
  collection: FirebaseFirestore.CollectionReference,
  window: ReturnType<typeof getSongRequestWindow>,
  uid: string,
) {
  const slots = Array.from({ length: SONG_REQUEST_LIMIT }, (_, index) =>
    collection.doc(`${window.key}_${uid}_${index + 1}`),
  );
  const legacy = window.legacyKeys.map((key) => collection.doc(`${key}_${uid}`));
  return [...slots, ...legacy];
}

function requestsInWindow(
  documents: FirebaseFirestore.DocumentSnapshot[],
  window: ReturnType<typeof getSongRequestWindow>,
) {
  return documents.filter((document) => {
    const createdAt = document.get("createdAt");
    return createdAt instanceof Timestamp &&
      createdAt.toMillis() >= window.start.getTime() &&
      createdAt.toMillis() < window.end.getTime();
  });
}

async function requestedTrackIdsForWindow(
  collection: FirebaseFirestore.CollectionReference,
  window: ReturnType<typeof getSongRequestWindow>,
) {
  const snapshot = await collection
    .where("createdAt", ">=", Timestamp.fromDate(window.start))
    .where("createdAt", "<", Timestamp.fromDate(window.end))
    .select("spotifyTrackId")
    .get();
  return [
    ...new Set(
      snapshot.docs
        .map((document) => document.data().spotifyTrackId)
        .filter((trackId): trackId is string => typeof trackId === "string"),
    ),
  ];
}

export async function GET(request: Request) {
  try {
    const { user } = await verifyOnboardedApiRequest(request);
    const window = getSongRequestWindow();
    const database = getAdminDb();
    const collection = database.collection("songRequests");
    const [documents, requestedTrackIds] = await Promise.all([
      database.getAll(...userRequestReferences(collection, window, user.uid)),
      requestedTrackIdsForWindow(collection, window),
    ]);
    const requests = requestsInWindow(documents, window);
    return Response.json({
      requests: requests.map((document) => serialize(document.data() ?? {}, document.id)),
      requestedTrackIds,
      limitResetsAt: window.end.toISOString(),
      resetsInMs: window.end.getTime() - Date.now(),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, profile } = await verifyOnboardedApiRequest(request);
    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success)
      return Response.json(
        { error: "올바른 곡을 선택해 주세요." },
        { status: 400 },
      );
    const track = await getSpotifyTrack(parsed.data.trackId);
    if (track.explicit)
      return Response.json(
        { error: "19세 이용가로 분류된 노래는 신청할 수 없어요." },
        { status: 422 },
      );

    const now = new Date();
    const window = getSongRequestWindow(now);
    const database = getAdminDb();
    const collection = database.collection("songRequests");
    const references = userRequestReferences(collection, window, user.uid);
    const requestedTrackIds = await requestedTrackIdsForWindow(collection, window);
    const requestedByName =
      typeof profile.name === "string"
        ? profile.name
        : user.name || "동평 학생";
    const requesterLabel = [
      profile.grade && `${profile.grade}학년`,
      profile.classNumber && `${profile.classNumber}반`,
      profile.studentNumber && `${profile.studentNumber}번`,
    ]
      .filter(Boolean)
      .join(" ");
    const { id: spotifyTrackId, ...trackData } = track;
    const songRequest = {
      ...trackData,
      spotifyTrackId,
      requestedBy: user.uid,
      requestedByName,
      requesterLabel,
      status: "pending",
      windowKey: window.key,
      limitResetsAt: Timestamp.fromDate(window.end),
      createdAt: Timestamp.fromDate(now),
      updatedAt: Timestamp.fromDate(now),
    };

    const trackLock = database
      .collection("songRequestTrackLocks")
      .doc(`${window.key}_${track.id}`);
    const transactionResult = await database.runTransaction(
      async (transaction) => {
        // Read every slot before choosing one so concurrent requests share the same limit.
        const documents = await transaction.getAll(...references);
        const requests = requestsInWindow(documents, window)
          .map((document) => serialize(document.data() ?? {}, document.id));
        if (requests.length >= SONG_REQUEST_LIMIT)
          return { error: `이번 신청 한도인 ${SONG_REQUEST_LIMIT}곡을 모두 사용했어요.`, requests };

        const currentTrackLock = await transaction.get(trackLock);
        if (currentTrackLock.exists || requestedTrackIds.includes(track.id))
          return {
            error: "이번 구간에 이미 신청된 노래예요. 다른 노래를 선택해 주세요.",
            requests,
            trackTaken: true,
          };

        const slot = documents.slice(0, SONG_REQUEST_LIMIT).find((document) => !document.exists);
        if (!slot) throw new Error("SONG_REQUEST_SLOT_UNAVAILABLE");
        const reference = slot.ref;
        transaction.create(reference, songRequest);
        transaction.create(trackLock, {
          requestId: reference.id,
          spotifyTrackId,
          windowKey: window.key,
          createdAt: FieldValue.serverTimestamp(),
        });
        return { requests: [...requests, serialize(songRequest, reference.id)], trackTaken: true };
      },
    );

    return Response.json(
      {
        error: transactionResult.error,
        requests: transactionResult.requests,
        requestedTrackIds: transactionResult.trackTaken
          ? [...new Set([...requestedTrackIds, track.id])]
          : requestedTrackIds,
        limitResetsAt: window.end.toISOString(),
      },
      { status: transactionResult.error ? 409 : 201 },
    );
  } catch (error) {
    if (error instanceof SpotifyApiError)
      return Response.json(
        {
          error:
            error.status === 429
              ? "Spotify 요청이 많아요. 잠시 후 다시 시도해 주세요."
              : "곡 정보를 확인하지 못했어요.",
          retryAfter: error.retryAfter,
        },
        { status: error.status === 429 ? 429 : 502 },
      );
    if (error instanceof Error && error.message === "SPOTIFY_NOT_CONFIGURED")
      return Response.json(
        { error: "Spotify 환경 변수가 설정되지 않았습니다." },
        { status: 503 },
      );
    return apiError(error);
  }
}
