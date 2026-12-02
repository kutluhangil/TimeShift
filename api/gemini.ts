// Server-side Gemini proxy: the key stays in GEMINI_API_KEY on the server and never reaches the browser.
// Used by Vercel as a function and mounted by server.ts for local development.
const MODELS = new Set(["gemini-2.5-flash", "gemini-2.5-flash-image"]);
const MAX_BYTES = 3_000_000;

type Part = { text?: string; inlineData?: { mimeType: string; data: string } };

function cleanParts(parts: unknown): Part[] | null {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 4) return null;
  const out: Part[] = [];
  for (const p of parts as Part[]) {
    if (typeof p?.text === "string") out.push({ text: p.text });
    else if (p?.inlineData && /^image\/(jpeg|png|webp)$/.test(p.inlineData.mimeType) && typeof p.inlineData.data === "string")
      out.push({ inlineData: { mimeType: p.inlineData.mimeType, data: p.inlineData.data } });
    else return null;
  }
  return JSON.stringify(out).length > MAX_BYTES ? null : out;
}

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: { code: 405, message: "POST only" } });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: { code: 503, message: "Gemini is not configured on the server" } });

  const model = req.body?.model;
  const parts = cleanParts(req.body?.parts);
  if (!MODELS.has(model) || !parts) return res.status(400).json({ error: { code: 400, message: "Invalid request" } });

  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }] }),
      signal: AbortSignal.timeout(55_000),
    });
    const json = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return res.status(upstream.status).json({ error: json?.error ?? { code: upstream.status, message: "Gemini error" } });
    return res.status(200).json({ candidates: json.candidates ?? [] });
  } catch {
    return res.status(504).json({ error: { code: 504, message: "Gemini did not answer in time" } });
  }
}
