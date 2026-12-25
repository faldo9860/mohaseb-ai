// Strucon — Edge Function وسيطة للذكاء الاصطناعي (نسخة سريعة 2026-12-25)
// ------------------------------------------------------------
// المشكلة القديمة: محاولات متسلسلة كتير، كل واحدة لحد 25 ثانية،
// وmax_tokens كبير (4096) مع موديلات reasoning بترجع محتوى فاضي،
// فالطلب كان بياخد دقيقتين ويرجع «ما رجعش رد».
// النسخة دي:
//  1) موديلات سريعة الأول، وtimeout قصير لكل محاولة، وسقف زمني إجمالي.
//  2) نص: SambaNova الأول مع تدوير على أكتر من موديل (كل موديل له
//     حد يومي لوحده في الخطة المجانية)، وبعده OpenRouter المجاني.
//  3) صور: موديلات رؤية سريعة على OpenRouter بس.
//  4) reasoning مستبعد وmax_tokens محدود، فالرد بييجي محتوى على طول.
//  5) موديلات مجانية بس، والمفاتيح Secrets على Supabase بس.
//  6) لو فيه Secret اسمه GEMINI_API_KEY، Gemini بيبقى الأول
//     (نص وصور) والباقي بديل لو وقع أو خلص حده المجاني.

import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// SambaNova (نص بس) — الأسرع والأقوى في العربي الأول.
// الحد المجاني لكل موديل لوحده، فالتدوير بيطوّل عمر اليوم.
const SAMBANOVA_MODELS = [
  "Meta-Llama-3.3-70B-Instruct",
  "DeepSeek-V3.1",
  "gemma-4-31B-it",
];

// OpenRouter مجاني — نص سريع الأول (Lightning/Gemma A4B)،
// من غير موديلات reasoning اللي بترجع محتوى فاضي.
const OPENROUTER_TEXT_MODELS = [
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-26b-a4b-it:free",
  "particle-ai/particle-1:free",
  "openrouter/free",
];

// OpenRouter مجاني — رؤية سريعة الأول.
const OPENROUTER_VISION_MODELS = [
  "google/gemma-4-26b-a4b-it:free",
  "particle-ai/particle-1:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
];

// Gemini (لو المفتاح موجود) — Flash-Lite الأسرع الأول
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

const MAX_BODY_BYTES = 15 * 1024 * 1024;
const MAX_MESSAGES = 20;
const MAX_TOKENS_CAP = 2600; // الاستخراج JSON قصير؛ 4096 كان بيبطّأ ويفرّغ الرد
const ATTEMPT_TIMEOUT_MS = 14000; // لكل محاولة نص
const VISION_TIMEOUT_MS = 45000; // لكل محاولة صورة
const TOTAL_DEADLINE_MS = 55000; // سقف الطلب كله

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function fail(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function cleanMessages(
  raw: unknown,
): { role: string; content: string | ContentPart[] }[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const out: { role: string; content: string | ContentPart[] }[] = [];
  for (const m of raw) {
    const role = (m as { role?: unknown })?.role;
    if (role !== "user" && role !== "system" && role !== "assistant") {
      return null;
    }
    const content = (m as { content?: unknown })?.content;
    if (typeof content === "string") {
      if (!content.trim()) return null;
      out.push({ role, content });
      continue;
    }
    if (!Array.isArray(content) || content.length === 0 || content.length > 8) {
      return null;
    }
    const parts: ContentPart[] = [];
    for (const p of content) {
      const type = (p as { type?: unknown })?.type;
      if (type === "text" && typeof (p as { text?: unknown }).text === "string") {
        parts.push({ type: "text", text: (p as { text: string }).text });
      } else if (
        type === "image_url" &&
        typeof (p as { image_url?: { url?: unknown } }).image_url?.url ===
          "string" &&
        ((p as { image_url: { url: string } }).image_url.url.startsWith(
          "data:image/",
        ) ||
          (p as { image_url: { url: string } }).image_url.url.startsWith(
            "data:application/pdf",
        ) ||
          (p as { image_url: { url: string } }).image_url.url.startsWith(
            "https://",
          ))
      ) {
        parts.push({
          type: "image_url",
          image_url: { url: (p as { image_url: { url: string } }).image_url.url },
        });
      } else {
        return null;
      }
    }
    out.push({ role, content: parts });
  }
  return out;
}

function hasImage(
  messages: { role: string; content: string | ContentPart[] }[],
): boolean {
  return messages.some((m) =>
    Array.isArray(m.content) && m.content.some((p) => p.type === "image_url")
  );
}

type Attempt = {
  provider: "sambanova" | "openrouter";
  model: string;
  url: string;
  key: string;
  timeoutMs: number;
};

async function tryAttempt(
  a: Attempt,
  messages: { role: string; content: string | ContentPart[] }[],
  temperature: number,
  maxTokens: number,
  wantJson: boolean,
): Promise<{ text?: string; status: number; message: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), a.timeoutMs);
  try {
    const body: Record<string, unknown> = {
      model: a.model,
      messages,
      temperature,
      max_tokens: maxTokens,
    };
    if (a.provider === "openrouter") {
      // من غير تفكير داخلي: بياكل التوكنز وبيرجع محتوى فاضي
      body.reasoning = { exclude: true, effort: "low" };
      body.provider = { sort: "throughput" };
    }
    if (wantJson && a.provider === "sambanova") {
      body.response_format = { type: "json_object" };
    }
    const headers: Record<string, string> = {
      "Authorization": `Bearer ${a.key}`,
      "Content-Type": "application/json",
    };
    if (a.provider === "openrouter") {
      headers["HTTP-Referer"] = "https://faldo9860.github.io/mohaseb-ai/";
      headers["X-Title"] = "Strucon";
    }
    const res = await fetch(a.url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        status: res.status,
        message: typeof data?.error?.message === "string"
          ? data.error.message
          : "",
      };
    }
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === "string"
      ? content
      : Array.isArray(content)
      ? content.map((p: { text?: string }) => p?.text || "").join("")
      : "";
    if (text.trim()) return { text: text.trim(), status: 200, message: "" };
    return { status: 502, message: "الذكاء الاصطناعي ما رجعش رد." };
  } catch (e) {
    const aborted = (e as { name?: string })?.name === "AbortError";
    return {
      status: aborted ? 504 : 502,
      message: aborted ? "الموديل اتأخر." : "مش عارف أوصل لخدمة الذكاء الاصطناعي.",
    };
  } finally {
    clearTimeout(timer);
  }
}


