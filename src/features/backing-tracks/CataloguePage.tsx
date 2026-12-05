import { notFound } from "next/navigation";
import { Container } from "@/components/Container";
import { featureRouteFallback } from "@/config/requireFeature";
import { pageMetadata } from "@/lib/metadata";
import { BackingTracks } from "./BackingTracks";
import { getBackingTrackSummaries } from "./catalogue";
import { BACKING_TRACK_ADMIN_ENABLED } from "./config";
import { cataloguePagePath } from "./library";
import { getStyleCollections } from "./styleCollections";
import styles from "./backingTracks.module.css";

const title = "Backing tracks guitare avec grilles d’accords";
const description = "Des accompagnements pour guitare classés par style, tonalité et tempo, avec une grille d’accords synchronisée et des exemples à écouter.";

export function catalogueMetadata(page: number) {
  return pageMetadata(
    page === 1 ? title : `${title} – page ${page}`,
    page === 1 ? description : `Page ${page} des backing tracks pour guitare. ${description}`,
    cataloguePagePath(page),
  );
}

export function CataloguePage({ page, genre }: { page: number; genre?: string }) {
  const fallback = featureRouteFallback("backingTracks");
  if (fallback) return fallback;
  const tracks = getBackingTrackSummaries();
  const collections = getStyleCollections(tracks);
  const collection = collections.find(item => item.id === genre);
  if (genre && !collection) notFound();
  const heading = page === 1 ? "Backing tracks guitare" : `Backing tracks guitare – page ${page}`;
  return <Container>
    <section className={styles.intro}>
      <h1>{collection?.title ?? heading}</h1>
      <p>{collection?.description ?? "Grilles d’accords synchronisées et accompagnements avec ou sans guitare solo."}</p>
    </section>
    <BackingTracks key={genre ?? page} catalogue={tracks} adminEnabled={BACKING_TRACK_ADMIN_ENABLED}
      collections={collections.map(({ id, label, href }) => ({ id, label, href }))}
      initialGenre={genre} initialPage={page} />
  </Container>;
}
