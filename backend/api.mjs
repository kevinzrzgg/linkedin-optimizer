// Linkedin Optimizer's own API: scoring saves, the metered rewrite, Google
// sign-in, payments and the contact form (backend-contract.md).
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
const readJson = async (request) => {
  try { return await request.json(); } catch { return null; }
};
const sha256hex = async (text) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const randomId = () => crypto.randomUUID();
const cookieToken = (request) => {
  const m = /(?:^|;\s*)lo_session=([A-Za-z0-9_-]{20,})/.exec(request.headers.get("Cookie") ?? "");
  return m ? m[1] : null;
};
async function accountFor(env, request) {
  const token = cookieToken(request);
  if (!token || !env.DB) return null;
  const hash = await sha256hex(token);
  const row = await env.DB.prepare(
    "SELECT a.id, a.email, a.tier, a.period, a.rewrites_left, a.scores_left FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > datetime('now')"
  ).bind(hash).first();
  return row ?? null;
}
const FREE_LIMITS = { tier: "free", rewrites: 0, scores: 100, saved_scores: 5, period: null };
export function planFor(account) {
  if (!account || account.tier === "free") return { tier: "free", rewrites_left: 0, scores_left: account ? account.scores_left : 100, saved_scores_limit: 5 };
  return { tier: account.tier, period: account.period, rewrites_left: account.rewrites_left, scores_left: account.scores_left, saved_scores_limit: 50 };
}

async function handleRewrite(request, env) {
  const account = await accountFor(env, request);
  if (!account) return json({ error: "sign_in_required" }, 401);
  if (account.tier === "free") return json({ error: "plan_required", message: "Rewrites need a paid plan. Scoring stays free." }, 402);
  if (!(env.LLM_API_KEY)) return json({ error: "text_model_not_connected" }, 503);
  const idem = request.headers.get("Idempotency-Key");
  if (idem) {
    const prior = await env.DB.prepare("SELECT response_json FROM rewrite_receipts WHERE key = ? AND account_id = ?").bind(idem, account.id).first();
    if (prior) return json({ ...JSON.parse(prior.response_json), replayed: true });
  }
  const hour = new Date().toISOString().slice(0, 13);
  const usage = await env.DB.prepare(
    "INSERT INTO usage_counts(account_id, route, period, count) VALUES (?, 'rewrite', ?, 1) ON CONFLICT(account_id, route, period) DO UPDATE SET count = count +1 RETURNING count"
  ).bind(account.id, hour).first();
  if (usage.count > 20) return json({ error: "rate_limited", message: "20 rewrites per hour. Try again next hour." }, 429);
  if (account.rewrites_left <= 0) return json({ error: "allowance_exhausted", message: "No rewrites left on this plan this month." }, 429);
  const body = await readJson(request);
  const profile = String(body?.profile_text ?? "").trim();
  const job = String(body?.job_text ?? "").trim();
  if (profile.length < 20 || job.length < 20) return json({ error: "invalid_request", message: "profile_text and job_text are required (20+ characters each)." }, 400);
  const model = env.LLM_MODEL || "gemini-2.0-flash";
  const base = (env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, "");
  const prompt = `Rewrite this LinkedIn profile for the job posting. Keep every claim truthful to the profile; mirror the posting's keywords where they are true. Reply as JSON {"headline": string (max 220 chars), "summary": string (2-3 paragraphs), "experience_bullets": string[] (max 6), "skills_to_add": string[]}.\n\nPROFILE:\n${profile.slice(0, 12000)}\n\nJOB:\n${job.slice(0, 8000)}`;
  let out;
  try {
    const res = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } }),
    });
    if (!res.ok) return json({ error: "text_model_failed", status: res.status }, 502);
    const data = await res.json();
    out = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "null");
  } catch (e) {
    return json({ error: "text_model_failed", message: String(e?.message ?? e) }, 502);
  }
  if (!out || typeof out.headline !== "string" || typeof out.summary !== "string") return json({ error: "text_model_failed", message: "Malformed model answer" }, 502);
  const result = { headline: out.headline, summary: out.summary, experience_bullets: Array.isArray(out.experience_bullets) ? out.experience_bullets.slice(0, 6) : [], skills_to_add: Array.isArray(out.skills_to_add) ? out.skills_to_add.slice(0, 12) : [] };
  await env.DB.prepare("UPDATE accounts SET rewrites_left = MAX(0, rewrites_left - 1), updated_at = datetime('now') WHERE id = ?").bind(account.id).run();
  if (idem) await env.DB.prepare("INSERT OR IGNORE INTO rewrite_receipts(key, account_id, response_json) VALUES (?, ?, ?)").bind(idem, account.id, JSON.stringify(result)).run();
  return json({ ...result, rewrites_left: account.rewrites_left - 1 });
}

