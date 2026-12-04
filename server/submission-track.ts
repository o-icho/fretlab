import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { decodeContentTrack, TRACK_ID } from "../src/features/backing-tracks/content.ts";

// Reading the whole directory makes Vercel trace the audio alongside the JSON.
export async function submissionTrack(slug: string) {
  if (!TRACK_ID.test(slug)) return undefined;
  const file = join(process.cwd(), "public/backing-tracks", slug, `Track_${slug}.json`);
  let json: string;
  try {
    json = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  const track = decodeContentTrack(JSON.parse(json), false);
  if (track.id !== slug) throw new Error("Invalid track id");
  return track;
}
