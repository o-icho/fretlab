import { Resend, type CreateEmailOptions } from "resend";

export async function sendMail(apiKey: string, mail: CreateEmailOptions) {
  const result = await new Resend(apiKey).emails.send(mail);
  if (result.error || !result.data?.id) throw new Error("Email delivery failed");
}
