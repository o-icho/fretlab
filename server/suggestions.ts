import { validEmail } from "../src/features/backing-tracks/submission.ts";
import { SUGGESTION_CATEGORIES, SUGGESTION_MESSAGE_MAX_LENGTH } from "../src/features/suggestions/contract.ts";
import { boundedBody, InvalidSubmission, submissionEndpoint } from "./submission-request.ts";

const fields = new Set(["category", "message", "email", "website"]);
const rateWindowMs = 10 * 60_000;
const formPage = new URL("https://fretlab.fr/suggestions/");

interface Suggestion {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
}

export async function sendSuggestion(suggestion: Suggestion, fetcher: typeof fetch = fetch) {
  const deadline = AbortSignal.timeout(50_000);
  // Match the activated FormSubmit path while escaping slashes and other URL delimiters.
  const recipientPath = encodeURIComponent(suggestion.to).replace("%40", "@");
  let stage = "connection";
  let providerStatus: number | undefined;
  try {
    const response = await fetcher(`https://formsubmit.co/ajax/${recipientPath}`, {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Origin": formPage.origin,
        "Referer": formPage.href,
      },
      redirect: "error",
      signal: deadline,
      body: JSON.stringify({
        _url: formPage.href,
        _subject: suggestion.subject,
        message: suggestion.text,
        ...(suggestion.replyTo ? { email: suggestion.replyTo } : {}),
      }),
    });
    stage = "response";
    providerStatus = response.status;
    if (!response.ok) throw new Error("Form submission failed");
    const result = await response.json();
    if (result?.success !== true && result?.success !== "true") {
      stage = "declined";
      throw new Error("Form submission failed");
    }
  } catch (error) {
    // The provider can echo private form fields in its error messages.
    console.warn("FormSubmit delivery unconfirmed", { stage, providerStatus, timedOut: deadline.aborted });
    // Reading the body can throw a generic AbortError after the deadline expires.
    deadline.throwIfAborted();
    throw error;
  }
}

interface Dependencies {
  recipient(): string | undefined;
  send(suggestion: Suggestion): Promise<void>;
  now?: () => number;
}

function singleAddress(value: string) {
  return validEmail(value) && !/[,;\u0000-\u001f\u007f]/.test(value);
}

async function readSuggestion(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new InvalidSubmission(415);
  // Even JSON that escapes every UTF-16 code unit of the message fits in 32 KiB.
  const body = await boundedBody(request, 32 * 1024);
  let data;
  try { data = await body.json(); }
  catch { throw new InvalidSubmission(); }
  if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(key => !fields.has(key))) throw new InvalidSubmission();
  const { category, message, email = "", website = "" } = data;
  if (!SUGGESTION_CATEGORIES.includes(category) || typeof message !== "string" || typeof email !== "string" || typeof website !== "string") throw new InvalidSubmission();
  const content = message.trim(), replyAddress = email.trim();
  if (!content || content.length > SUGGESTION_MESSAGE_MAX_LENGTH || content.includes("\0") || (replyAddress && !singleAddress(replyAddress))) throw new InvalidSubmission();
  return { category, content, replyAddress, website };
}

export function createSuggestionHandler(deps: Dependencies) {
  // A bounded, per-instance limit on outbound mail, including concurrent attempts.
  const counts = new Map<string, number>();
  let resetAt = 0;
  return submissionEndpoint(async (request, reply) => {
    const recipient = deps.recipient()?.trim();
    if (!recipient || !singleAddress(recipient)) return reply(503, "SERVER_CONFIGURATION_ERROR");
    try {
      const { category, content, replyAddress, website } = await readSuggestion(request);
      if (website) return reply(200, "SENT");
      const now = (deps.now ?? Date.now)();
      if (now >= resetAt) {
        counts.clear();
        resetAt = now + rateWindowMs;
      }
      const client = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "local";
      const count = counts.get(client) ?? 0;
      if (count >= 5 || (!count && counts.size >= 10_000)) {
        return reply(429, "RATE_LIMITED", { "Retry-After": String(Math.ceil((resetAt - now) / 1000)) });
      }
      counts.set(client, count + 1);
      await deps.send({
        to: recipient,
        subject: category === "suggestion" ? "[FretLab] Suggestion d’amélioration" : "[FretLab] Message général",
        text: content,
        ...(replyAddress ? { replyTo: replyAddress } : {}),
      });
      return reply(200, "SENT");
    } catch (error) {
      if (error instanceof InvalidSubmission) return reply(error.status, "INVALID_SUBMISSION");
      if (error instanceof Error && error.name === "TimeoutError") return reply(504, "DELIVERY_UNCONFIRMED");
      return reply(502, "SEND_FAILED");
    }
  });
}