async function handleScores(request, env) {
  const account = await accountFor(env, request);
  if (!account) return json({ error: "sign_in_required" }, 401);
  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, score, result_json, created_at FROM saved_scores WHERE account_id = ? ORDER BY created_at DESC LIMIT 50").bind(account.id).all();
    return json({ scores: results.map((r) => ({ id: r.id, score: r.score, created_at: r.created_at, result: JSON.parse(r.result_json) })) });
  }
  const { count } = await env.DB.prepare("SELECT COUNT(*) AS count FROM saved_scores WHERE account_id = ?").bind(account.id).first();
  const limit = planFor(account).saved_scores_limit;
  if (count >= limit) return json({ error: `limit_${limit}_reached`, message: `Free accounts keep ${limit} saved scores. Delete one or upgrade.` }, 409);
  const body = await readJson(request);
  const profile = String(body?.profile_text ?? "");
  const job = String(body?.job_text ?? "");
  const score = Number(body?.score);
  if (!profile.trim() || !job.trim() || !Number.isFinite(score) || score < 0 || score > 100) return json({ error: "invalid_request" }, 400);
  const id = randomId();
  await env.DB.prepare("INSERT INTO saved_scores(id, account_id, score, profile_text, job_text, result_json) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, account.id, Math.round(score), profile.slice(0, 20000), job.slice(0, 20000), JSON.stringify(body.result ?? { score })).run();
  return json({ id, saved: true, saved_count: count + 1 }, 201);
}

