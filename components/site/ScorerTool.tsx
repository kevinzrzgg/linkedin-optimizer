"use client";

import { useRef, useState, type ReactNode } from "react";
import { Fields, Field, PrimaryAction, ToolFrame } from "@/components/Layout";
import { scoreProfile, scoreBand, type ScoreResult, type ScoreError } from "@/lib/scorer";
import type { UiStrings } from "@/lib/ui-strings";

export const SAMPLE_PROFILE = `Senior Operations Manager | Supply chain, vendor management, process improvement

Operations manager with 9 years in distribution and 3PL, running a 40-person team across two sites. I cut vendor costs 12% and improved on-time delivery from 88% to 97%.

Operations Manager, Northline Logistics, 2018 to now
- Run inbound and outbound for 2 sites, 40 staff and 12 carriers
- Renegotiated 18 vendor contracts, saving $420k a year
- Led process improvement work that cut order errors by 31%

Supply chain, vendor management, process improvement, logistics, scheduling`;

export const SAMPLE_JOB = `Senior Operations Manager

We are hiring an operations lead for our distribution network.

What you will do
- Own the supply chain from inbound freight to last-mile delivery
- Manage vendor relationships and negotiate contracts
- Lead process improvement across two warehouses

What we need
- 5+ years in operations or logistics
- Experience with budget forecasting and vendor management
- Lean Six Sigma certification preferred`;

export function ScorerTool({ ui }: { ui: UiStrings }) {
  const [profile, setProfile] = useState("");
  const [job, setJob] = useState("");
  const [state, setState] = useState<"idle" | "working" | "success" | "result" | "error">("idle");
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const profileRef = useRef<HTMLTextAreaElement>(null);
  const jobRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = profile.trim().length >= 12 && job.trim().length >= 20;

  const run = () => {
    if (timer.current) clearTimeout(timer.current);
    if (profile.trim().length < 12) { setError(ui.addProfile); profileRef.current?.focus(); return; }
    if (job.trim().length < 20) { setError(ui.addJob); jobRef.current?.focus(); return; }
    setError(undefined); setResult(null); setNotice(undefined); setState("working");
    timer.current = setTimeout(() => {
      const out = scoreProfile(profile, job);
      if ("error" in out) {
        if (out.error === "no-keywords") {
          setNotice(ui.noKeywordsJob); setState("error"); setCopied(null);
          window.setTimeout(() => document.getElementById("scorer-result")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
          return;
        }
        const message = out.error === "profile-too-short" ? ui.addProfile : ui.jobTooShort;
        setError(message); setState("error");
        window.setTimeout(() => jobRef.current?.focus(), 0);
        return;
      }
      setResult(out); setState("success");
      window.setTimeout(() => document.getElementById("scorer-result")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
    }, 450);
  };

  const fill = () => {
    if (timer.current) clearTimeout(timer.current);
    setProfile(SAMPLE_PROFILE); setJob(SAMPLE_JOB); setResult(null); setError(undefined); setState("idle");
  };

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    setProfile(""); setJob(""); setResult(null); setError(undefined); setNotice(undefined); setState("idle");
    profileRef.current?.focus();
  };

  const copy = async (text: string, id: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(id); window.setTimeout(() => setCopied(null), 1600); }
    catch { setCopied("failed:" + id); window.setTimeout(() => setCopied(null), 4000); }
  };

  const empty: ReactNode = (
    <div className="scorer-empty" data-state="empty">
      <p>{ui.emptyResult}</p>
    </div>
  );

  return (
    <div data-capability="profile-scorer" data-operation="tool-spec" data-state={state} data-error={error}>
      <ToolFrame
        id="profile-scorer"
        label={ui.toolLabel}
        state={state}
        error={error}
        input={
          <Fields columns={2} className="scorer-fields">
            <Field label={ui.profileLabel} htmlFor="profile-text" className="scorer-field">
              <textarea
                id="profile-text"
                data-tool-input="profile"
                ref={profileRef}
                rows={9}
                value={profile}
                placeholder={ui.profilePlaceholder}
                aria-invalid={error === ui.addProfile || undefined}
                aria-describedby="profile-text-hint"
                onChange={(e) => { setProfile(e.target.value); if (error === ui.addProfile) setError(undefined); }}
              />
              <p className="ss-field-hint" id="profile-text-hint">{ui.profileHint}</p>
            </Field>
            <Field label={ui.jobLabel} htmlFor="job-text" className="scorer-field">
              <textarea
                id="job-text"
                data-tool-input="job"
                ref={jobRef}
                rows={9}
                value={job}
                placeholder={ui.jobPlaceholder}
                aria-invalid={error === ui.addJob || undefined}
                onChange={(e) => { setJob(e.target.value); if (error === ui.addJob) setError(undefined); }}
              />
            </Field>
          </Fields>
        }
        result={notice
          ? <div className="scorer-result scorer-notice" id="scorer-result" data-tool-output><p>{notice}</p></div>
          : result ? <Result result={result} ui={ui} copied={copied} onCopy={copy} /> : empty}
        className="scorer-frame"
      >
        <div className="capability-actions scorer-actions">
          <PrimaryAction
            onClick={run}
            className={`primary scorer-run${ready && state !== "working" ? "" : " not-ready"}`}
            aria-disabled={!ready || state === "working" || undefined}
            aria-busy={state === "working" || undefined}
          >
            {state === "working" ? ui.runWorking : ready ? ui.run : ui.notReady}
          </PrimaryAction>
          {profile || job ? <button type="button" className="ss-secondary scorer-clear" onClick={clear}>{ui.clear}</button> : null}
          <button type="button" className="ss-secondary scorer-example" data-shipsite-example onClick={fill}>{ui.trySample}</button>
        </div>
        <p className="scorer-credit" data-shipsite-example-credit>
          {ui.exampleCredit}{" "}
          <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">{ui.creditLicence}</a>
        </p>
        {state === "working" ? (
          <div className="scorer-progress" role="progressbar" aria-label={ui.runWorking} aria-valuenow={60} aria-valuemin={0} aria-valuemax={100} data-progress>
            <span className="scorer-progress-fill" />
            <span className="scorer-progress-text">{ui.working}</span>
          </div>
        ) : null}
      </ToolFrame>
    </div>
  );
}

