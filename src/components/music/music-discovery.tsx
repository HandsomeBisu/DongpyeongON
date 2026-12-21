"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CircleCheck,
  ExternalLink,
  LoaderCircle,
  Music2,
  Plus,
  Search,
  Snowflake,
  UserRound,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ListSkeleton } from "@/components/ui/skeleton";
import { SnowToggle } from "@/components/winter-theme";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { SONG_REQUEST_LIMIT } from "@/lib/request-window";
import type { SongRequestRecord, SpotifyTrack } from "@/types/spotify";

const REQUEST_GUIDELINES = [
  `신청 구간마다 최대 ${SONG_REQUEST_LIMIT}곡을 신청할 수 있어요.`,
  "신청 한도는 한국 시간으로 매일 오전 5시와 오후 3시에 초기화돼요.",
  "이번 구간에 이미 신청된 노래는 다시 신청할 수 없어요.",
  "모든 노래는 검토 후에 재생돼요.",
  "19세 이용가로 분류된 노래는 신청할 수 없어요.",
  "학교에서 재생하기 어려운 노래는 신청해도 반려될 수 있어요.",
];
const SEARCH_PAGE_SIZE = 10;

type SongRequestState = {
  requests: SongRequestRecord[];
  requestedTrackIds: string[];
  limitResetsAt: string;
};

