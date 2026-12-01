export const SUGGESTIONS_PAGE_URL = "https://fretlab.fr/suggestions/";
export const SUGGESTION_OPTIONS = [
  { label: "Suggestion d’amélioration", subject: "[FretLab] Suggestion d’amélioration" },
  { label: "Message général", subject: "[FretLab] Message général" },
] as const;

export function formSubmitEndpoints(publicUrl: string) {
  const match = /^https:\/\/formsubmit\.co\/([A-Za-z0-9_-]+)\/?$/.exec(publicUrl);
  if (!match || /^(?:ajax|confirm|activate|activation)$/i.test(match[1])) {
    throw new Error("L’URL d’action publique du formulaire FormSubmit est invalide.");
  }
  return { action: `https://formsubmit.co/${match[1]}`, ajaxUrl: `https://formsubmit.co/ajax/${match[1]}` };
}

export async function postSuggestion(ajaxUrl: string, data: FormData, signal: AbortSignal, fetcher = fetch) {
  const subject = SUGGESTION_OPTIONS.find(option => option.subject === data.get("_subject"))?.subject;
  if (!subject) return { sent: false, status: 400 };
  const email = String(data.get("email") ?? "").trim();
  const response = await fetcher(ajaxUrl, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      message: String(data.get("message") ?? "").trim(),
      ...(email ? { email } : {}),
      _url: SUGGESTIONS_PAGE_URL,
      _subject: subject,
      _honey: String(data.get("_honey") ?? ""),
    }),
    signal,
    credentials: "omit",
    redirect: "error",
  });
  const result = await response.json().catch(() => null);
  return { sent: response.ok && (result?.success === true || result?.success === "true"), status: response.status };
}