const SEC = { headline: "secHeadline", summary: "secSummary", experience: "secExperience", skills: "secSkills" } as const;
const BAND = { strong: "bandStrong", close: "bandClose", thin: "bandThin" } as const;

function Result({ result, ui, copied, onCopy }: { result: ScoreResult; ui: UiStrings; copied: string | null; onCopy: (t: string, id: string) => void }) {
  const band = scoreBand(result.score);
  return (
    <div className="scorer-result scorer-notice" id="scorer-result" data-tool-output>
      <p className="scorer-score" role="img" aria-label={`${ui.scoreAria}: ${result.score} ${ui.scoreSuffix}`}>
        <span className="scorer-score-num">{result.score}</span>{" "}
        <span className="scorer-score-out">{ui.scoreOutOf}</span>
      </p>
      <p className="scorer-band">{ui[BAND[band]]}</p>
      <p className="scorer-count">{ui.countLine.replace("{matched}", String(result.matched)).replace("{total}", String(result.total))}</p>
      <h3 className="scorer-sub">{ui.keywordsTitle}</h3>
      <p className="scorer-lead">{ui.keywordsLead}</p>
      <ul className="scorer-chips" aria-label={ui.keywordsTitle}>
        {result.keywords.map((k) => (
          <li key={k.text} className={`chip chip-${k.found ? "matched" : "missing"}`}>
            {k.text}
            <span className="ss-sr-only">{k.found ? `: ${ui.chipFound}` : `: ${ui.chipMissing}`}</span>
          </li>
        ))}
      </ul>
      <h3 className="scorer-sub">{ui.editsTitle}</h3>
      <ul className="scorer-edits">
        {result.edits.map((e) => {
          const id = e.section + e.keyword;
          return (
            <li key={id}>
              <p><strong>{ui.firstEdit} {ui[SEC[e.section]]}</strong> {e.edit}</p>
              <button type="button" className="ss-secondary" onClick={() => onCopy(e.edit, id)} aria-label={ui.copy}>
                {copied === id ? ui.copied : copied === "failed:" + id ? ui.copyFailed : ui.copy}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export type { ScoreError };
