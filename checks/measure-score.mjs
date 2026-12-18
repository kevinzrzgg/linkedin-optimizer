// Recomputes the profile score independently of the engine for several inputs.
import ts from "typescript";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

mkdirSync(".cache", { recursive: true });
const src = readFileSync("lib/scorer.ts", "utf8");
writeFileSync(".cache/scorer.mjs", ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { scoreProfile } = await import(pathToFileURL(process.cwd() + "/.cache/scorer.mjs").href);

const profile = `Senior Product Manager
Product leader for operations software.

Experience
Senior Product Manager, Northwind (2021-2025). Shipped a route-planning dashboard for 400 dispatchers; ran sprint planning and stakeholder interviews.
Product Manager, Cobalt Health (2017-2021). Owned patient scheduling; wrote SQL to size opportunities; ran A/B tests.

Skills: roadmapping, SQL, agile delivery, Tableau, user research`;
const jobs = [
  "Senior Product Manager, Analytics Platform. Requirements: 5+ years in product management, strong SQL, A/B testing, dashboards, APIs, Tableau, machine learning, stakeholder communication, agile delivery.",
  "Product Manager, Mobile. Requirements: Kotlin, Swift, App Store launch, push notifications, product analytics, OKRs, design sprints.",
  "Growth PM. Requirements: SEO, lifecycle email, conversion funnels, paid acquisition, SQL, experimentation.",
];
const lines = [];
let pass = true;
for (const [i, job] of jobs.entries()) {
  const r = scoreProfile(profile, job);
  const kws = r.keywords ?? [];
  const matched = kws.filter((k) => k.found === true).length;
  const total = kws.length;
  const expect = total ? Math.round((100 * matched) / total) : 0;
  // Job 2 shares no keyword with this profile: its honest score is 0.
  const honest = i === 1 ? r.score === 0 : r.score > 0 && r.score < 100;
  const good = total >= 5 && Number.isFinite(r.score) && Math.abs(r.score - expect) <= 1 && honest;
  const kwGood = kws.some((k) => /kotlin|seo|machine learning|push|inventory|tableau/i.test(k.text ?? k.keyword ?? "")) && !kws.some((k) => /^(and|the|with|you|our|of|in)$/i.test(k.text ?? k.keyword ?? ""));
  if (!good || !kwGood) pass = false;
  lines.push(`MEASURE ${JSON.stringify({ name: `job ${i + 1} score ${r.score}`, ok: good && kwGood, value: r.score, unit: "/100", detail: `${matched} of ${total} keywords; recomputed ${expect}; stop words absent ${kwGood}` })}`);
}
const edge = scoreProfile("x", jobs[0]);
const edgeOk = "error" in edge && edge.error === "profile-too-short";
const nk = scoreProfile(profile, "Someone great. Apply today. Thanks a lot for reading.");
const nkOk = "error" in nk && nk.error === "no-keywords";
if (!edgeOk || !nkOk) pass = false;
lines.push(`MEASURE ${JSON.stringify({ name: "short profile and keyword-less job refused", ok: edgeOk && nkOk, value: [edge.error ?? "none", nk.error ?? "none"].join(","), unit: "code", detail: "expected profile-too-short,no-keywords" })}`);
console.log(lines.join("\n"));
process.exit(pass ? 0 : 1);
