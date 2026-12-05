"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import type { BackingTrack, BackingTrackSummary } from "@/domain/music/backingTracks";
import { BACKING_TRACK_TEMPO_RANGES } from "./filterConfig";
import { catalogueHref, cataloguePagePath, filterOptions, queryTracks, readFilters, type TrackFilters } from "./library";
import { PublishedTrackList } from "./PublishedTrackList";
import { LocalTrackRepository } from "./TrackRepository";
import styles from "./backingTracks.module.css";

const repository = new LocalTrackRepository();

// Only the query string needs hydration; the catalogue and its links are pre-rendered.
function SearchParameters({ onChange }: { onChange: (search: string) => void }) {
  const search = useSearchParams().toString();
  useEffect(() => { onChange(search); }, [onChange, search]);
  return null;
}

interface CatalogueProps {
  catalogue: BackingTrackSummary[];
  adminEnabled: boolean;
  collections: { id: string; label: string; href: string }[];
  initialGenre?: string;
  initialPage: number;
}

export function BackingTracks({ catalogue, adminEnabled, collections, initialGenre, initialPage }: CatalogueProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [local, setLocal] = useState<BackingTrack[] | null>(null);
  const [message, setMessage] = useState("");
  const filterPanel = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      try {
        setLocal(repository.list());
      } catch {
        setMessage("Bibliothèque locale indisponible. Le catalogue reste accessible.");
        setLocal([]);
      }
    });
    return () => { mounted = false; };
  }, []);

  const localTracks = (local ?? []).filter(t => !catalogue.some(c => c.id === t.id));
  const filters = readFilters(new URLSearchParams(search), { genre: initialGenre, page: initialPage });
  const options = filterOptions();
  const result = queryTracks([...catalogue, ...localTracks], filters);
  const publishedPages = queryTracks(catalogue, { page: 1 }).pages;
  const active = Boolean(filters.genre || filters.key || filters.tempoRange);
  const filterSummary = [
    options.styles.find(style => style.id === filters.genre)?.label,
    options.keys.find(key => key.id === filters.key)?.label,
    BACKING_TRACK_TEMPO_RANGES.find(range => range.id === filters.tempoRange)?.label,
  ].filter(Boolean).join(" · ");
  const hrefFor = (next: TrackFilters) => catalogueHref(next, publishedPages, collections);
  const currentHref = hrefFor({ ...filters, page: result.page });
  const allTracksHref = cataloguePagePath(1);
  useEffect(() => {
    // A legacy ?page=N may refer to local imports. Wait until they have been read before clamping it.
    if (!search || !local || search !== new URLSearchParams(window.location.search).toString()) return;
    if (window.location.pathname + window.location.search !== currentHref) {
      router.replace(currentHref + window.location.hash, { scroll: false });
    }
  }, [search, local, currentHref, router]);

  function changeFilters(href: string) {
    if (filterPanel.current) {
      filterPanel.current.open = false;
      filterPanel.current.querySelector("summary")?.focus();
    }
    router.push(href, { scroll: false });
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const query = new URLSearchParams();
    for (const name of ["genre", "key", "tempo"]) {
      const value = data.get(name);
      if (typeof value === "string" && value) query.set(name, value);
    }
    changeFilters(hrefFor(readFilters(query)));
  }

  return <div className={styles.workspace}>
    <Suspense fallback={null}><SearchParameters onChange={setSearch} /></Suspense>
    {collections.length > 0 && <nav className={styles.collections} aria-label="Backing tracks par style">
      <Link href={allTracksHref} scroll={false} aria-current={!active ? "true" : undefined}>Tous</Link>
      {collections.map(collection => <Link key={collection.id}
        href={hrefFor({ ...filters, genre: collection.id, page: 1 })}
        scroll={false} aria-current={filters.genre === collection.id ? "true" : undefined}>
        {collection.label}
      </Link>)}
    </nav>}
    {adminEnabled && <p className={styles.help}><Link href="/backing-tracks/ajouter/">Ajouter un morceau</Link></p>}
    <details className={styles.filterPanel} ref={filterPanel}>
      <summary>
        <span role="status">
          <strong>{result.total} morceau{result.total === 1 ? "" : "x"}</strong>
          {filterSummary && <span className={styles.filterSummary}>{filterSummary}</span>}
        </span>
        <span className={styles.filterToggle}>Filtres <span aria-hidden="true" className={styles.chevron} /></span>
      </summary>
      <form className={styles.library} key={`filters-${currentHref}`} action="/backing-tracks/" method="get" onSubmit={applyFilters}>
        <div className={styles.filters}>
          <div>
            <label htmlFor="track-genre">Style</label>
            <select id="track-genre" name="genre" defaultValue={filters.genre ?? ""}>
              <option value="">Tous les styles</option>
              {options.styles.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="track-key">Tonalité</label>
            <select id="track-key" name="key" defaultValue={filters.key ?? ""}>
              <option value="">Toutes les tonalités</option>
              {options.keys.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="track-tempo">Tempo</label>
            <select id="track-tempo" name="tempo" defaultValue={filters.tempoRange ?? ""}>
              <option value="">Tous les tempos</option>
              {BACKING_TRACK_TEMPO_RANGES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
        </div>
        <div className={styles.controls}>
          <button type="submit">Appliquer les filtres</button>
          {active && <button type="button" onClick={() => changeFilters(allTracksHref)}>Réinitialiser les filtres</button>}
        </div>
      </form>
    </details>
    {message && <p role="status">{message}</p>}
    {!result.total && <div className={styles.library}>
      <p>Aucun backing track ne correspond à ces filtres.</p>
      {active
        ? <button onClick={() => changeFilters(allTracksHref)}>Réinitialiser les filtres</button>
        : <p className={styles.help}>Les premiers morceaux seront disponibles prochainement.</p>}
    </div>}
    <PublishedTrackList key={currentHref} tracks={result.items} localTracks={localTracks}>
      {result.pages > 1 && <nav className={styles.pagination} aria-label="Pagination des backing tracks">
        {result.page > 1 && <Link rel="prev" href={hrefFor({ ...filters, page: result.page - 1 })}>Précédent</Link>}
        <span>Page {result.page} / {result.pages}</span>
        {result.page < result.pages && <Link rel="next" href={hrefFor({ ...filters, page: result.page + 1 })}>Suivant</Link>}
      </nav>}
    </PublishedTrackList>
  </div>;
}
