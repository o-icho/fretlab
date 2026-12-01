import { Capacitor, registerPlugin } from "@capacitor/core";

interface MixDocuments {
  choose(options: { name: string; mimeType: string; size: number }): Promise<{ id?: string }>;
  append(options: { id: string; offset: number; data: string }): Promise<void>;
  finish(options: { id: string }): Promise<void>;
  cancel(options: { id: string }): Promise<void>;
}

const documents = registerPlugin<MixDocuments>("MixDocuments");
// Keep each Base64 message small enough for both the JS bridge and the JS call stack.
const chunkBytes = 24 * 1024;

export async function saveNativeMix(blob: Blob, fileName: string, plugin: MixDocuments) {
  const { id } = await plugin.choose({ name: fileName, mimeType: blob.type.split(";")[0], size: blob.size });
  if (!id) return false;
  try {
    for (let offset = 0; offset < blob.size; offset += chunkBytes) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + chunkBytes).arrayBuffer());
      await plugin.append({ id, offset, data: btoa(String.fromCharCode(...bytes)) });
    }
    await plugin.finish({ id });
    return true;
  } catch (error) {
    await plugin.cancel({ id }).catch(() => undefined);
    throw error;
  }
}

/** Call from the download button so Safari retains the user's activation. */
export async function saveGuitarMix(blob: Blob, fileName: string, previewUrl: string) {
  if (!blob.size) throw new Error("La prise est vide.");
  if (Capacitor.getPlatform() === "android") return saveNativeMix(blob, fileName, documents);
  const link = document.createElement("a");
  link.href = previewUrl;
  link.download = fileName;
  document.body.append(link);
  try { link.click(); }
  finally { link.remove(); }
  return true;
}
