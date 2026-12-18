// The profile scorer's engine. It runs in the visitor's browser and reads a
// pasted English LinkedIn profile against a pasted job description.
//
// Method: keywords are read from the posting by a built-in English lexicon of
// job titles, skills and certifications plus degree and certification patterns,
// matched whole-phrase, longest first, each phrase counted once. The posting's
// own title line (its first line) is a keyword too. The score is
// round(100 × keywords found somewhere in the profile ÷ keywords in the posting),
// with every keyword weighing the same.

export type Section = "headline" | "summary" | "experience" | "skills";

export type Keyword = {
  /** The posting's own wording of the phrase. */
  text: string;
  kind: "title" | "skill" | "qualification";
  /** Found somewhere in the profile. */
  found: boolean;
  /** The profile sections that carry it. */
  where: Section[];
};

export type SectionEdit = { section: Section; keyword: string; edit: string };

export type ScoreResult = {
  score: number;
  total: number;
  matched: number;
  keywords: Keyword[];
  missing: Keyword[];
  edits: SectionEdit[];
  sections: Record<Section, string>;
};

export type ScoreError = "profile-too-short" | "job-too-short" | "no-keywords";

const SKILLS = `5s|account execution|account management|accounting|accounts payable|accounts receivable|active directory|actuarial|adobe|advocacy|agile|agile methodology|air conditioning|alliances|android|angular|api|api design|artificial intelligence|asset management|auditing|audits|autocad|aws|azure|b2b sales|bash|benchmarking|benefits administration|big data|billing|billing and coding|biostatistics|blockchain|blueprints|bookkeeping|brand management|budget forecasting|budget management|budgets|business analysis|business continuity|business development|business intelligence|business strategy|c++|calendar management|calibration|care coordination|carpentry|case management|cash flow|cash handling|change management|change orders|channel management|cisco|classroom management|client relations|clinical documentation|clinical trials|cloud|cloud computing|cnc|coaching|coaching and mentoring|code review|cold calling|community outreach|compensation|complaint resolution|compliance|computer vision|conflict resolution|consolidation|construction|content marketing|content strategy|continuous improvement|contract administration|contract negotiation|conversion|copywriting|corrective actions|cost accounting|cost reduction|cpr|crm|cross-functional|cross-functional collaboration|css|curriculum|customer acquisition|customer experience|customer onboarding|customer relationships|customer research|customer service|customer success|cyber security|cybersecurity|cypress|dashboards|data analysis|data engineering|data entry|data governance|data modeling|data privacy|data quality|data science|data visualization|data warehousing|database design|databases|de-escalation|debt collection|debt recovery|deep learning|delivery management|demand planning|design controls|design systems|devops|digital marketing|disaster recovery|discharge planning|distribution|docker|due diligence|electronic medical records|email marketing|employee relations|emr|encryption|epidemiology|equity research|erp|etl|event planning|excel|executive assistant|facilitation|fda regulations|field supervision|figma|filing|financial analysis|financial modeling|financial planning|financial planning and analysis|financial reporting|financial statements|firewall|first aid|fiscal management|fleet management|food preparation|food safety|forecasting|forklift|fp&a|freight|front desk|fulfillment|fundraising|funnel|gdpr|general ledger|git|gmp|go-to-market|golang|good manufacturing practice|google ads|google analytics|governance|grant writing|haccp|hadoop|hazard analysis|health education|health informatics|heat pumps|hipaa|hipaa compliance|hris|html|hubspot|human factors|hvac|identity and access management|incident response|infection control|instrumentation|insurance verification|internal controls|inventory|inventory management|investment analysis|investment banking|invoicing|iso 9001|it support|java|javascript|jenkins|jest|jira|kaizen|kanban|kpis|kubernetes|lab testing|labor relations|lead generation|leadership|lean|lean manufacturing|learning and development|lesson planning|linear programming|linux|logistics|looker|machine learning|maintenance|management accounting|manual testing|marketing automation|marketo|master data|master data management|matlab|mechanical engineering|media relations|mediation|medical coding|medical devices|medical terminology|medication management|mentorship|merchandising|microbiology|microservices|microsoft 365|mysql|natural language processing|netsuite|nlp|node.js|numpy|nursing|nutrition|oee|office administration|operations|optimization|osha|p&l|paid search|pandas|partner management|patient care|patient education|patient scheduling|payroll|payroll administration|penetration testing|performance management|performance testing|phlebotomy|php|planned maintenance|plc|plumbing|policy analysis|policy servicing|portfolio management|power bi|powerpoint|powershell|ppc|preventive maintenance|prior authorization|private equity|process improvement|procurement|product lifecycle|product management|product marketing|product strategy|production planning|program management|project coordination|project estimation|project management|project scheduling|proofreading|property management|prospecting|prototyping|public health|public relations|public speaking|python|quality assurance|quality control|quality management|quality systems|quickbooks|quota|r programming|react|reception|recruitment|referrals|regression|regulatory affairs|regulatory compliance|relationship management|reliability|remote patient monitoring|reporting|reporting and analytics|research|rest api|retail sales|retention|revenue growth|revenue operations|risk assessment|risk management|robotics|robotics programming|root cause analysis|routing|safety|safety management|sales|sales management|salesforce|salesforce administration|sap|scheduling|scrum|security compliance|selenium|semantic|seo|sharepoint|shipping|siem|simulation|site management|six sigma|six sigma green belt|snowflake|social media|software development|software engineering|soldering|solidworks|sox|spark|specimen collection|spss|sql|staff training|stage-gate|stakeholder communication|stakeholder engagement|stakeholder management|stata|statistical analysis|statistics|sterile processing|storytelling with data|strategic planning|subcontracts|succession planning|supplier management|supply chain|switchboard|tableau|talent acquisition|teaching|team leadership|technical support|technical writing|telehealth|terraform|test automation|threat analysis|time management|total productive maintenance|tpm|training|translation|treasury|triage|troubleshooting|typescript|ui|underwriting|unit testing|usability|usability testing|user research|utilization review|ux|valuation|value stream|variance analysis|vendor management|venture capital|volunteer coordination|vpn|vulnerability assessment|warehouse|warehouse management|waste reduction|wealth management|web development|welding|windows|wireframing|workday|worker training|workload planning|workplace safety|workshops|world class manufacturing|xero|a b testing|apis|agile delivery|kotlin|swift|app store|push notifications|product analytics|okrs|design sprints|lifecycle email|conversion funnels|paid acquisition|experimentation|stakeholder interviews|sprint planning|route planning`;

