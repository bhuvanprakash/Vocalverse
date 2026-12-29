/** The live host turns away any request over 4.5 MB before our own code sees it, so this is the real ceiling for a file. */
export const UPLOAD_LIMIT = 4_300_000;

/** fetch for our own routes. What goes wrong on the way is said in words a person can act on. */
export async function api(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init).catch((err: unknown) => {
    if (init?.signal?.aborted) throw err;
    throw new Error("Could not reach the server. Check your connection and try again.");
  });
  // Our routes always answer in JSON. Anything else came from the host in front of them.
  if (!res.ok && !res.headers.get("content-type")?.includes("json")) {
    throw new Error(res.status === 413 ? "That file is too big to send." : res.status === 504 ? "That took too long. Try again." : "The server had a problem. Try again in a moment.");
  }
  return res;
}