async function handleAuth(request, env, url) {
  const path = url.pathname;
  const base = env.NEXT_PUBLIC_SITE_URL || url.origin;
  const ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  if (path === "/api/auth/config") return json({ sign_in_ready: ready, methods: ready ? ["google"] : [] });
  if (path === "/api/auth/google/start") {
    const script = request.headers.get("Accept")?.includes("application/json") || request.headers.get("Sec-Fetch-Mode") === "cors" || url.searchParams.has("format") === false && request.headers.get("X-Requested-With");
    const wants = url.searchParams.get("format") === "json" || script;
    if (!ready) return wants
      ? json({ error: "google_auth_not_configured" }, 409)
      : Response.redirect(`${base}/?sign_in=google_auth_not_configured`, 302);
    const state = randomId() + "." + randomId();
    const redirect = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    redirect.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    redirect.searchParams.set("redirect_uri", `${base}/api/auth/google/callback`);
    redirect.searchParams.set("response_type", "code");
    redirect.searchParams.set("scope", "openid email profile");
    redirect.searchParams.set("state", state);
    const res = Response.redirect(redirect.toString(), 302);
    const headers = new Headers(res.headers);
    headers.append("Set-Cookie", `lo_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
    return new Response(res.body, { status: 302, headers });
  }
  if (path === "/api/auth/google/callback") {
    if (!ready) return Response.redirect(`${base}/?sign_in=google_auth_not_configured`, 302);
    const state = url.searchParams.get("state");
    const cookieState = /(?:^|;\s*)lo_state=([^;]+)/.exec(request.headers.get("Cookie") ?? "")?.[1];
    const code = url.searchParams.get("code");
    if (!code || !state || state !== cookieState) return Response.redirect(`${base}/?sign_in=state_mismatch`, 302);
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${base}/api/auth/google/callback`, grant_type: "authorization_code" }) });
      const tokens = await tokenRes.json();
      const info = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } })).json();
      if (!info.email) throw new Error("no email");
      await env.DB.prepare("INSERT INTO accounts(id, email, google_sub, tier, rewrites_left, scores_left) VALUES (?, ?, ?, 'free', 0, 100) ON CONFLICT(email) DO UPDATE SET google_sub = excluded.google_sub, updated_at = datetime('now')")
        .bind(randomId(), String(info.email).toLowerCase(), String(info.sub ?? "")).run();
      const acc = await env.DB.prepare("SELECT id FROM accounts WHERE email = ?").bind(String(info.email).toLowerCase()).first();
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      await env.DB.prepare("INSERT INTO sessions(token_hash, account_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))").bind(await sha256hex(token), acc.id).run();
      const headers = new Headers({ Location: `${base}/?sign_in=ok`, "Set-Cookie": `lo_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`, "Cache-Control": "no-store" });
      headers.append("Set-Cookie", "lo_state=; Path=/; HttpOnly; Secure; Max-Age=0");
      return new Response(null, { status: 302, headers });
    } catch (e) {
      return Response.redirect(`${base}/?sign_in=failed`, 302);
    }
  }
  const account = await accountFor(env, request);
  if (path === "/api/auth/me") return account ? json({ signed_in: true, email: account.email, tier: account.tier, plan: planFor(account) }) : json({ signed_in: false }, 401);
  if (path === "/api/auth/logout") {
    const token = cookieToken(request);
    if (token && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256hex(token)).run();
    return json({ ok: true }, 200, { "Set-Cookie": "lo_session=; Path=/; HttpOnly; Secure; Max-Age=0" });
  }
  return json({ error: "not_found" }, 404);
}