const QUALIFICATIONS = `lean six sigma|six sigma green belt|six sigma black belt|pmp|certified scrum master|cpa|cfa|cissp|comptia a+|comptia network+|itil foundation|prince2|aws certified solutions architect|google cloud professional cloud architect|microsoft certified azure fundamentals|certified nursing assistant|licensed practical nurse|registered nurse|certified public accountant|chartered financial analyst|certified information systems security professional`;

const DEGREE_PATTERNS: Array<{ re: RegExp; text: string }> = [
  { re: /\bbachelor(?:'|’)?s(?:\s+of\s+(?:science|arts|business administration|engineering))?(?:\s+degree)?\b/gi, text: "bachelor's degree" },
  { re: /\bmaster(?:'|’)?s(?:\s+of\s+(?:science|arts|business administration|engineering))?(?:\s+degree)?\b/gi, text: "master's degree" },
  { re: /\bmba\b/gi, text: "MBA" },
  { re: /\bph\.?d\.?\b/gi, text: "PhD" },
  { re: /\bassociate(?:'|’)?s degree\b/gi, text: "associate's degree" },
  { re: /\bhigh school (?:diploma|degree|certificate)\b/gi, text: "high school diploma" },
  { re: /\bdriver(?:'|’)?s licen[cs]e\b/gi, text: "driver's license" },
  { re: /\bsecurity clearance\b/gi, text: "security clearance" },
];

const GENERIC_TITLE_WORDS = new Set(["we", "are", "looking", "for", "seeking", "hiring", "needed", "wanted", "job", "description", "about", "the", "role", "position", "opportunity", "urgently", "immediate", "remote", "full", "time", "part", "hybrid", "at", "in", "our", "a", "an", "new", "join", "team"]);

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9+#.'\s-]/g, " ").replace(/\s+/g, " ").trim();
const WORD = /[a-z0-9]/i;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Split a pasted profile into its four parts by blank lines: headline, summary, experience, skills. */
export function splitProfile(profile: string): Record<Section, string> {
  const blocks = profile.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const all = profile.trim();
  const out = { headline: "", summary: "", experience: "", skills: "" } as Record<Section, string>;
  if (blocks.length >= 4) {
    out.headline = blocks[0]; out.summary = blocks[1]; out.experience = blocks.slice(2, -1).join("\n\n") || blocks[2]; out.skills = blocks[blocks.length - 1];
  } else if (blocks.length === 3) { out.headline = blocks[0]; out.summary = blocks[1]; out.experience = blocks[2]; }
  else if (blocks.length === 2) { out.headline = blocks[0]; out.experience = blocks[1]; }
  else out.headline = all;
  return out;
}

/** Read the posting's keywords: its title line, then qualifications, degrees and skills, longest first. */
export function extractKeywords(job: string): Keyword[] {
  const raw = job.toLowerCase().replace(/[’‘]/g, "'");
  // Same length as raw, character for character, so a match's slice is the posting's own wording.
  const low = raw.replace(/[^a-z0-9+#.'-]/g, " ");
  const used: Array<[number, number]> = [];
  const free = (a: number, b: number) => !used.some(([x, y]) => a < y && b > x);
  const found: Keyword[] = [];
  const seen = new Set<string>();
  const words = (t: string) => t.split(/\s+/).filter(Boolean);
  const display = (t: string) => t.replace(/\s+/g, " ").trim();

  const addRange = (a: number, b: number, kind: Keyword["kind"]) => {
    const text = display(job.slice(a, b));
    const key = norm(text);
    if (!key || seen.has(key)) return;
    seen.add(key);
    found.push({ text, kind, found: false, where: [] });
  };

  // Title: the posting's first line, when it names a job and is not a sentence.
  const firstLine = job.split(/\n/)[0]?.trim() ?? "";
  const cleanTitle = firstLine.replace(/^(?:job\s*(?:title)?|position|role)\s*[:\-]\s*/i, "").trim();
  const tw = words(cleanTitle);
  const isTitle = cleanTitle.length >= 4 && cleanTitle.length <= 60 && tw.length <= 8 && !/[.!?]$/.test(cleanTitle)
    && tw.filter((w) => WORD.test(w)).length >= 2 && !GENERIC_TITLE_WORDS.has((tw[0] ?? "").toLowerCase().replace(/[^a-z]/g, ""));
  if (isTitle) {
    const a = low.indexOf(cleanTitle.toLowerCase().replace(/[^a-z0-9+#.'-]/g, " "));
    if (a >= 0) { used.push([a, a + cleanTitle.length]); addRange(a, a + cleanTitle.length, "title"); }
  }

  const find = (phraseLow: string): [number, number] | null => {
    const m = new RegExp("(?<![a-z0-9])" + escapeRe(phraseLow) + "s?(?![a-z0-9])").exec(low);
    return m ? [m.index, m.index + m[0].length] : null;
  };
  const addPhrase = (phraseLow: string, kind: Keyword["kind"]) => {
    const r = find(phraseLow);
    if (!r || !free(r[0], r[1])) return;
    used.push(r);
    addRange(r[0], r[1], kind);
  };

  const lists: Array<[string, Keyword["kind"]]> = [[QUALIFICATIONS, "qualification"], [SKILLS, "skill"]];
  const terms = lists.flatMap(([list, kind]) => list.split("|").map((t) => t.trim()).filter((t) => t.length >= 3).map((t) => [norm(t), kind] as [string, Keyword["kind"]]));
  terms.sort((x, y) => y[0].length - x[0].length);

  // Degree and certification patterns run before the lexicon, so "Lean Six Sigma" is not cut into "Sigma".
  for (const { re } of DEGREE_PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw))) {
      const a = m.index, b = a + m[0].length;
      if (free(a, b)) { used.push([a, b]); addRange(a, b, "qualification"); }
    }
  }
  // "X certification" and "certified X" name a qualification the lexicon may not hold.
  const certRe = /\bcertified\s+((?:[a-z][\w.&+'-]*\s+){0,3}[a-z][\w.&+'-]*)|\b((?:[a-z][\w.&+'-]*\s+){0,2}[a-z][\w.&+'-]*)\s+certification\b/g;
  const generic = /^(?:the|a|an|this|our|required|preferred|relevant|professional|industry|formal|in|of|or|and)\b/i;
  let cm: RegExpExecArray | null;
  while ((cm = certRe.exec(raw))) {
    const a = cm[1] ? cm.index : cm.index + cm[2].length >= 0 ? cm.index + cm[0].indexOf(cm[2] ?? "") : cm.index;
    const b = cm[1] ? cm.index + cm[0].length : a + (cm[2] ?? "").length;
    const name = cm[1] ? cm[1] : cm[2] ?? "";
    if (norm(name).length < 3 || generic.test(name) || !free(a, b)) continue;
    used.push([a, b]);
    addRange(a, b, "qualification");
  }
  for (const [phrase, kind] of terms) addPhrase(phrase, kind);
  return found;
}

export function scoreProfile(profileRaw: string, jobRaw: string): ScoreResult | { error: ScoreError; message: string } {
  const profile = profileRaw.trim();
  const job = jobRaw.trim();
  if (profile.length < 12) return { error: "profile-too-short", message: "" };
  if (job.length < 20) return { error: "job-too-short", message: "" };
  const sections = splitProfile(profile);
  const profileLow = norm(profile);
  const sectionLow = (k: Section) => norm(sections[k]);
  const keywords = extractKeywords(job);
  if (keywords.length === 0) return { error: "no-keywords", message: "" };
  const parts = Object.keys(sections) as Section[];
  for (const k of keywords) {
    const low = norm(k.text);
    for (const s of parts) if (sectionLow(s).includes(low)) k.where.push(s);
    if (k.where.length === 0 && profileLow.includes(low)) k.where.push("experience");
    k.found = k.where.length > 0;
  }
  const matched = keywords.filter((k) => k.found).length;
  const total = keywords.length;
  const score = total ? Math.round((100 * matched) / total) : 0;
  const missing = keywords.filter((k) => !k.found);
  const edits = firstEdits(sections, missing, keywords, score);
  return { score, total, matched, keywords, missing, edits, sections };
}

function firstEdits(sections: Record<Section, string>, missing: Keyword[], all: Keyword[], score: number): SectionEdit[] {
  void all; void score;
  const out: SectionEdit[] = [];
  if (missing.length === 0) return out;
  const order: Section[] = ["headline", "summary", "experience", "skills"];
  // Each section gets the next missing keyword in turn, so one phrase is not repeated four times.
  order.forEach((s, i) => {
    const k = missing[i % missing.length];
    if (!k) return;
    if (!sections[s] && s !== "skills") return;
    out.push({ section: s, keyword: k.text, edit: editFor(s, k.text, sections) });
  });
  return out;
}

function editFor(s: Section, kw: string, sections: Record<Section, string>): string {
  const head = sections.headline.split(/\n/)[0].replace(/\s*[|•·—–-]\s*.*$/, "").trim();
  switch (s) {
    case "headline":
      if (!head) return kw;
      if (head.split(/\s+/).length <= 6) return `${head} | ${kw}`;
      return `Put the job's title first, then keep one strength after a pipe: "${kw} | " plus your strongest skill.`;
    case "summary": {
      const n = sections.summary.trim().split(/\s+/).length;
      const first = sections.summary.trim().split(/(?<=\.)\s+/)[0] || "";
      if (n >= 15 && first) return `${first} I bring ${kw.toLowerCase()} to the work.`;
      return `Add a sentence that names ${kw}, e.g. "My background covers ${kw.toLowerCase()}."`;
    }
    case "experience":
      return `Add one bullet under a past role that names ${kw} with a result, e.g. "Led ${kw.toLowerCase()} work that cut turnaround by 20%."`;
    case "skills":
      return `Add ${kw} to your skills list${sections.skills ? " (you list " + sections.skills.split(/\s*[,|•·]\s*/).filter(Boolean).length + " today)" : ""}.`;
  }
}

export function scoreBand(score: number): "strong" | "close" | "thin" {
  if (score >= 70) return "strong";
  if (score >= 40) return "close";
  return "thin";
}
