"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { validEmail } from "@/features/backing-tracks/submission";
import { SUGGESTION_CATEGORIES, SUGGESTION_MESSAGE_MAX_LENGTH } from "./contract";
import styles from "./suggestions.module.css";

const categoryLabels = {
  suggestion: "Suggestion d’amélioration",
  message: "Message général",
};

const unconfirmedMessage = "La confirmation d’envoi tarde à arriver. Votre message est peut-être déjà parti.";

function submissionError(status: number) {
  if (status === 504) return unconfirmedMessage;
  if (status === 429) return "Trop de tentatives d’envoi. Réessayez dans quelques minutes.";
  if (status === 400 || status === 413) return "Vérifiez le contenu du message et l’adresse e-mail renseignée.";
  return "Le service d’envoi est temporairement indisponible. Vous pourrez réessayer avec ce message.";
}

export function SuggestionForm({ endpoint }: { endpoint: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const message = String(data.get("message") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (!message || (email && (!validEmail(email) || /[,;]/.test(email)))) {
      const field = form.elements.namedItem(message ? "email" : "message") as HTMLInputElement | HTMLTextAreaElement;
      field.setCustomValidity(message ? "Indiquez une seule adresse e-mail valide." : "Écrivez votre message.");
      field.reportValidity();
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setStatus("sending");
    // Let the server report the outcome before the browser stops waiting.
    const timeout = window.setTimeout(() => controller.abort(), 65_000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-FretLab-Submission": "1" },
        body: JSON.stringify({ category: data.get("category"), message, email, website: data.get("website") }),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (pending.current !== controller) return;
      if (response.ok && result?.code === "SENT") {
        form.reset();
        setStatus("sent");
      } else {
        setError(submissionError(response.status));
        setStatus("error");
      }
    } catch {
      if (pending.current !== controller) return;
      setError(controller.signal.aborted ? unconfirmedMessage : "L’envoi n’a pas pu être confirmé. Vérifiez votre connexion avant de réessayer.");
      setStatus("error");
    } finally {
      window.clearTimeout(timeout);
      pending.current = null;
    }
  }

  return <form className={styles.form} aria-label="Écrire à FretLab" method="post" action={endpoint}
    onSubmit={submit} onChange={() => { if (status === "sent" || status === "error") setStatus("idle"); }}>
    <fieldset className={styles.fields} disabled={status === "sending"}>
      <legend className="sr-only">Écrire à FretLab</legend>
      <fieldset className={styles.categories}>
        <legend>Objet</legend>
        <div className={styles.options}>
          {SUGGESTION_CATEGORIES.map(category =>
            <label key={category}>
              <input type="radio" name="category" value={category} defaultChecked={category === "suggestion"} />
              {categoryLabels[category]}
            </label>
          )}
        </div>
      </fieldset>
      <div className={styles.field}>
        <label htmlFor="suggestion-message">Votre message</label>
        <textarea id="suggestion-message" name="message" rows={6} maxLength={SUGGESTION_MESSAGE_MAX_LENGTH}
          required aria-describedby="message-limit" onInput={event => event.currentTarget.setCustomValidity("")} />
        <p className={styles.hint} id="message-limit">{SUGGESTION_MESSAGE_MAX_LENGTH.toLocaleString("fr-FR")} caractères maximum.</p>
      </div>
      <div className={styles.field}>
        <label htmlFor="suggestion-email">Votre e-mail <span>(facultatif)</span></label>
        <input id="suggestion-email" type="email" name="email" autoComplete="email" maxLength={254}
          aria-describedby="email-purpose" onInput={event => event.currentTarget.setCustomValidity("")} />
        <p className={styles.hint} id="email-purpose">Pour que l’équipe puisse vous répondre.</p>
      </div>
      <div hidden aria-hidden="true">
        <label>Site web<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <button type="submit" className="button button-primary">{status === "sending" ? "Envoi en cours…" : "Envoyer le message"}</button>
    </fieldset>
    <p role="status" className={styles.status}>{status === "sent" ? "Merci, votre message a été envoyé à l’équipe FretLab." : ""}</p>
    {status === "error" && <p className={styles.error} role="alert">{error}</p>}
    <noscript><p>Activez JavaScript pour envoyer votre message.</p></noscript>
  </form>;
}
