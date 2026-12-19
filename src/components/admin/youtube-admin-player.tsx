"use client";

import Image from "next/image";
import Script from "next/script";
import { Expand, ListMusic, Minimize2, Music2, Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { SONG_REQUEST_LIMIT } from "@/lib/request-window";
import {
  canSkipAfterHalf,
  getIntermissionKind,
  INTERMISSION_DURATION_MS,
  isNearVideoEnd,
  watchedTimeBetween,
  type PlaybackSample,
} from "@/lib/youtube-playback";
import type { SongRequestRecord } from "@/types/spotify";
import type { YouTubePlayer } from "@/types/youtube-iframe";

type Intermission = {
  next: SongRequestRecord;
  kind: ReturnType<typeof getIntermissionKind>;
};

export function YouTubeAdminPlayer({ queue, onTrackCompleted, onActiveChange }: {
  queue: SongRequestRecord[];
  onTrackCompleted: (requestId: string) => Promise<boolean>;
  onActiveChange: (id: string | undefined) => void;
}) {
  const shellRef = useRef<HTMLElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const controlsTimerRef = useRef<number | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const queueRef = useRef(queue);
  const completedRef = useRef(onTrackCompleted);
  const currentRef = useRef<SongRequestRecord | null>(null);
  const endingRef = useRef(false);
  const completedTracksRef = useRef(0);
  const intermissionTimerRef = useRef<number | null>(null);
  const skipNoticeTimerRef = useRef<number | null>(null);
  const watchedSecondsRef = useRef(0);
  const lastPlaybackSampleRef = useRef<PlaybackSample | null>(null);
  const playbackRunningRef = useRef(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [current, setCurrent] = useState<SongRequestRecord | null>(null);
  const [intermission, setIntermission] = useState<Intermission | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [controlsHeight, setControlsHeight] = useState(160);
  const [message, setMessage] = useState("");
  const [skipNotice, setSkipNotice] = useState(false);
  const [skipRemainingSeconds, setSkipRemainingSeconds] = useState<number | null>(null);

  useEffect(() => { queueRef.current = queue; }, [queue]);
  const activeId = current?.id ?? intermission?.next.id;
  useEffect(() => { onActiveChange(activeId); }, [activeId, onActiveChange]);
  useEffect(() => { completedRef.current = onTrackCompleted; }, [onTrackCompleted]);
  useEffect(() => () => {
    if (intermissionTimerRef.current !== null) window.clearTimeout(intermissionTimerRef.current);
    if (skipNoticeTimerRef.current !== null) window.clearTimeout(skipNoticeTimerRef.current);
  }, []);

  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(document.fullscreenElement === shellRef.current);
      setControlsVisible(true);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const revealControls = useCallback(() => {
    if (!isFullscreen) return;
    setControlsVisible(true);
    if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
    controlsTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3_000);
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const observer = new ResizeObserver(() => setControlsHeight(controls.getBoundingClientRect().height));
    observer.observe(controls);
    setControlsHeight(controls.getBoundingClientRect().height);
    return () => observer.disconnect();
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) {
      if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
      return;
    }
    const onKeyDown = () => revealControls();
    document.addEventListener("keydown", onKeyDown);
    controlsTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3_000);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (controlsTimerRef.current !== null) window.clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    };
  }, [isFullscreen, revealControls]);

  const playRequest = useCallback((request: SongRequestRecord) => {
    if (!request.youtubeVideoId || !playerRef.current) return;
    if (intermissionTimerRef.current !== null) window.clearTimeout(intermissionTimerRef.current);
    intermissionTimerRef.current = null;
    watchedSecondsRef.current = 0;
    lastPlaybackSampleRef.current = null;
    playbackRunningRef.current = false;
    setSkipNotice(false);
    currentRef.current = request;
    setCurrent(request);
    setIntermission(null);
    setPosition(0);
    setDuration(0);
    setMessage("");
    playerRef.current.loadVideoById(request.youtubeVideoId);
  }, []);

  const announceNext = useCallback((next: SongRequestRecord) => {
    if (intermissionTimerRef.current !== null) window.clearTimeout(intermissionTimerRef.current);
    playerRef.current?.pauseVideo();
    playbackRunningRef.current = false;
    lastPlaybackSampleRef.current = null;
    currentRef.current = null;
    setCurrent(null);
    setPlaying(false);
    setSkipNotice(false);
    setPosition(0);
    setDuration(0);
    completedTracksRef.current += 1;
    setIntermission({ next, kind: getIntermissionKind(completedTracksRef.current) });
    intermissionTimerRef.current = window.setTimeout(() => {
      intermissionTimerRef.current = null;
      const queued = queueRef.current.find((item) => item.id === next.id && item.youtubeVideoId);
      if (queued) playRequest(queued);
      else { setIntermission(null); setMessage("다음 곡을 재생 목록에서 찾을 수 없어요."); }
    }, INTERMISSION_DURATION_MS);
  }, [playRequest]);

  const finishCurrent = useCallback(async () => {
    const finished = currentRef.current;
    if (!finished || endingRef.current) return;
    endingRef.current = true;
    const index = queueRef.current.findIndex((item) => item.id === finished.id);
    const next = queueRef.current.slice(index + 1).find((item) => item.youtubeVideoId);
    playerRef.current?.pauseVideo();
    playbackRunningRef.current = false;
    lastPlaybackSampleRef.current = null;
    try {
      const completed = await completedRef.current(finished.id);
      if (currentRef.current?.id !== finished.id) return;
      if (next) announceNext(next);
      else { currentRef.current = null; setCurrent(null); setMessage("재생 목록이 끝났어요."); }
      if (!completed) setMessage(next ? "재생 완료 기록을 저장하지 못했지만 다음 곡으로 넘어갔어요." : "재생 완료 기록을 저장하지 못했어요.");
    } catch {
      if (currentRef.current?.id === finished.id) {
        if (next) announceNext(next);
        else { currentRef.current = null; setCurrent(null); }
        setMessage(next ? "재생 완료 기록을 저장하지 못했지만 다음 곡으로 넘어갔어요." : "재생 완료 기록을 저장하지 못했어요.");
      }
    } finally {
      endingRef.current = false;
    }
  }, [announceNext]);

  function showSkipNotice() {
    const videoDuration = playerRef.current?.getDuration() || duration;
    setSkipRemainingSeconds(videoDuration > 0 ? Math.max(0, Math.ceil(videoDuration / 2 - watchedSecondsRef.current)) : null);
    setSkipNotice(true);
    if (skipNoticeTimerRef.current !== null) window.clearTimeout(skipNoticeTimerRef.current);
    skipNoticeTimerRef.current = window.setTimeout(() => setSkipNotice(false), 2_500);
  }

  function canControlPlayback() {
    const videoDuration = playerRef.current?.getDuration() || duration;
    if (canSkipAfterHalf(videoDuration, watchedSecondsRef.current)) return true;
    showSkipNotice();
    return false;
  }

  useEffect(() => {
    const onReady = () => setSdkReady(true);
    window.onYouTubeIframeAPIReady = onReady;
    if (window.YT?.Player) onReady();
    return () => { if (window.onYouTubeIframeAPIReady === onReady) delete window.onYouTubeIframeAPIReady; };
  }, []);

  useEffect(() => {
    if (!sdkReady || !window.YT?.Player || !hostRef.current) return;
    const mount = document.createElement("div");
    hostRef.current.appendChild(mount);
    const player = new window.YT.Player(mount, {
      width: "100%",
      height: "100%",
      playerVars: { controls: 0, disablekb: 1, playsinline: 1, origin: window.location.origin },
      events: {
        onReady: () => {
          hostRef.current?.querySelector("iframe")?.setAttribute("tabindex", "-1");
          setPlayerReady(true);
        },
        onStateChange: ({ data }) => {
          playbackRunningRef.current = data === 1;
          lastPlaybackSampleRef.current = null;
          setPlaying(data === 1);
          if (data === 0) void finishCurrent();
        },
        onError: () => setMessage("이 영상은 재생할 수 없어요. 다른 영상을 선택해 주세요."),
        onAutoplayBlocked: () => setMessage("브라우저가 자동 재생을 막았어요. 아래 재생 버튼을 눌러 주세요."),
      },
    });
    playerRef.current = player;
    return () => {
      playerRef.current = null;
      player.destroy();
      if (mount.parentNode) mount.remove();
      setPlayerReady(false);
    };
  }, [sdkReady, finishCurrent]);

  useEffect(() => {
    if (!playerReady || intermission) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const videoDuration = player.getDuration() || 0;
      const videoPosition = player.getCurrentTime() || 0;
      setPosition(videoPosition);
      setDuration(videoDuration);
      const sampleTime = performance.now();
      const previous = lastPlaybackSampleRef.current;
      watchedSecondsRef.current += watchedTimeBetween(previous, { time: sampleTime, position: videoPosition }, playbackRunningRef.current);
      lastPlaybackSampleRef.current = { time: sampleTime, position: videoPosition };
      if (skipNotice) setSkipRemainingSeconds(videoDuration > 0 ? Math.max(0, Math.ceil(videoDuration / 2 - watchedSecondsRef.current)) : null);
      if (currentRef.current && !endingRef.current && playbackRunningRef.current && isNearVideoEnd(videoDuration, videoPosition)) {
        const index = queueRef.current.findIndex((item) => item.id === currentRef.current?.id);
        if (queueRef.current.slice(index + 1).some((item) => item.youtubeVideoId)) void finishCurrent();
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [playerReady, intermission, finishCurrent, skipNotice]);

  function playQueue() {
    const first = queueRef.current.find((item) => item.youtubeVideoId);
    if (!first) return;
    completedTracksRef.current = 0;
    playRequest(first);
  }

  function changeTrack(direction: -1 | 1) {
    if (!canControlPlayback()) return;
    const playable = queueRef.current.filter((item) => item.youtubeVideoId);
    const index = playable.findIndex((item) => item.id === currentRef.current?.id);
    const next = playable[index + direction];
    if (next) {
      if (direction === 1) void finishCurrent();
      else playRequest(next);
    }
  }

  function togglePlayback() {
    if (playing) playerRef.current?.pauseVideo();
    else playerRef.current?.playVideo();
  }

  function seekPlayback(seconds: number) {
    if (seconds > (playerRef.current?.getCurrentTime() || 0) + 1 && !canControlPlayback()) return;
    playerRef.current?.seekTo(seconds, true);
    lastPlaybackSampleRef.current = null;
  }

  async function toggleFullscreen() {
    if (!shellRef.current) return;
    try {
      if (document.fullscreenElement === shellRef.current) await document.exitFullscreen();
      else await shellRef.current.requestFullscreen();
    } catch { setMessage("이 브라우저에서는 전체화면을 시작할 수 없어요."); }
  }

  const playableCount = queue.filter((item) => item.youtubeVideoId).length;
  const upNext = intermission?.next;

  return (
    <>
      <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onReady={() => { if (window.YT?.Player) setSdkReady(true); }} onError={() => setMessage("YouTube 플레이어를 불러오지 못했어요.")} />
      <section ref={shellRef} onPointerMove={revealControls} onPointerDown={revealControls} className={`flex flex-col overflow-hidden bg-[#141414] text-white shadow-xl ${isFullscreen ? "relative h-dvh w-screen" : "mb-5 gap-3 rounded-3xl p-3 sm:p-4"}`}>
        <div className={`flex items-center justify-between gap-3 ${isFullscreen ? "absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/85 via-black/50 to-transparent px-4 pb-10 pt-4 sm:px-6" : ""}`}>
          <div className="min-w-0"><h2 className="truncate text-lg font-bold sm:text-xl">{upNext ? "잠시 후 다음 곡" : current?.name ?? "재생 중인 곡이 없어요"}</h2><p className="truncate text-sm text-white/60">{upNext ? `${upNext.name} · ${upNext.artists}` : current?.artists ?? "승인된 목록을 재생해 보세요."}</p></div>
          <button type="button" onClick={() => void toggleFullscreen()} aria-label={isFullscreen ? "전체화면 닫기" : "전체화면으로 보기"} className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">{isFullscreen ? <Minimize2 size={18} /> : <Expand size={18} />}</button>
        </div>
        <div className={`flex min-h-0 flex-1 items-center justify-center ${isFullscreen ? "absolute inset-x-0 top-0 transition-[bottom] duration-500 ease-out motion-reduce:transition-none" : ""}`} style={isFullscreen ? { bottom: controlsVisible ? controlsHeight : 0 } : undefined}>
          <div className={`@container relative overflow-hidden bg-black ${isFullscreen ? "h-full w-full" : "aspect-video w-full max-w-[1600px] rounded-xl"}`} aria-label="YouTube 영상 플레이어">
            <div ref={hostRef} className="pointer-events-none absolute inset-0" />
            <div aria-hidden="true" className="absolute inset-0 z-10 bg-transparent" />
            {intermission && <PlaybackIntermission kind={intermission.kind} />}
          </div>
        </div>
        <div ref={controlsRef} inert={isFullscreen && !controlsVisible} className={isFullscreen ? `absolute inset-x-0 bottom-0 z-30 flex flex-col gap-3 bg-[#101820] px-4 py-3 transition-transform duration-500 ease-out motion-reduce:transition-none sm:px-6 sm:py-4 ${controlsVisible ? "translate-y-0" : "pointer-events-none translate-y-full"}` : "flex flex-col gap-3"}>
        <div className="flex flex-wrap items-center gap-3">
          {current?.albumImageUrl ? <Image src={current.albumImageUrl} alt={`${current.albumName} 앨범 표지`} width={48} height={48} className="size-12 rounded-lg object-cover" /> : <span className="grid size-12 place-items-center rounded-lg bg-white/10"><Music2 size={20} /></span>}
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{current?.name ?? "재생 대기"}</p><p className="truncate text-xs text-white/55">{current?.youtubeVideoTitle ?? `${playableCount}곡 준비됨`}</p></div>
          <div className="relative flex items-center gap-2">
            <p role="status" aria-hidden={!skipNotice} className={`pointer-events-none absolute bottom-[calc(100%+0.75rem)] right-0 z-40 w-64 rounded-xl border border-black/10 bg-white px-3 py-2 text-center text-xs font-semibold leading-5 text-[#171719] shadow-xl transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${skipNotice ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
              <span className="block">액세스 거부됨:</span>
              <span className="block">{skipRemainingSeconds === null ? "--분 --초" : formatCountdown(skipRemainingSeconds)} 뒤에 사용할 수 있습니다.</span>
            </p>
            <button type="button" aria-label="이전 곡" onClick={() => changeTrack(-1)} disabled={!current} className="grid size-9 place-items-center rounded-full text-white/70 hover:text-white disabled:opacity-30"><SkipBack size={19} fill="currentColor" /></button>
            <button type="button" aria-label={playing ? "일시정지" : "재생"} onClick={togglePlayback} disabled={!current} className="grid size-10 place-items-center rounded-full bg-white text-black disabled:opacity-30">{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button>
            <button type="button" aria-label="다음 곡" onClick={() => changeTrack(1)} disabled={!current} className="grid size-9 place-items-center rounded-full text-white/70 hover:text-white disabled:opacity-30"><SkipForward size={19} fill="currentColor" /></button>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/55"><span>{formatTime(position)}</span><input type="range" aria-label="재생 위치" min={0} max={Math.max(duration, 1)} value={Math.min(position, duration || 1)} onChange={(event) => seekPlayback(Number(event.target.value))} disabled={!current} className="h-1 flex-1 accent-[#64d2ff]" /><span>{formatTime(duration)}</span></div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex w-40 items-center gap-2 text-white/65"><Volume2 size={17} /><input type="range" aria-label="음량" min={0} max={100} value={volume} onChange={(event) => { const next = Number(event.target.value); setVolume(next); playerRef.current?.setVolume(next); }} disabled={!playerReady} className="h-1 flex-1 accent-[#64d2ff]" /></label>
            {!isFullscreen && <button type="button" disabled={!playerReady || !playableCount} onClick={playQueue} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#64d2ff] px-4 text-sm font-bold text-[#101820] disabled:opacity-40"><ListMusic size={16} />목록 재생</button>}
          </div>
          {!isFullscreen && <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-2 text-[#171719] shadow-lg"><span className="text-xs font-semibold tracking-tight">Powered by. DPS Team</span><Image src="https://assets.dpsteam.kr/brend/D-Black.png" alt="DPS Team" width={84} height={32} className="h-5 w-auto object-contain" /></div>}
        </div>
        {message && <p role="status" className="rounded-xl bg-white/10 px-3 py-2 text-xs text-white/75">{message}</p>}
        {!playableCount && <p className="text-xs text-amber-200">재생하려면 승인된 곡에 YouTube 영상을 선택해 주세요.</p>}
        </div>
        {isFullscreen && <div className="pointer-events-none absolute bottom-3 right-4 z-40 flex items-center gap-2 rounded-xl bg-white/90 px-3 py-2 text-[#171719] shadow-lg sm:bottom-4 sm:right-6"><span className="text-xs font-semibold tracking-tight">Powered by. DPS Team</span><Image src="https://assets.dpsteam.kr/brend/D-Black.png" alt="DPS Team" width={84} height={32} className="h-5 w-auto object-contain" /></div>}
      </section>
    </>
  );
}

function PlaybackIntermission({ kind }: { kind: Intermission["kind"] }) {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-40 h-1 bg-white/20 sm:h-1.5">
        <div
          className="h-full origin-left animate-[intermission-countdown_linear_both] bg-[#64d2ff] motion-reduce:[animation-timing-function:steps(5,end)]"
          style={{ animationDuration: `${INTERMISSION_DURATION_MS}ms` }}
        />
      </div>
      <div className="absolute inset-0 z-20 flex items-center justify-center gap-[5cqw] bg-[#101820] px-[6cqw] text-white">
        {kind === "ad" ? (
          <div className="text-center">
            <h3 className="break-keep text-[clamp(2rem,8cqw,7rem)] leading-none font-black">광고 영역</h3>
            <p className="mt-3 break-keep text-[clamp(0.875rem,2.75cqw,2rem)] text-white/75">현재 표시할 광고가 없어요.</p>
          </div>
        ) : (
          <>
            <div className="min-w-0">
              <p className="text-[clamp(0.75rem,2.2cqw,1.75rem)] font-bold text-[#64d2ff]">신청곡 신청 안내</p>
              <h3 className="mt-2 break-keep text-[clamp(1.5rem,6cqw,5.5rem)] leading-tight font-black">
                하루 최대 <span className="whitespace-nowrap text-[#64d2ff]">{SONG_REQUEST_LIMIT * 2}곡</span> 신청 가능
              </h3>
              <p className="mt-2 break-keep text-[clamp(0.75rem,2.2cqw,1.75rem)] text-white/80">
                QR코드를 스캔해 신청하세요.
              </p>
              <p className="mt-1 text-[clamp(0.6875rem,1.8cqw,1.375rem)] text-[#64d2ff]">dpon.dpsteam.kr/music</p>
            </div>
            <Image src="/music-request-qr.svg" alt="DongpyeongON 신청곡 페이지 QR코드" width={440} height={440} unoptimized className="size-[clamp(4.5rem,25cqw,22rem)] shrink-0 rounded-lg bg-white p-[1cqw]" />
          </>
        )}
        <span className="sr-only">{INTERMISSION_DURATION_MS / 1_000}초 후 다음 곡이 재생됩니다.</span>
      </div>
    </>
  );
}

function formatTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function formatCountdown(seconds: number) {
  return `${Math.floor(seconds / 60)}분 ${String(seconds % 60).padStart(2, "0")}초`;
}
