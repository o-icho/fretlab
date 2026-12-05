import { featureRouteFallback } from "@/config/requireFeature";
import { pageMetadata } from "@/lib/metadata";
import { Container } from "@/components/Container";
import styles from "@/features/metronome/metronome.module.css";
import { Metronome } from "@/features/metronome/Metronome";
export const metadata = pageMetadata(
  "Métronome en ligne gratuit pour guitare",
  "Un métronome gratuit, précis et simple pour travailler la guitare et votre rythme.",
  "/outils/metronome",
);
export default function Page() {
  const fallback = featureRouteFallback("metronome"); if (fallback) return fallback;
  return (
    <Container className={styles.page}>
      <section className="page-intro tool-intro">
        <h1>Métronome en ligne</h1>
        <p>Travaillez votre rythme avec un métronome simple et précis.</p>
      </section>
      <Metronome />
    </Container>
  );
}
