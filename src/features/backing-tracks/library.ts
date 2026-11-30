import type { BackingTrackSummary } from "../../domain/music/backingTracks.ts";
import { BACKING_TRACKS_PAGE_SIZE } from "./config.ts";
import { BACKING_TRACK_STYLES, BACKING_TRACK_TEMPO_RANGES, matchesTempoRange, styleId, type BackingTrackTempoRangeId } from "./filterConfig.ts";
import { BACKING_TRACK_KEYS, normalizeBackingTrackKeyRoot, type BackingTrackKeyRoot } from "./keys.ts";
export interface TrackFilters { genre?: string; key?: BackingTrackKeyRoot; tempoRange?: BackingTrackTempoRangeId; page: number }
export function filterOptions() {
  return { styles: BACKING_TRACK_STYLES, keys: BACKING_TRACK_KEYS };
}
export function readFilters(params: URLSearchParams, route: Partial<Pick<TrackFilters, "genre" | "page">> = {}): TrackFilters {
  const options = filterOptions();
  const positive = (key: string) => { const raw = params.get(key); if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return undefined; const n = Number(raw); return Number.isFinite(n) && n > 0 ? n : undefined; };
  const genre = styleId(params.get("genre") ?? undefined) ?? route.genre;
  const key = options.keys.find(k => k.id === params.get("key"))?.id;
  const tempoRange = BACKING_TRACK_TEMPO_RANGES.find(r => r.id === params.get("tempo"))?.id;
  const page = params.has("page") ? positive("page") : route.page;
  return { genre, key, tempoRange, page: page && Number.isSafeInteger(page) ? page : 1 };
}
export function queryTracks(tracks: readonly BackingTrackSummary[], filters: TrackFilters, pageSize = BACKING_TRACKS_PAGE_SIZE) {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error("Taille de page invalide.");
  const matching = tracks.filter(t => (!filters.genre || styleId(t.style) === filters.genre) && (!filters.key || normalizeBackingTrackKeyRoot(t.key) === filters.key) && matchesTempoRange(t.bpm, filters.tempoRange));
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.max(1, Math.min(pages, filters.page));
  return { items: matching.slice((page - 1) * pageSize, page * pageSize), total: matching.length, page, pages };
}
export function filterQuery(filters: TrackFilters): string {
  const params = new URLSearchParams();
  if (filters.genre) params.set("genre", filters.genre);
  if (filters.key) params.set("key", filters.key);
  if (filters.tempoRange) params.set("tempo", filters.tempoRange);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

export function cataloguePagePath(page: number) {
  return page > 1 ? `/backing-tracks/page/${page}/` : "/backing-tracks/";
}

export function catalogueHref(filters: TrackFilters, publishedPages: number, collections: readonly { id: string; href: string }[] = []) {
  const collection = collections.find(item => item.id === filters.genre);
  if (collection) {
    const query = filterQuery({ ...filters, genre: undefined });
    return query ? `${collection.href}?${query}` : collection.href;
  }
  if (filters.genre || filters.key || filters.tempoRange || filters.page > publishedPages) {
    return `/backing-tracks/?${filterQuery(filters)}`;
  }
  return cataloguePagePath(filters.page);
}
