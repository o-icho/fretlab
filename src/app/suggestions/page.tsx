import config from "../../../config/suggestions.json";
import { Container } from "@/components/Container";
import { SuggestionForm } from "@/features/suggestions/SuggestionForm";
import { formSubmitEndpoints } from "@/features/suggestions/delivery";
import styles from "@/features/suggestions/suggestions.module.css";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Suggestions et contact",
  "Une idée pour améliorer un outil ou une question sur FretLab ? Envoyez votre message à l’équipe.",
  "/suggestions/",
);

export default function SuggestionsPage() {
  return <Container className={styles.page}>
    <header className="page-intro">
      <h1>Suggestions et contact</h1>
      <p>Une idée pour un outil, une remarque sur un morceau ou une question pour l’équipe FretLab ?</p>
    </header>
    <SuggestionForm {...formSubmitEndpoints(config.suggestionsFormUrl)} />
  </Container>;
}
