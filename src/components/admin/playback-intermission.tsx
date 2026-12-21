import Image from "next/image";
import { Music2, Snowflake } from "lucide-react";
import { SONG_REQUEST_LIMIT } from "@/lib/request-window";
import {
  INTERMISSION_DURATION_MS,
  type getIntermissionKind,
} from "@/lib/youtube-playback";
import type { SongRequestRecord } from "@/types/spotify";
import styles from "./playback-intermission.module.css";

export type Intermission = {
  kind: ReturnType<typeof getIntermissionKind>;
  next: SongRequestRecord;
};

export function PlaybackIntermission({ kind, next }: Intermission) {
  // The unused ad slot carries the Christmas greeting on alternate breaks.
  const showGuide = kind === "song-requests";
  return (
    <div className={`hero-card ${styles.stage}`} role="status">
      <div
        aria-hidden="true"
        className={showGuide ? styles.forest : styles.village}
      />
      <div aria-hidden="true" className="snowfall" />
      <div aria-hidden="true" className={styles.lights} />
      <div className={styles.content}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>
            <Snowflake size="1.1em" /> 동평중학교 점심 방송
          </p>
          {showGuide ? (
            <>
              <h3>
                하루 최대 <span>{SONG_REQUEST_LIMIT * 2}곡</span>까지
              </h3>
              <p className={styles.description}>
                QR 코드를 찍고 듣고 싶은 곡을 신청해요.
              </p>
              <p className={styles.url}>dpon.dpsteam.kr/music</p>
            </>
          ) : (
            <>
              <h3 className={styles.greeting}>
                Merry
                <br />
                Christmas!
              </h3>
              <p className={styles.description}>
                동평중 친구들, 따뜻한 크리스마스 보내요!
              </p>
            </>
          )}
          <div className={styles.next}>
            <span>
              <Music2 size="1em" /> 다음 곡
            </span>
            <div className="min-w-0">
              <p className="truncate">{next.name}</p>
              <p className="truncate text-[0.85em] font-medium text-white/80">
                {next.artists}
              </p>
            </div>
          </div>
        </div>
        {showGuide && (
          <Image
            src="/music-request-qr.svg"
            alt="DongpyeongON 신청곡 페이지 QR 코드"
            width={440}
            height={440}
            unoptimized
            loading="eager"
            className={styles.qr}
          />
        )}
      </div>
      <span className="sr-only">
        {INTERMISSION_DURATION_MS / 1_000}초 후 다음 곡이 재생됩니다.
      </span>
      <div aria-hidden="true" className={styles.timer}>
        <div style={{ animationDuration: `${INTERMISSION_DURATION_MS}ms` }} />
      </div>
    </div>
  );
}
