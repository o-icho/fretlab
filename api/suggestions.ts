import { createSuggestionHandler, sendSuggestion } from "../server/suggestions.ts";

const handler = createSuggestionHandler({
  recipient: () => process.env.SUGGESTIONS_RECIPIENT_EMAIL,
  send: sendSuggestion,
});

const endpoint = { fetch: handler };
export default endpoint;
