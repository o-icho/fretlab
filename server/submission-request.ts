// Shared HTTP boundary for the public contribution forms (web and Capacitor).
export class InvalidSubmission extends Error {
  status: number;
  constructor(status = 400) { super("Invalid submission"); this.status = status; }
}

export async function boundedBody(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new InvalidSubmission(413);
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidSubmission();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new InvalidSubmission(413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return new Response(new Blob(chunks), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } });
}

type Reply = (status: number, code: string, extraHeaders?: Record<string, string>) => Response;
export function submissionEndpoint(handle: (request: Request, reply: Reply) => Promise<Response>, enabled = true) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin");
    const allowed = origin === new URL(request.url).origin || origin === "https://localhost";
    const headers = new Headers({ "Cache-Control": "no-store", "Vary": "Origin" });
    if (allowed && origin) headers.set("Access-Control-Allow-Origin", origin);
    const reply: Reply = (status, code, extraHeaders) => {
      const responseHeaders = new Headers(headers);
      for (const [key, value] of Object.entries(extraHeaders ?? {})) responseHeaders.set(key, value);
      return Response.json({ code }, { status, headers: responseHeaders });
    };
    if (!enabled) return reply(404, "NOT_FOUND");
    if (!allowed) return reply(403, "FORBIDDEN");
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type, X-FretLab-Submission");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") return reply(405, "METHOD_NOT_ALLOWED", { Allow: "POST, OPTIONS" });
    if (request.headers.get("X-FretLab-Submission") !== "1") return reply(403, "FORBIDDEN");
    return handle(request, reply);
  };
}
