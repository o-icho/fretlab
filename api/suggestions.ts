import { sendMail } from "../server/mail.ts";
import { createSuggestionHandler } from "../server/suggestions.ts";

const handler = createSuggestionHandler({
  configuration: () => ({
    apiKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.RESEND_FROM_EMAIL,
    recipientEmail: process.env.SUGGESTIONS_RECIPIENT_EMAIL,
  }),
  send: sendMail,
});

const endpoint = { fetch: handler };
export default endpoint;
