// Drives the profile scorer, the contact form and every page in Chromium and WebKit.
import { chromium, webkit } from "playwright";

const URL_ = process.env.SHIPSITE_URL;
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? webkit : chromium;
if (!URL_) { console.error("SHIPSITE_URL missing"); process.exit(1); }

const PROFILE = `Senior Product Manager
I lead product teams that ship data tools for operations teams.

Experience
Senior Product Manager, Northwind Logistics (2021-2025). Led a team of 8 designers and engineers; shipped a route-planning dashboard used by 400 dispatchers each day; ran sprint planning, roadmaps and stakeholder interviews; grew weekly active use 3x in a year.
Product Manager, Cobalt Health (2017-2021). Owned the patient scheduling app; wrote SQL to size opportunities; ran A/B tests with the data science team; launched in 3 markets.

Skills: product roadmapping, SQL, A/B testing, agile delivery, user research, dashboards, Tableau, stakeholder management
Education: BSc Computer Science, University of Leeds`;

const JOB = `Senior Product Manager, Analytics Platform
We are looking for a senior product manager to own our analytics platform for enterprise customers. You will define the roadmap, partner with data science and engineering, run A/B tests, and present insights to executives. Requirements: 5+ years in product management, strong SQL, experience with dashboards and APIs, agile delivery, excellent stakeholder communication. Nice to have: Tableau, machine learning.`;

const controls = [], consoleErrors = [], failedRequests = [], overflow = [];
let allOk = true;
const ok = (name, pass, detail) => { controls.push({ name, ok: !!pass, detail: String(detail).slice(0, 110) }); if (!pass) allOk = false; };
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function overflowCheck(page, where) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (w[0] > w[1] + 1) overflow.push(`${where} ${w[0]}>${w[1]}`);
}

async function runTool(page, label) {
  const root = page.locator('[data-capability="profile-scorer"]');
  const profile = page.locator('[data-tool-input="profile"]');
  const job = page.locator('[data-tool-input="job"]');
  const run = page.locator(".scorer-run");
  await expect(profile, "profile field");
  // Not ready: the primary is dimmed and a press points at the first empty field.
  await run.click({ force: true });
  await page.waitForTimeout(150);
  ok(`${label} not-ready press points at profile`, await profile.getAttribute("aria-invalid") === "true", "aria-invalid on profile");
  await profile.fill(PROFILE);
  await job.fill(JOB);
  await expect((await run.getAttribute("aria-disabled")) !== "true", "run stays aria-disabled with both inputs");
  await run.click();
  await page.locator("#profile-scorer[data-state='success'], #profile-scorer[data-state='result']").waitFor({ timeout: 15000 });
  const chips = await page.locator("#scorer-result .scorer-chips li").count();
  const matched = await page.locator("#scorer-result .scorer-chips li.chip-matched").count();
  const scoreText = await page.locator("#scorer-result .scorer-score-num").innerText();
  const score = parseInt(scoreText.replace(/[^\d]/g, ""), 10);
  ok(`${label} score shown`, Number.isFinite(score) && score > 0 && score < 100 && chips >= 5, `score ${score}, ${chips} keywords`);
  // Independent check: score = round(100 * matched / total), chips are the missing keywords.
  const recomputed = Math.round((100 * (chips - matched)) / chips);
  ok(`${label} score recomputed from chips`, Math.abs(recomputed - score) <= 1, `${recomputed} vs ${score}`);
  const ed = page.locator("#scorer-result .scorer-edit, #scorer-result [data-edit]");
  const edits = await page.locator("#scorer-result button").count();
  ok(`${label} copy buttons present`, edits >= 3, `${edits} buttons`);
  const missing = await page.locator("#scorer-result").innerText();
  ok(`${label} lists missing keywords`, /machine learning|API|enterprise/i.test(missing), "names a missing keyword");
  // Copy the first suggested rewrite.
  const first = page.locator("#scorer-result button").first();
  const before = (await first.innerText()).trim();
  await first.click();
  await page.waitForTimeout(200);
  const after = (await first.innerText()).trim();
  ok(`${label} copy answers`, after !== before, after);
  void ed;
  // Clear returns the tool to its empty state.
  await page.locator(".scorer-clear").click();
  await page.waitForTimeout(150);
  ok(`${label} clear`, (await profile.inputValue()) === "" && (await job.inputValue()) === "" && (await page.locator("#scorer-result").count()) === 0, "inputs empty, result gone");
  // Example fills both fields.
  await page.locator(".scorer-example").click();
  await page.waitForTimeout(150);
  const ex = (await profile.inputValue()).length + (await job.inputValue()).length;
  ok(`${label} example fills`, ex > 200, `${ex} chars`);
  // A job with no keywords gives an honest error, not a score.
  await job.fill("We want someone great. Apply now. Thank you very much.");
  await run.click();
  await page.waitForTimeout(900);
  const st = await root.getAttribute("data-state");
  ok(`${label} keyword-less job is refused`, st === "error" && (await page.locator("#scorer-result").innerText()).trim().length > 10, `state ${st}`);
  // Too-short profile.
  await profile.fill("PM");
  await run.click({ force: true });
  await page.waitForTimeout(150);
  ok(`${label} short profile flagged beside field`, await profile.getAttribute("aria-invalid") === "true", "aria-invalid on profile");
}

