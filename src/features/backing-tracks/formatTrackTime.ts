/** Elapsed backing time. Tenths distinguish quick chord changes within a second. */
export function formatTrackTime(ms: number, withTenths = false): string {
  const minutes = Math.floor(ms / 60_000);
  const seconds = String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  return `${minutes}:${seconds}${withTenths ? `,${Math.floor(ms / 100) % 10}` : ""}`;
}
