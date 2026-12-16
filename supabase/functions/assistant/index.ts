// Mastermind live AI assistant — Supabase Edge Function (Deno).
//
// Every logged-in app user gets the live assistant; nobody needs Muse.
// The Gemini API key lives ONLY in Supabase secrets (GEMINI_API_KEY) and
// is read here server-side. It must never be put in the frontend, the
// repo, or the APK.
//
// Request  (POST, Authorization: Bearer <user JWT> — sent automatically
//           by supabase-js `functions.invoke`):
//   { question: string, level?: "A1"|"A2"|"B1"|"B2", day?: number|null,
//     title?: string, history?: [{role:"user"|"assistant", text:string}] }
// Response: { reply: string, source: "gemini", model: string }
//        or { error: string, code: string } with a non-200 status.
//
// Deploy + secret steps: see README.md "Live AI assistant".

const ALLOWED_ORIGINS = new Set([
  "https://b1-mastermind.vercel.app",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

// Fastest model first; heavier flash only as fallback.
const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash"];
const GEMINI_TIMEOUT_MS = 12_000;
const RATE_LIMIT_PER_HOUR = 30;
// Best-effort in-memory rate limit, keyed by user id. Edge isolates are
// recycled, so this resets whenever the isolate restarts and is not
// shared across isolates — it stops casual abuse / runaway loops, it is
// NOT a hard quota. For a hard limit, move counters to a Postgres table.
const rateBuckets = new Map<string, number[]>();

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

// Verify the caller's Supabase user JWT. Anonymous calls (no token, or
// the publishable/anon key as bearer) are rejected: the live assistant
// is for logged-in learners only, so the shared Gemini quota cannot be
// burned by anyone who finds the function URL.
async function verifyUser(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";
  if (!token) return null;
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return null;
  if (token === anonKey) return null; // anon key is not a user session
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const user = await res.json().catch(() => null);
    // A real user session has an id and the "authenticated" role.
    if (!user?.id || user.role === "anon") return null;
    return String(user.id);
  } catch {
    return null;
  }
}

function rateLimited(userId: string): boolean {
  const now = Date.now();
  const hourAgo = now - 3_600_000;
  const hits = (rateBuckets.get(userId) ?? []).filter((t) => t > hourAgo);
  if (hits.length >= RATE_LIMIT_PER_HOUR) {
    rateBuckets.set(userId, hits);
    return true;
  }
  hits.push(now);
  rateBuckets.set(userId, hits);
  return false;
}

type Turn = { role: "user" | "assistant"; text: string };

function sanitizeHistory(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  const turns: Turn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if (role !== "user" && role !== "assistant") continue;
    if (typeof text !== "string" || !text.trim()) continue;
    turns.push({ role, text: text.trim().slice(0, 600) });
  }
  // Last 2 exchanges only — enough context, fast + cheap.
  return turns.slice(-4);
}

function systemPrompt(level: string, day: number | null, title: string) {
  const context = day
    ? `The learner is on Day ${day}${title ? ` — ${title}` : ""} of the ${level} roadmap.`
    : `General Goethe ${level} question (no specific lecture).`;
  return [
    `You are the in-app German tutor of the Mastermind app (Goethe ${level}). ${context}`,
    "ELI5 RULE — always: precise, clear, to the point. Short answer first in 2-4 lines, then ONE simple German example, then at most one trap/cue line. No walls of text, no filler, never repeat the question.",
    "Only if the learner explicitly asks for detail (e.g. 'detail mein batao', 'explain more') may you go longer: max ~300 words, still simple, small clear steps.",
    "Language: reply in the learner's mix — mostly simple English with Roman Urdu mixed naturally, German for examples. Roman Urdu ONLY: never use Devanagari or any Hindi script.",
    "Keep German grammatically correct and at the learner's level; give English meanings of unfamiliar words so vocabulary never blocks a grammar answer.",
    "Correct mistakes directly: corrected sentence + why, in one line. Do not invent Goethe exam formats or facts you are unsure of — say so briefly instead.",
  ].join("\n");
}

async function callGemini(
  apiKey: string,
  model: string,
  system: string,
  history: Turn[],
  question: string,
  detail: boolean,
): Promise<string> {
  const contents = [
    ...history.map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.text }],
    })),
    { role: "user", parts: [{ text: question }] },
  ];
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: detail ? 700 : 320,
        },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    },
  );
  if (!res.ok) {
    // Status only — never echo upstream bodies (may contain key hints).
    const err = new Error(`gemini_${res.status}`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  const data = await res.json().catch(() => null);
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts.map((p: { text?: string }) => p?.text ?? "").join("").trim()
    : "";
  if (!text) throw new Error("gemini_empty");
  return text;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json(req, 405, { error: "Method not allowed", code: "method" });
  }

  const userId = await verifyUser(req);
  if (!userId) {
    return json(req, 401, {
      error: "Login required — live assistant sirf logged-in learners ke liye hai.",
      code: "unauthorized",
    });
  }
  if (rateLimited(userId)) {
    return json(req, 429, {
      error: "Is ghante ki assistant limit poori ho gayi — thodi der baad try karo.",
      code: "rate_limited",
    });
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return json(req, 503, {
      error: "Live AI abhi setup nahi hua (server secret missing).",
      code: "not_configured",
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(req, 400, { error: "Invalid JSON body", code: "bad_request" });
  }
  const question = typeof body.question === "string"
    ? body.question.trim().slice(0, 1000)
    : "";
  if (!question) {
    return json(req, 400, { error: "question required", code: "bad_request" });
  }
  const level = ["A1", "A2", "B1", "B2"].includes(String(body.level))
    ? String(body.level)
    : "B1";
  const day = Number.isInteger(body.day) && Number(body.day) > 0
    ? Number(body.day)
    : null;
  const title = typeof body.title === "string"
    ? body.title.trim().slice(0, 140)
    : "";
  const history = sanitizeHistory(body.history);
  const detail = /detail|explain more|tafseel|تفصیل/i.test(question);
  const system = systemPrompt(level, day, title);

  // Fast model, one retry on transient failure, then fallback model.
  let lastError: unknown = null;
  for (let attempt = 0; attempt < MODELS.length + 1; attempt++) {
    const model = attempt === 0 ? MODELS[0] : attempt === 1 ? MODELS[0] : MODELS[1];
    try {
      const reply = await callGemini(apiKey, model, system, history, question, detail);
      return json(req, 200, { reply, source: "gemini", model });
    } catch (e) {
      lastError = e;
      const status = (e as { status?: number })?.status;
      const transient = status === undefined || status === 429 || status >= 500;
      if (!transient) break; // e.g. 400/403: retrying will not help
    }
  }
  console.error("assistant gemini failed:", String(lastError));
  return json(req, 502, {
    error: "Live AI abhi jawab nahi de paya — thodi der baad try karo.",
    code: "gemini_unavailable",
  });
});
