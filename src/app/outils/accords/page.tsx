import { featureRouteFallback } from "@/config/requireFeature";
import { pageMetadata } from "@/lib/metadata";
import { Container } from "@/components/Container";
import styles from "@/features/chords/components/chords.module.css";
import { ChordDictionary } from "@/features/chords/components/ChordDictionary";
export const metadata = pageMetadata(
  "Dictionnaire d’accords guitare",
  "Consultez les positions et doigtés des principaux accords de guitare.",
  "/outils/accords",
);
export default function Page() {
  const fallback = featureRouteFallback("chordDictionary"); if (fallback) return fallback;
  return (
    <Container className={styles.page}>
      <section className="page-intro tool-intro">
        <h1>Dictionnaire d’accords guitare</h1>
        <p>Retrouvez rapidement les positions des accords sur le manche.</p>
      </section>
      <ChordDictionary />
    </Container>
  );
}
