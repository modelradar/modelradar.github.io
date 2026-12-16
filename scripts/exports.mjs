import assert from "node:assert/strict";

export async function downloadBoards(key) {
  key = key?.trim();
  assert(key, "Set EXPORT_DATA_API_KEY before syncing");
  let status;
  try {
    const response = await fetch('https://www.hvoyai.com/api/exports/v1/model-leaderboards', {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(90_000),
    });
    status = response.status;
    if (status !== 200 || !response.body) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 16_000_000) throw new Error();
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (text.includes(key)) throw new Error();
    const boards = JSON.parse(text);
    if (!Number.isFinite(Date.parse(boards?.generatedAt))) throw new Error();
    return boards;
  } catch {
    // Never log request details, response bodies or JSON parse errors.
    throw new Error(`Export model-leaderboards failed${status ? ` (HTTP ${status})` : ""}`);
  }
}
