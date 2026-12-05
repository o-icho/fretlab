import { Container } from "@/components/Container";
import { featureRouteFallback } from "@/config/requireFeature";
import { pageMetadata } from "@/lib/metadata";
import { EarTraining } from "@/features/ear-training/EarTraining";
import styles from "@/features/ear-training/ear-training.module.css";

export const metadata = pageMetadata("Test de l’oreille : accords et intervalles", "Entraînez votre oreille musicale : écoutez des accords et des intervalles dans la tonalité de votre choix, puis révélez la réponse.", "/outils/oreille");
export default function Page() {
  const fallback = featureRouteFallback("earTraining"); if (fallback) return fallback;
  return <Container>
    <section className="page-intro tool-intro"><h1>Entraînez votre oreille</h1><p>Reconnaissez les accords et les intervalles, une écoute à la fois.</p></section>
    <EarTraining />
    <section className={styles.guide}>
      <h2>Un peu d’écoute, chaque jour</h2>
      <p>Chantez les notes avant de révéler la réponse. L’écoute note par note aide à reconnaître le sens d’un intervalle. Jouées ensemble, les notes font ressortir sa couleur.</p>
      <p>Pour les accords, la tonalité choisie donne la fondamentale. L’exercice propose des accords de trois ou quatre notes sans renversement.</p>
      <p>Pour les intervalles, la tonalité donne la première note. Les écarts vont de l’unisson à l’octave. Deux tirages consécutifs peuvent donner le même résultat.</p>
    </section>
  </Container>;
}
