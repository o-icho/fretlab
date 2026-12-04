import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sendMail } from "../server/mail.ts";
import { createSubmissionHandler } from "../server/example-submission.ts";
import { isFeatureEnabled } from "../src/config/features.ts";
import { submissionTrack } from "../server/submission-track.ts";

const handler = createSubmissionHandler({
  enabled: isFeatureEnabled("backingTracks"),
  async configuration() {
    const config = JSON.parse(await readFile(join(process.cwd(), "config/backing-tracks.json"), "utf8"));
    return { recipientEmail: config?.exampleSubmission?.recipientEmail, apiKey: process.env.RESEND_API_KEY, fromEmail: process.env.RESEND_FROM_EMAIL };
  },
  track: submissionTrack,
  send: sendMail,
});
const endpoint = { fetch: handler };
export default endpoint;
