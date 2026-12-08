export const DOOMSDAY_RELEASE_ISO = '2026-12-18T00:00:00';

/** Returns true once Avengers: Doomsday reaches its scheduled theatrical release date. */
export function isDoomsdayReleased(nowMs = Date.now()): boolean {
  return nowMs >= new Date(DOOMSDAY_RELEASE_ISO).getTime();
}

/** Computes remaining countdown components or released state for Avengers: Doomsday. */
export function getDoomsdayCountdown(nowMs = Date.now()): {
  released: boolean;
  days: number;
  hours: number;
  mins: number;
  secs: number;
} {
  const releaseMs = new Date(DOOMSDAY_RELEASE_ISO).getTime();
  const diff = Math.max(0, releaseMs - nowMs);
  return {
    released: nowMs >= releaseMs,
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    mins: Math.floor((diff % 3_600_000) / 60_000),
    secs: Math.floor((diff % 60_000) / 1000),
  };
}
