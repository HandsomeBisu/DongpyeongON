const HOUR_MS = 60 * 60 * 1000;
const KOREA_OFFSET_MS = 9 * HOUR_MS;
const MORNING_RESET_HOUR = 5;
const AFTERNOON_RESET_HOUR = 15;
const LEGACY_RESET_HOUR = 7;

export const SONG_REQUEST_LIMIT = 3;

export function getSongRequestWindow(now = new Date()) {
  const koreaNow = new Date(now.getTime() + KOREA_OFFSET_MS);
  const hour = koreaNow.getUTCHours();
  const afternoonWindow = hour < MORNING_RESET_HOUR || hour >= AFTERNOON_RESET_HOUR;
  const startHour = afternoonWindow ? AFTERNOON_RESET_HOUR : MORNING_RESET_HOUR;
  const startAsKorea = Date.UTC(
    koreaNow.getUTCFullYear(),
    koreaNow.getUTCMonth(),
    koreaNow.getUTCDate() - Number(hour < MORNING_RESET_HOUR),
    startHour,
  );
  const durationHours = afternoonWindow
    ? 24 - AFTERNOON_RESET_HOUR + MORNING_RESET_HOUR
    : AFTERNOON_RESET_HOUR - MORNING_RESET_HOUR;
  const start = new Date(startAsKorea - KOREA_OFFSET_MS);
  const end = new Date(start.getTime() + durationHours * HOUR_MS);
  const key = new Date(startAsKorea).toISOString().slice(0, 13);

  // A new window can overlap up to two of the old 7 AM windows.
  const legacyKeys = [...new Set([startAsKorea, startAsKorea + durationHours * HOUR_MS - 1]
    .map((time) => new Date(time - LEGACY_RESET_HOUR * HOUR_MS).toISOString().slice(0, 10)))];
  return { key, start, end, legacyKeys };
}