async function handlePay(request, env, url) {
  const path = url.pathname;
  const base = env.NEXT_PUBLIC_SITE_URL || url.origin;
  const preview = env.SHIPSITE_ENVIRONMENT === "preview";
  const merchant = preview ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const key = preview ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  const selling = env.SHIPSITE_PUBLIC_SALES === "true" && merchant && key;
  if (path === "/api/pay/status") return json({ ready: selling, keysBound: Boolean(merchant && key), mode: preview ? "test" : "live", project: env.SHIPSITE_PROJECT_ID ?? null, products: [] });
  if (path === "/api/pay/plan") {
    const account = await accountFor(env, request);
    return json({ plan: planFor(account), selling, project: env.SHIPSITE_PROJECT_ID ?? null });
  }
  if (path === "/api/pay/webhook") {
    if (!env.DB) return json({ error: "payment_not_connected" }, 503);
    const secret = env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) return json({ error: "payment_not_connected" }, 503);
    const signature = request.headers.get("X-Waffo-Signature") ?? request.headers.get("X-Signature") ?? "";
    const raw = await request.text();
    const expected = (await sha256Hmac(secret, raw)).toLowerCase();
    if (!signature || !timingSafeEqual(signature.toLowerCase(), expected)) return json({ error: "invalid_signature" }, 400);
    const event = JSON.parse(raw);
    const sub = event.data?.subscription ?? event.data ?? {};
    const id = String(event.id ?? sub.id ?? randomId());
    const kind = String(event.type ?? event.event ?? "");
    const tier = sub.metadata?.shipsite_tier_id ?? sub.plan?.metadata?.shipsite_tier_id ?? "";
    const amount = Number(event.data?.amount ?? sub.amount ?? 0) / 100;
    if (/purchase|paid|activated|renewed/i.test(kind) && sub.customer_id) {
      const account = await env.DB.prepare("SELECT id FROM accounts WHERE customer_id = ?").bind(String(sub.customer_id)).first();
      if (account) {
        const grants = { pro_monthly: ["pro", "monthly", 40], pro_yearly: ["pro", "yearly", 40], rewrite_pack_10: ["pack", "one_off", 10] }[tier];
        if (grants) await env.DB.prepare("UPDATE accounts SET tier = ?, period = ?, rewrites_left = rewrites_left + ?, updated_at = datetime('now') WHERE id = ?").bind(grants[0], grants[1], grants[2], account.id).run();
        await env.DB.prepare("INSERT OR IGNORE INTO orders(id, account_id, tier, period, amount_usd, currency, status) VALUES (?, ?, ?, ?, ?, 'USD', 'granted')").bind(`evt_${id}`, account.id, tier, String(sub.period ?? ""), amount).run();
        recordPurchase(env, { tier, amount_usd: amount, kind: "purchase" });
      }
    }
    if (/refund/i.test(kind)) recordPurchase(env, { tier, amount_usd: amount, kind: "refund" });
    return json({ ok: true });
  }
  if (!selling) return json({ error: "payment_not_connected", message: "Plans are not on sale yet." }, 503);
  if (path === "/api/pay/checkout") {
    const account = await accountFor(env, request);
    if (!account) return json({ error: "sign_in_required" }, 402);
    const tier = url.searchParams.get("plan") ?? "";
    const offer = url.searchParams.get("offer") ?? "";
    const rewrites = Number(url.searchParams.get("rewrites") ?? 1) || 1;
    const prices = env.WAFFO_PRICE_IDS ? JSON.parse(env.WAFFO_PRICE_IDS) : {};
    const priceId = prices[`${tier}:${offer || "default"}`];
    if (!priceId) return json({ error: "unknown_plan" }, 400);
    const orderId = randomId();
    const amount = Number(env.WAFFO_PRICE_AMOUNTS ? JSON.parse(env.WAFFO_PRICE_AMOUNTS)[tier] : 0);
    await env.DB.prepare("INSERT INTO orders(id, account_id, tier, period, amount_usd, currency) VALUES (?, ?, ?, ?, ?, 'USD')").bind(orderId, account.id, tier, offer === "monthly" ? "monthly" : "yearly", amount).run();
    const res = await waffo(env, "POST", "/checkouts", { price_id: priceId, quantity: rewrites, success_url: `${base}/api/pay/return?order=${orderId}`, cancel_url: `${base}/pricing/?checkout=cancelled`, metadata: { order_id: orderId, shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "", shipsite_tier_id: tier, account_id: account.id } });
    if (!res.ok) return json({ error: "checkout_failed", status: res.status }, 502);
    const data = res.data ?? res;
    const urlOut = data.url ?? data.checkout_url ?? data.data?.url;
    if (!urlOut) return json({ error: "checkout_failed" }, 502);
    return json({ url: urlOut, order_id: orderId });
  }
  if (path === "/api/pay/return") {
    const orderId = url.searchParams.get("order");
    const headers = { Location: `${base}/pricing/?checkout=pending`, "Cache-Control": "no-store" };
    if (!orderId || !env.DB) return new Response(null, { status: 302, headers });
    const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
    if (order) {
      const res = await waffo(env, "GET", `/checkouts/${encodeURIComponent(order.provider_ref || orderId)}`);
      const paid = res.ok && /paid|completed|active|settled/i.test(String(res.data?.status ?? res.data?.data?.status ?? ""));
      if (paid) await grantOrder(env, order, res.data?.data ?? res.data);
    }
    return new Response(null, { status: 302, headers: { ...headers, Location: `${base}/pricing/?checkout=${order && order.status === "granted" ? "ok" : "pending"}` } });
  }
  if (path === "/api/pay/portal") {
    const account = await accountFor(env, request);
    if (!account) return json({ error: "sign_in_required" }, 401);
    const res = await waffo(env, "POST", "/portal/sessions", { customer_id: account.customer_id });
    return res.ok ? json({ url: res.data?.url ?? res.data?.portal_url }) : json({ error: "portal_failed" }, 502);
  }
  return json({ error: "not_found" }, 404);
}
async function grantOrder(env, order, checkout) {
  const customerId = String(checkout.customer_id ?? checkout.customer ?? "");
  const grants = { pro_monthly: ["pro", "monthly", 40], pro_yearly: ["pro", "yearly", 40], rewrite_pack_10: ["pack", "one_off", 10] }[order.tier];
  if (!grants) return;
  const done = await env.DB.prepare("UPDATE orders SET status = 'granted', provider_ref = ? WHERE id = ? AND status = 'pending' RETURNING id").bind(String(checkout.id ?? ""), order.id).first();
  if (!done) return;
  await env.DB.prepare("UPDATE accounts SET tier = ?, period = ?, rewrites_left = rewrites_left + ?, customer_id = COALESCE(?, customer_id), updated_at = datetime('now') WHERE id = ?")
    .bind(grants[0], grants[1], grants[2], customerId, order.account_id).run();
  recordPurchase(env, { tier: order.tier, amount_usd: order.amount_usd, kind: "purchase" });
}
function recordPurchase(env, { tier, amount_usd, kind }) {
  try { env.SHIPSITE_ANALYTICS?.writeDataPoint({ blobs: [kind === "purchase" ? "shipsite_purchase" : "shipsite_refund", env.SHIPSITE_PROJECT_ID ?? "", tier], doubles: [amount_usd], indexes: [] }); } catch { /* analytics is optional */ }
}
async function waffo(env, method, path, body) {
  const preview = env.SHIPSITE_ENVIRONMENT === "preview";
  const key = preview ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  const res = await fetch(`https://api.waffo.ai/v1${path}`, { method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch { /* no body */ }
  return { ok: res.ok, status: res.status, data };
}
async function sha256Hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function handleContact(request, env) {
  if (!env.DB) return json({ error: "not_connected" }, 503);
  const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";
  const ipHash = await sha256hex(`${ip}:${(env.SHIPSITE_PROJECT_ID ?? "")}`);
  const hour = new Date().toISOString().slice(0, 13);
  const row = await env.DB.prepare(
    "INSERT INTO usage_counts(account_id, route, period, count) VALUES (?, 'contact', ?, 1) ON CONFLICT(account_id, route, period) DO UPDATE SET count = count + 1 RETURNING count"
  ).bind(ipHash, hour).first();
  if (row.count > 5) return json({ error: "rate_limited", message: "Too many messages this hour. Try again later." }, 429);
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  const email = String(body?.email ?? "").trim();
  const message = String(body?.message ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || message.length < 10) return json({ error: "invalid_request", message: "A valid email and a message of at least 10 characters are needed." }, 400);
  await env.DB.prepare("INSERT INTO contact_messages(id, email, message, ip_hash) VALUES (?, ?, ?, ?)").bind(randomId(), email.slice(0, 200), message.slice(0, 5000), ipHash).run();
  return json({ ok: true }, 201);
}

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body || typeof body.name !== "string") return json({ error: "invalid_request" }, 400);
  if (env.DB) {
    try {
      await env.DB.prepare("INSERT INTO shipsite_events(name, path, props, sid) VALUES (?, ?, ?, ?)")
        .bind(body.name.slice(0, 80), String(body.path ?? "").slice(0, 300) || null, JSON.stringify(body.props ?? {}).slice(0, 4000), body.sid ? String(body.sid).slice(0, 80) : null).run();
    } catch { /* never block a page on analytics */ }
  }
  return json({ ok: true }, 202);
}

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  const method = request.method;
  if (path === "/api/rewrite") return method === "POST" ? handleRewrite(request, env) : json({ error: "method_not_allowed" }, 405);
  if (path === "/api/scores") return handleScores(request, env);
  if (path.startsWith("/api/auth/")) return handleAuth(request, env, url);
  if (path.startsWith("/api/pay/")) return handlePay(request, env, url);
  if (path === "/api/_site/contact") return handleContact(request, env);
  if (path === "/api/_site/events") return handleEvents(request, env);
  return json({ error: "not_found" }, 404);
}