export function MusicDiscovery() {
  const { user, profile } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SpotifyTrack[]>([]);
  const [hasMoreResults, setHasMoreResults] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [totalResults, setTotalResults] = useState(0);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [requesting, setRequesting] = useState("");
  const [confirmationTrack, setConfirmationTrack] =
    useState<SpotifyTrack | null>(null);
  const [requestState, setRequestState] = useState<(SongRequestState & { uid: string }) | null>(null);
  const [message, setMessage] = useState("");
  const [completedQuery, setCompletedQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const latestQuery = useRef("");
  const resultsSectionRef = useRef<HTMLElement | null>(null);
  const currentRequestState = requestState?.uid === user?.uid ? requestState : null;
  const requests = currentRequestState?.requests ?? [];
  const remainingRequests = SONG_REQUEST_LIMIT - requests.length;
  const limitReached = remainingRequests <= 0;
  const requestedTrackIds = new Set(currentRequestState?.requestedTrackIds);

  useEffect(() => {
    if (!user || requesting) return;
    const { uid } = user;
    const controller = new AbortController();
    let timer: number | undefined;

    const refreshRequests = async () => {
      try {
        const response = await authenticatedFetch(user, "/api/song-requests", {
          signal: controller.signal,
        });
        if (response.status >= 500) throw new Error("SONG_REQUEST_REFRESH_FAILED");
        if (!response.ok) return;
        const data = (await response.json()) as SongRequestState & { resetsInMs: number };
        if (controller.signal.aborted) return;
        setRequestState({ ...data, uid });
        timer = window.setTimeout(refreshRequests, Math.max(250, data.resetsInMs));
      } catch {
        if (!controller.signal.aborted)
          timer = window.setTimeout(refreshRequests, 10_000);
      }
    };

    void refreshRequests();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [user, requesting]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!user || trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setMessage("");
      try {
        const response = await authenticatedFetch(
          user,
          `/api/spotify/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as {
          tracks?: SpotifyTrack[];
          hasMore?: boolean;
          nextOffset?: number;
          total?: number;
          error?: string;
          retryAfter?: number;
        };
        if (latestQuery.current !== trimmed) return;
        if (!response.ok) {
          setResults([]);
          setHasMoreResults(false);
          setNextOffset(0);
          setTotalResults(0);
          setMessage(
            `${data.error ?? "노래를 검색하지 못했어요."}${data.retryAfter ? ` ${data.retryAfter}초 후 다시 시도해 주세요.` : ""}`,
          );
          return;
        }
        setResults(data.tracks ?? []);
        setHasMoreResults(data.hasMore === true);
        setNextOffset(data.nextOffset ?? data.tracks?.length ?? 0);
        setTotalResults(data.total ?? data.tracks?.length ?? 0);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError"))
          setMessage("검색 중 연결 문제가 발생했어요.");
      } finally {
        if (!controller.signal.aborted && latestQuery.current === trimmed) {
          setSearching(false);
          setCompletedQuery(trimmed);
        }
      }
    }, 420);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, user]);

  useEffect(() => {
    if (!submittedQuery || completedQuery !== submittedQuery || searching)
      return;
    const frame = window.requestAnimationFrame(() => {
      resultsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [completedQuery, searching, submittedQuery]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!user || trimmed.length < 2) return;
    const input = event.currentTarget.elements.namedItem("music-search");
    if (input instanceof HTMLInputElement) input.blur();
    if (completedQuery === trimmed && !searching) {
      window.requestAnimationFrame(() => {
        resultsSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
      return;
    }
    setSubmittedQuery(trimmed);
  }

  async function loadMoreResults() {
    const trimmed = query.trim();
    if (!user || trimmed.length < 2 || !hasMoreResults || loadingMore) return;
    setLoadingMore(true);
    setMessage("");
    try {
      const response = await authenticatedFetch(
        user,
        `/api/spotify/search?q=${encodeURIComponent(trimmed)}&offset=${nextOffset}`,
      );
      const data = (await response.json()) as {
        tracks?: SpotifyTrack[];
        hasMore?: boolean;
        nextOffset?: number;
        total?: number;
        error?: string;
        retryAfter?: number;
      };
      if (latestQuery.current !== trimmed) return;
      if (!response.ok) {
        setMessage(
          `${data.error ?? "검색 결과를 더 불러오지 못했어요."}${data.retryAfter ? ` ${data.retryAfter}초 후 다시 시도해 주세요.` : ""}`,
        );
        return;
      }
      setResults((current) => {
        const knownIds = new Set(current.map((track) => track.id));
        return [
          ...current,
          ...(data.tracks ?? []).filter((track) => !knownIds.has(track.id)),
        ];
      });
      setHasMoreResults(data.hasMore === true);
      setNextOffset(data.nextOffset ?? nextOffset + SEARCH_PAGE_SIZE);
      setTotalResults(data.total ?? totalResults);
    } catch {
      if (latestQuery.current === trimmed)
        setMessage("검색 결과를 더 불러오는 중 연결 문제가 발생했어요.");
    } finally {
      if (latestQuery.current === trimmed) setLoadingMore(false);
    }
  }

  useEffect(() => {
    if (!confirmationTrack) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !requesting) setConfirmationTrack(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [confirmationTrack, requesting]);

  async function requestTrack(track: SpotifyTrack) {
    if (
      !user ||
      limitReached ||
      requesting ||
      track.explicit ||
      requestedTrackIds.has(track.id)
    )
      return;
    setRequesting(track.id);
    setMessage("");
    try {
      const response = await authenticatedFetch(user, "/api/song-requests", {
        method: "POST",
        body: JSON.stringify({ trackId: track.id }),
      });
      const data = (await response.json()) as Partial<SongRequestState> & { error?: string };
      if (data.requests && data.requestedTrackIds && data.limitResetsAt) {
        setRequestState({
          uid: user.uid,
          requests: data.requests,
          requestedTrackIds: data.requestedTrackIds,
          limitResetsAt: data.limitResetsAt,
        });
        setConfirmationTrack(null);
      }
      if (!response.ok) {
        setMessage(data.error ?? "노래를 신청하지 못했어요.");
        return;
      }
      setConfirmationTrack(null);
      setMessage("신청곡을 방송부에 전달했어요.");
    } catch {
      setMessage("노래를 신청하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setRequesting("");
    }
  }

  return (
    <div className="music-discovery min-h-screen text-white">
      <main className="min-h-screen">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 bg-[#0d2329]/90 px-3 backdrop-blur-2xl sm:gap-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-2.5 text-xs font-bold text-white hover:scale-[1.02] hover:border-white/30 hover:bg-white/12 sm:px-4"
          >
            <span className="hidden sm:inline">DongpyeongON으로 돌아가기</span>
            <span className="sm:hidden">돌아가기</span>
            <ArrowUpRight size={15} />
          </Link>
          <form
            onSubmit={submitSearch}
            className={`flex h-11 min-w-0 max-w-xl flex-1 items-center gap-3 rounded-full bg-white px-4 text-black shadow-lg ${!user ? "opacity-60" : ""}`}
          >
            <Search size={20} />
            <input
              name="music-search"
              type="search"
              enterKeyHint="search"
              aria-label="노래 또는 아티스트 검색"
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                latestQuery.current = value.trim();
                setResults([]);
                setHasMoreResults(false);
                setNextOffset(0);
                setTotalResults(0);
                setLoadingMore(false);
                if (value.trim().length < 2) {
                  setSearching(false);
                  setMessage("");
                }
              }}
              disabled={!user}
              placeholder={
                user ? "노래 또는 아티스트 검색" : "로그인 후 검색"
              }
              className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-[#6a6a6a]"
            />
          </form>
          <div className="ml-auto">
            <SnowToggle />
          </div>
          <Link
            href={user ? "/mypage" : "/login"}
            className="hidden rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:scale-105 md:block"
          >
            {user ? profile?.name || "마이페이지" : "학교 계정으로 로그인"}
          </Link>
          <Link
            href={user ? "/mypage" : "/login"}
            aria-label={user ? "마이페이지" : "로그인"}
            className="hidden size-9 place-items-center rounded-full bg-[#2a2a2a] hover:bg-[#383838] sm:grid"
          >
            <UserRound size={18} />
          </Link>
        </header>
        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <section className="page-enter hero-card winter-banner mt-6 rounded-3xl border border-white/10 px-6 py-9 sm:px-9 lg:px-12">
            <div aria-hidden="true" className="winter-village" />
            <div aria-hidden="true" className="snowfall" />
            <div className="winter-text">
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-[#ffdf97] sm:text-xs">
                <Snowflake size={17} />
                Christmas Radio
              </span>
              <h1 className="mt-4 break-keep text-[clamp(1.45rem,6.8vw,2.5rem)] leading-tight font-extrabold tracking-[-.04em] md:text-[clamp(1.6rem,3.5vw,2.75rem)]">
                점심시간에 듣고 싶은
                <br />
                노래를 신청해 보세요
              </h1>
              <p className="mt-4 break-keep text-sm leading-6 text-white/85 sm:text-base">
                Spotify에서 찾은 노래를 방송부에 보내보세요.
              </p>
            </div>
          </section>
          <section
            aria-labelledby="request-guidelines-title"
            className="page-enter mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm sm:p-6"
          >
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1ed760]/15 text-[#1ed760]">
                <CircleCheck size={21} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.12em] text-[#1ed760]">
                  Before you request
                </p>
                <h2
                  id="request-guidelines-title"
                  className="mt-0.5 text-lg font-bold"
                >
                  신청 전 확인해 주세요
                </h2>
              </div>
            </div>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {REQUEST_GUIDELINES.map((guideline) => (
                <li
                  key={guideline}
                  className="flex items-start gap-2.5 text-sm leading-6 text-white/70"
                >
                  <Check
                    size={16}
                    className="mt-1 shrink-0 text-[#1ed760]"
                    strokeWidth={2.5}
                  />
                  <span>{guideline}</span>
                </li>
              ))}
            </ul>
          </section>
          {currentRequestState && (
            <section className="ios-pop mt-6 rounded-2xl border border-[#1ed760]/30 bg-[#1ed760]/10 p-4">
              <h2 className="text-sm font-bold text-[#1ed760]">
                남은 신청 {remainingRequests}곡 / {SONG_REQUEST_LIMIT}곡
              </h2>
              <p className="mt-1 text-xs text-white/55">
                {formatReset(currentRequestState.limitResetsAt)} 신청 한도가 초기화돼요.
              </p>
              {requests.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {requests.map((request) => (
                    <li key={request.id} className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-bold">
                        {request.name} · {request.artists}
                      </span>
                      <StatusBadge status={request.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {message && (
            <p
              role="status"
              className={`mt-5 rounded-xl px-4 py-3 text-sm ${message.includes("전달했어요") ? "bg-[#1ed760]/12 text-[#70e897]" : "bg-red-500/10 text-red-300"}`}
            >
              {message}
            </p>
          )}
          <section ref={resultsSectionRef} className="mt-8 scroll-mt-24">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {query.trim().length >= 2
                    ? "검색 결과"
                    : "Spotify에서 노래 찾기"}
                </h2>
                <p className="mt-1 text-sm text-[#a7a7a7]">
                  곡명이나 아티스트 이름을 두 글자 이상 입력해 주세요.
                </p>
              </div>
              {results.length > 0 && (
                <span className="text-xs text-[#8f8f8f]">
                  {results.length} / {Math.max(totalResults, results.length)}곡
                </span>
              )}
            </div>
            <div className="mt-4">
              {!user ? (
                <EmptyState
                  icon={<UserRound size={28} />}
                  title="로그인이 필요해요"
                  description="학교 계정으로 로그인하면 노래를 검색하고 신청할 수 있어요."
                  action={
                    <Link
                      href="/login"
                      className="mt-4 inline-flex rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:scale-105"
                    >
                      학교 계정으로 로그인
                    </Link>
                  }
                />
              ) : query.trim().length < 2 ? (
                <EmptyState
                  icon={<Search size={28} />}
                  title="어떤 노래를 듣고 싶나요?"
                  description="위 검색창에서 곡명 또는 아티스트를 검색해 보세요."
                />
              ) : searching ? (
                <div className="overflow-hidden rounded-2xl bg-white/[.035]">
                  <ListSkeleton rows={5} dark />
                </div>
              ) : results.length ? (
                <div className="space-y-1">
                  {results.map((track, index) => {
                    const requestedThis = requests.some((request) => request.spotifyTrackId === track.id);
                    const alreadyRequested = requestedThis || requestedTrackIds.has(track.id);
                    const unavailable = track.explicit || alreadyRequested;
                    return (
                      <article
                        key={track.id}
                        className="group grid grid-cols-[2rem_3.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/8 sm:grid-cols-[2rem_3.5rem_minmax(0,1fr)_auto_auto]"
                      >
                        <span className="text-center text-sm text-[#a7a7a7]">
                          {index + 1}
                        </span>
                        <a
                          href={track.spotifyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="relative size-13 overflow-hidden rounded-md bg-[#282828] sm:size-14"
                          aria-label={`${track.name} Spotify에서 열기`}
                        >
                          {track.albumImageUrl ? (
                            <Image
                              src={track.albumImageUrl}
                              alt={`${track.albumName} 앨범 표지`}
                              fill
                              sizes="56px"
                              className="object-cover"
                            />
                          ) : (
                            <span className="grid size-full place-items-center text-[#777]">
                              <Music2 size={22} />
                            </span>
                          )}
                        </a>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <strong className="truncate text-sm">
                              {track.name}
                            </strong>
                            {track.explicit && (
                              <span className="rounded-sm bg-[#b3b3b3] px-1 text-[9px] font-black text-[#181818]">
                                19
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-[#a7a7a7]">
                            {track.artists} · {track.albumName}
                          </span>
                          {track.explicit ? (
                            <span className="mt-1 block text-[10px] font-bold text-red-300">
                              19세 이용가 · 신청 불가
                            </span>
                          ) : alreadyRequested ? (
                            <span className="mt-1 block text-[10px] font-bold text-[#a7a7a7]">
                              이번 구간에 이미 신청된 곡
                            </span>
                          ) : (
                            <a
                              href={track.spotifyUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#1ed760] hover:underline"
                            >
                              Spotify <ExternalLink size={10} />
                            </a>
                          )}
                        </span>
                        <span className="hidden text-xs text-[#8f8f8f] sm:block">
                          {formatDuration(track.durationMs)}
                        </span>
                        <button
                          onClick={() => setConfirmationTrack(track)}
                          disabled={
                            limitReached ||
                            requesting !== "" ||
                            unavailable
                          }
                          aria-label={
                            track.explicit
                              ? `${track.name}은 19세 이용가라 신청할 수 없음`
                              : alreadyRequested
                                ? `${track.name}은 이번 구간에 이미 신청됨`
                                : `${track.name} 신청`
                          }
                          title={
                            track.explicit
                              ? "19세 이용가 곡은 신청할 수 없어요."
                              : alreadyRequested
                                ? "이번 구간에 이미 신청된 곡이에요."
                                : limitReached
                                  ? "이번 신청 한도를 모두 사용했어요."
                                  : "노래 신청"
                          }
                          className={`grid size-10 place-items-center rounded-full border disabled:cursor-not-allowed ${requestedThis ? "border-[#1ed760] bg-[#1ed760] text-black" : track.explicit ? "border-red-400/20 bg-red-500/10 text-red-300" : alreadyRequested || limitReached ? "border-white/10 text-white/25" : "border-[#727272] text-[#d7d7d7] hover:scale-105 hover:border-white hover:text-white"}`}
                        >
                          {requesting === track.id ? (
                            <LoaderCircle size={17} className="animate-spin" />
                          ) : requestedThis ? (
                            <Check size={18} strokeWidth={2.8} />
                          ) : track.explicit ? (
                            <X size={17} />
                          ) : alreadyRequested ? (
                            <CircleCheck size={17} />
                          ) : (
                            <Plus size={17} />
                          )}
                        </button>
                      </article>
                    );
                  })}
                  {loadingMore && (
                    <div className="mt-3 overflow-hidden rounded-2xl bg-white/[.035]">
                      <ListSkeleton rows={3} dark />
                    </div>
                  )}
                  {hasMoreResults && !loadingMore && (
                    <div className="pt-5 text-center">
                      <button
                        type="button"
                        onClick={() => void loadMoreResults()}
                        className="rounded-full border border-white/20 bg-white/8 px-6 py-2.5 text-sm font-bold text-white transition hover:scale-[1.02] hover:border-white/35 hover:bg-white/12"
                      >
                        검색 결과{" "}
                        {Math.min(
                          SEARCH_PAGE_SIZE,
                          Math.max(totalResults - results.length, 1),
                        )}
                        개 더 보기
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <EmptyState
                  icon={<Music2 size={28} />}
                  title="검색 결과가 없어요"
                  description="다른 곡명이나 아티스트 이름으로 검색해 보세요."
                />
              )}
            </div>
          </section>
          <div className="mt-8 flex items-center justify-center gap-2 text-[10px] text-white/35">
            <span className="size-2.5 rounded-full bg-[#1ed760]" />
            <span>Music data provided by Spotify</span>
          </div>
        </div>
      </main>
      {confirmationTrack && (
        <RequestConfirmation
          track={confirmationTrack}
          busy={requesting === confirmationTrack.id}
          onCancel={() => setConfirmationTrack(null)}
          onConfirm={() => requestTrack(confirmationTrack)}
        />
      )}
    </div>
  );
}

function RequestConfirmation({
  track,
  busy,
  onCancel,
  onConfirm,
}: {
  track: SpotifyTrack;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-confirmation-title"
        className="ios-pop w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[#202020] p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.12em] text-[#1ed760]">
              Confirm request
            </p>
            <h2
              id="request-confirmation-title"
              className="mt-1 text-xl font-bold"
            >
              이 노래를 신청할까요?
            </h2>
          </div>
          <button
            type="button"
            aria-label="닫기"
            disabled={busy}
            onClick={onCancel}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-white/8 text-white/60 hover:bg-white/12 hover:text-white disabled:opacity-40"
          >
            <X size={17} />
          </button>
        </div>
        <div className="mt-5 flex items-center gap-4 rounded-2xl bg-white/6 p-4">
          <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-[#282828] shadow-lg">
            {track.albumImageUrl ? (
              <Image
                src={track.albumImageUrl}
                alt={`${track.albumName} 앨범 표지`}
                fill
                sizes="80px"
                className="object-cover"
              />
            ) : (
              <span className="grid size-full place-items-center text-[#777]">
                <Music2 size={26} />
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-bold">{track.name}</h3>
            <p className="mt-1 truncate text-sm text-white/60">
              {track.artists}
            </p>
            <p className="mt-1 truncate text-xs text-white/35">
              {track.albumName} · {formatDuration(track.durationMs)}
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-12 rounded-full bg-white/8 text-sm font-bold text-white hover:bg-white/12 disabled:opacity-40"
          >
            취소
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-[#1ed760] text-sm font-bold text-black hover:scale-[1.01] hover:bg-[#2be374] disabled:opacity-50"
          >
            {busy ? (
              <LoaderCircle size={18} className="animate-spin" />
            ) : (
              <>
                <Check size={17} strokeWidth={2.8} />
                신청하기
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-52 place-items-center rounded-2xl bg-white/4 p-8 text-center">
      <div>
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-white/6 text-[#777]">
          {icon}
        </span>
        <p className="mt-4 text-sm font-bold text-[#d7d7d7]">{title}</p>
        <p className="mt-1 text-xs leading-5 text-[#777]">{description}</p>
        {action}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: SongRequestRecord["status"] }) {
  const labels = {
    pending: "승인 대기",
    approved: "방송 예정",
    rejected: "신청 반려",
    played: "재생 완료",
  };
  return (
    <span className="inline-flex w-fit rounded-full bg-white/8 px-3 py-1.5 text-xs font-bold text-white/70">
      {labels[status]}
    </span>
  );
}

function formatDuration(durationMs: number) {
  const seconds = Math.floor(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatReset(value: string) {
  return (
    new Intl.DateTimeFormat("ko-KR", {
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Seoul",
    }).format(new Date(value)) + "에"
  );
}
