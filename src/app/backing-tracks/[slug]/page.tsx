import Link from "next/link";
import { featureRouteFallback } from "@/config/requireFeature";
import { notFound } from "next/navigation";
import { Container } from "@/components/Container";
import { pageMetadata } from "@/lib/metadata";
import { getBackingTrackSummaries, getPublishedTrackDetail } from "@/features/backing-tracks/catalogue";
import { styleLabel } from "@/features/backing-tracks/filterConfig";
import { formatTrackTempo } from "@/features/backing-tracks/formatTempo";
import { formatBackingTrackKey } from "@/features/backing-tracks/keys";
import { getStyleCollectionForTrack } from "@/features/backing-tracks/styleCollections";
import { TrackDetailPlayer } from "@/features/backing-tracks/TrackDetailPlayer";
import styles from "@/features/backing-tracks/backingTracks.module.css";

export const dynamicParams = false;
export function generateStaticParams() {
  return getBackingTrackSummaries().map(({ slug }) => ({ slug }));
}
async function findTrack(params: Promise<{ slug: string }>) {
  const { slug } = await params;
  const track = getBackingTrackSummaries().find(track => track.slug === slug);
  if (!track) notFound();
  return track;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const track = await findTrack(params);
  const genre = getStyleCollectionForTrack(track)?.label ?? track.style;
  const subject = genre ? `Backing track ${genre.toLocaleLowerCase("fr")}` : "Backing track guitare";
  const key = formatBackingTrackKey(track.key);
  const versions = track.exampleUrl ? "Accompagnement sans guitare solo et version complète avec guitare." : "Accompagnement sans guitare solo.";
  return pageMetadata(
    `${subject} en ${key} – ${track.title}`,
    `${track.title} en ${key} à ${formatTrackTempo(track.bpm)}. ${versions}`,
    `/backing-tracks/${track.slug}/`,
  );
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const fallback = featureRouteFallback("backingTracks");
  if (fallback) return fallback;
  const track = await findTrack(params);
  const collection = getStyleCollectionForTrack(track);
  const key = formatBackingTrackKey(track.key);
  const { chordTimeline } = getPublishedTrackDetail(track);
  const firstChords = chordTimeline
    .filter((chord, index) => chord.symbol !== "N.C." && chord.symbol !== chordTimeline[index - 1]?.symbol)
    .slice(0, 4)
    .map(chord => chord.symbol);

  return (
    <Container>
      <header className="page-intro">
        <nav aria-label="Navigation dans les backing tracks" className="mb-4 flex flex-wrap items-center gap-x-3 text-muted">
          <Link className="py-2 underline underline-offset-4" href="/backing-tracks/">Tous les backing tracks</Link>
          {collection && <>
            <span aria-hidden="true">/</span>
            <Link className="py-2 underline underline-offset-4" href={collection.href}>{collection.label}</Link>
          </>}
        </nav>
        <h1>{track.title}</h1>
        <p>
          {track.style && <>{styleLabel(track.style)} · </>}
          {key}{key !== track.key && ` (${track.key})`} · {formatTrackTempo(track.bpm)}<br />
          Accompagnement sans guitare solo{track.exampleUrl && " et version complète avec guitare"}.
        </p>
        {firstChords.length > 0 && <div>
          <span className="text-muted">Premiers accords</span>{" "}
          <strong>{firstChords.join(" → ")}</strong>
        </div>}
      </header>
      <div className={styles.workspace}>
        <TrackDetailPlayer key={track.id} summary={track} showTrackInfo={false} />
        <noscript>
          <p><a className="underline" href={track.backingUrl}>Écouter l’accompagnement</a></p>
          {track.exampleUrl && <p><a className="underline" href={track.exampleUrl}>Écouter la version complète</a></p>}
        </noscript>
      </div>
    </Container>
  );
}