async function contact(page) {
  await page.goto(URL_ + "/contact/", { waitUntil: "networkidle" });
  const form = page.locator("form[data-shipsite-contact]");
  await expect((await form.count()) === 1, "contact form");
  const status = page.locator("[data-shipsite-status]");
  await form.locator("textarea[name='message']").fill("Test message from the site's own live check: is the score per keyword or per section?");
  await form.locator("button[type='submit']").click();
  await status.filter({ hasText: /./ }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  const text = (await status.innerText()).trim();
  ok("contact form stored", /received|sent|stored|thank|we'll|get back|message/i.test(text) && !/fail|error|try again/i.test(text), text);
}

async function pagesWalk(page, where) {
  for (const p of ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refund/", "/cookies/"]) {
    const res = await page.goto(URL_ + p, { waitUntil: "load" });
    expect(res && res.status() === 200, `${p} status ${res && res.status()}`);
    await page.waitForTimeout(250);
    await overflowCheck(page, `${where}${p}`);
    const h1 = await page.locator("h1").count();
    if (h1 !== 1) { ok(`${where} one h1 ${p}`, false, `${h1} h1s`); }
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
    ok(`${where} images load ${p}`, broken.length === 0, broken.join(",") || "ok");
  }
}

async function main() {
  const browser = await BROWSER.launch();
  const perms = BROWSER === chromium ? ["clipboard-read", "clipboard-write"] : [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: perms });
  const page = await ctx.newPage();
  page.on("console", (m) => { const t = m.text(); if (m.type() === "error" && !/Report Only|report-only/.test(t)) consoleErrors.push(t.slice(0, 160)); });
  page.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 160)));
  page.on("requestfailed", (r) => { const u = new URL(r.url()); if (u.origin === new URL(URL_).origin && r.failure()?.errorText !== "net::ERR_ABORTED") failedRequests.push(`${r.method()} ${u.pathname}`); });
  page.on("response", (r) => { try { const u = new URL(r.url()); if (u.origin === new URL(URL_).origin && r.status() >= 400) failedRequests.push(`${r.status()} ${u.pathname}`); } catch {} });

  await page.goto(URL_ + "/", { waitUntil: "networkidle" });
  await runTool(page, "desktop");
  // The whole loop sits in the first screen at 1440x900.
  await page.goto(URL_ + "/", { waitUntil: "networkidle" });
  await page.locator('[data-tool-input="profile"]').fill(PROFILE);
  await page.locator('[data-tool-input="job"]').fill(JOB);
  await page.locator(".scorer-run").click();
  await page.locator("#profile-scorer[data-state='success'], #profile-scorer[data-state='result']").waitFor();
  const bottoms = await page.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().bottom) : -1; };
    return { profile: box('[data-tool-input="profile"]'), job: box('[data-tool-input="job"]'), run: box(".scorer-run"), result: box("#scorer-result") };
  });
  ok("desktop loop inside first screen", bottoms.run <= 900 && bottoms.result <= 900 && bottoms.job <= 900, JSON.stringify(bottoms));
  await page.screenshot({ path: ".cache/live-desktop.jpg", type: "jpeg", quality: 60 });
  // Pricing: the paid plans are not sold yet, so no checkout link may be live.
  await page.goto(URL_ + "/pricing/", { waitUntil: "networkidle" });
  const buy = await page.locator("[data-shipsite-checkout]:not([aria-disabled='true'])").count();
  ok("pricing sells nothing while sales are paused", buy === 0, `${buy} live checkout links`);
  await contact(page);
  await pagesWalk(page, "desktop ");

  // Phone, without WebGPU as on most phones.
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: perms });
  await mctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const m = await mctx.newPage();
  m.on("console", (msg) => { const t = msg.text(); if (msg.type() === "error" && !/Report Only|report-only/.test(t)) consoleErrors.push(t.slice(0, 160)); });
  m.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 160)));
  m.on("response", (r) => { try { const u = new URL(r.url()); if (u.origin === new URL(URL_).origin && r.status() >= 400) failedRequests.push(`${r.status()} ${u.pathname}`); } catch {} });
  await m.goto(URL_ + "/", { waitUntil: "networkidle" });
  const start = await m.evaluate(() => { const e = document.querySelector(".scorer-run"); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width) }; });
  ok("phone start button on first screen", start.bottom <= 844 && start.w >= 160, JSON.stringify(start));
  await runTool(m, "phone");
  const menu = m.locator("header button").first();
  if (await menu.count()) {
    await menu.click();
    await m.waitForTimeout(200);
    const shown = await m.locator("header a").count();
    await menu.click();
    ok("phone menu opens with links", shown >= 2, `${shown} links`);
  }
  await pagesWalk(m, "phone ");
  await m.screenshot({ path: ".cache/live-phone.jpg", type: "jpeg", quality: 60 });

  await browser.close();
  const out = { controls, consoleErrors, failedRequests, overflow };
  console.log("VERIFY_LIVE " + JSON.stringify(ok && consoleErrors.length === 0 && failedRequests.length === 0 && overflow.length === 0 ? out : out));
  process.exit(allOk && consoleErrors.length === 0 && failedRequests.length === 0 && overflow.length === 0 ? 0 : 1);
}
main().catch((e) => { console.log("VERIFY_LIVE " + JSON.stringify({ controls, error: String(e).slice(0, 300), consoleErrors, failedRequests, overflow })); process.exit(1); });
