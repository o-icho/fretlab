import { Container } from "@/components/Container";
import { SuggestionForm } from "@/features/suggestions/SuggestionForm";
import { SUGGESTION_PATH } from "@/features/suggestions/contract";
import styles from "@/features/suggestions/suggestions.module.css";
import { pageMetadata } from "@/lib/metadata";
import { getPublicSiteUrl } from "@/lib/site";

export const metadata = pageMetadata(
  "Suggestions et contact",
  "Une idée pour améliorer un outil ou une question sur FretLab ? Envoyez votre message à l’équipe.",
  "/suggestions/",
);

export default function SuggestionsPage() {
  const origin = process.env.FRETLAB_BUILD_TARGET === "android"
    ? getPublicSiteUrl(process.env.NEXT_PUBLIC_SUBMISSION_ORIGIN || "https://fretlab.fr")
    : "";

  return <Container className={styles.page}>
    <header className="page-intro">
      <h1>Suggestions et contact</h1>
      <p>Une idée pour un outil, une remarque sur un morceau ou une question pour l’équipe FretLab ?</p>
    </header>
    <SuggestionForm endpoint={origin + SUGGESTION_PATH} />
  </Container>;
}