async function tryGemini(
  model: string,
  key: string,
  messages: { role: string; content: string | ContentPart[] }[],
  temperature: number,
  maxTokens: number,
  wantJson: boolean,
  timeoutMs: number,
): Promise<{ text?: string; status: number; message: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const parts: Record<string, unknown>[] = [];
    for (const m of messages) {
      if (typeof m.content === "string") {
        parts.push({ text: m.content });
        continue;
      }
      for (const part of m.content) {
        if (part.type === "text") {
          parts.push({ text: part.text });
        } else if (part.image_url.url.startsWith("data:")) {
          const mm = /^data:([^;]+);base64,(.*)$/.exec(part.image_url.url);
          if (mm) parts.push({ inline_data: { mime_type: mm[1], data: mm[2] } });
        } else {
          // رابط موقّع من Supabase Storage: نجيب الصورة ونبعتها inline
          const img = await fetch(part.image_url.url, { signal: ctrl.signal });
          if (!img.ok) return { status: 502, message: "مش عارف أجيب الصورة." };
          const buf = new Uint8Array(await img.arrayBuffer());
          let bin = "";
          for (let i = 0; i < buf.length; i += 32768) {
            bin += String.fromCharCode(...buf.subarray(i, i + 32768));
          }
          parts.push({
            inline_data: {
              mime_type: img.headers.get("content-type") || "image/jpeg",
              data: btoa(bin),
            },
          });
        }
      }
    }
    const generationConfig: Record<string, unknown> = {
      temperature,
      maxOutputTokens: maxTokens,
    };
    if (wantJson) generationConfig.responseMimeType = "application/json";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
        signal: ctrl.signal,
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        status: res.status,
        message: typeof data?.error?.message === "string" ? data.error.message : "",
      };
    }
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((x: { text?: string }) => x.text || "").join("").trim();
    if (text) return { text, status: 200, message: "" };
    return { status: 502, message: "الذكاء الاصطناعي ما رجعش رد." };
  } catch (e) {
    const aborted = (e as { name?: string })?.name === "AbortError";
    return {
      status: aborted ? 504 : 502,
      message: aborted ? "الموديل اتأخر." : "مش عارف أوصل لخدمة الذكاء الاصطناعي.",
    };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "method_not_allowed", "POST بس.");

  // 1) التحقق من هوية المستخدم بنفسنا (Verify JWT مقفول على المنصة)
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) {
    return fail(401, "unauthorized", "سجل دخول الأول عشان تستخدم المحاسب.");
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!supabaseUrl || !anonKey) {
    return fail(500, "server_misconfigured", "إعدادات السيرفر ناقصة.");
  }
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
  if (userError || !userData?.user) {
    return fail(401, "unauthorized", "جلسة الدخول خلصت، سجل دخول تاني.");
  }

  // 2) المفاتيح من الـSecrets (عمرها ما بتتلوج ولا بتترجع)
  const geminiKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();
  const sambaKey = (Deno.env.get("SAMBANOVA_API_KEY") || "").trim();
  const openRouterKey = (Deno.env.get("OPENROUTER_API_KEY") || "").trim();
  if (!geminiKey && !sambaKey && !openRouterKey) {
    return fail(
      500,
      "ai_not_configured",
      "الذكاء الاصطناعي لسه ما اتظبطش على السيرفر.",
    );
  }

  // 3) قراءة الطلب
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return fail(413, "payload_too_large", "الملف كبير زيادة، صغّر الصورة وجرب تاني.");
  }
  let payload: {
    messages?: unknown;
    temperature?: unknown;
    max_tokens?: unknown;
    json?: unknown;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return fail(400, "bad_json", "الطلب مش مفهوم.");
  }
  const messages = cleanMessages(payload.messages);
  if (!messages) return fail(400, "bad_messages", "الرسائل مش مظبوطة.");

  const temperature = typeof payload.temperature === "number"
    ? Math.min(1, Math.max(0, payload.temperature))
    : 0.1;
  const maxTokens = typeof payload.max_tokens === "number"
    ? Math.min(MAX_TOKENS_CAP, Math.max(64, Math.floor(payload.max_tokens)))
    : 1200;
  const wantJson = payload.json === true;
  const vision = hasImage(messages);

  // 4) خطة المحاولات: سريع الأول، وعدد محدود
  const attempts: Attempt[] = [];
  if (vision) {
    if (openRouterKey) {
      for (const model of OPENROUTER_VISION_MODELS) {
        attempts.push({
          provider: "openrouter",
          model,
          url: "https://openrouter.ai/api/v1/chat/completions",
          key: openRouterKey,
          timeoutMs: VISION_TIMEOUT_MS,
        });
      }
    }
  } else {
    if (sambaKey) {
      for (const model of SAMBANOVA_MODELS) {
        attempts.push({
          provider: "sambanova",
          model,
          url: "https://api.sambanova.ai/v1/chat/completions",
          key: sambaKey,
          timeoutMs: ATTEMPT_TIMEOUT_MS,
        });
      }
    }
    if (openRouterKey) {
      for (const model of OPENROUTER_TEXT_MODELS) {
        attempts.push({
          provider: "openrouter",
          model,
          url: "https://openrouter.ai/api/v1/chat/completions",
          key: openRouterKey,
          timeoutMs: ATTEMPT_TIMEOUT_MS,
        });
      }
    }
  }
  if (!attempts.length) {
    return fail(500, "ai_not_configured", "الذكاء الاصطناعي لسه ما اتظبطش على السيرفر.");
  }

  const started = Date.now();
  if (geminiKey) {
    for (const model of GEMINI_MODELS) {
      if (Date.now() - started > TOTAL_DEADLINE_MS) break;
      const r = await tryGemini(
        model, geminiKey, messages, temperature, maxTokens, wantJson,
        vision ? VISION_TIMEOUT_MS : ATTEMPT_TIMEOUT_MS,
      );
      if (r.text) {
        return json(200, {
          model,
          provider: "gemini",
          elapsed_ms: Date.now() - started,
          choices: [{ message: { role: "assistant", content: r.text } }],
        });
      }
      if (r.status === 401 || r.status === 403) break; // مفتاح مرفوض: للبديل على طول
    }
  }
  let lastStatus = 502;
  let lastMessage = "";
  let sawRateLimit = false;
  for (const a of attempts) {
    if (Date.now() - started > TOTAL_DEADLINE_MS) break;
    const r = await tryAttempt(a, messages, temperature, maxTokens, wantJson);
    if (r.text) {
      return json(200, {
        model: a.model,
        provider: a.provider,
        elapsed_ms: Date.now() - started,
        choices: [{ message: { role: "assistant", content: r.text } }],
      });
    }
    lastStatus = r.status;
    lastMessage = r.message;
    if (r.status === 429) sawRateLimit = true;
    // 401/403 من مزود: المفتاح مرفوض، كمّل على المزود التاني بس
    // (المحاولات اللي بعدها لنفس المزود هتفشل بنفس الشكل)
    if (r.status === 401 || r.status === 403) {
      const idx = attempts.indexOf(a);
      for (let i = attempts.length - 1; i > idx; i--) {
        if (attempts[i].provider === a.provider) attempts.splice(i, 1);
      }
    }
  }

  if (sawRateLimit && lastStatus === 429) {
    return fail(
      429,
      "rate_limited",
      "خلص حد الاستخدام المجاني للذكاء الاصطناعي دلوقتي، جرب بعد شوية أو بكرة.",
    );
  }
  return fail(
    502,
    "ai_unavailable",
    lastMessage
      ? `خدمة الذكاء الاصطناعي رجعت خطأ: ${lastMessage}`
      : "خدمة الذكاء الاصطناعي مش متاحة دلوقتي، جرب تاني.",
  );
});
