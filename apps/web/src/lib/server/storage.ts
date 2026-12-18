import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { serverEnv } from "./env";

/**
 * File storage driver. Local disk for now (`<repo>/storage`, git-ignored);
 * swapping in Cloudflare R2 later only changes this file.
 */
function resolveKey(key: string): string {
  const root = path.resolve(serverEnv.storageDir);
  const full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export const storage = {
  async put(key: string, data: Uint8Array) {
    const full = resolveKey(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  },
  async get(key: string): Promise<Buffer> {
    return readFile(resolveKey(key));
  },
  async remove(key: string) {
    await rm(resolveKey(key), { force: true });
  },
};
