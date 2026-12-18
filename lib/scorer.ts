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

const SKILLS = `accounts payable|accounts receivable|agile methodology|air conditioning|android|angular|api design|artificial intelligence|autocad|aws|azure|b2b sales|benchmarking|blockchain|brand management|budget forecasting|budget management|business analysis|business development|business intelligence|c++|change management|cloud computing|coaching|code review|compliance|content marketing|continuous improvement|contract negotiation|cost reduction|crm|customer experience|customer research|customer service|customer success|cyber security|cybersecurity|data analysis|data engineering|data visualization|data warehousing|database design|debt collection|debt recovery|delivery management|design systems|devops|digital marketing|docker|distribution|equity research|erp|excel|financial analysis|financial modeling|financial reporting|fiscal management|fleet management|golang|governance|hazard analysis|heat pumps|html|inventory management|investment analysis|iso 9001|it support|java|javascript|jira|kubernetes|leadership|learning and development|lean|logistics|machine learning|maintenance|management accounting|marketing automation|matlab|mediation|mechanical engineering|mysql|netsuite|operations|optimization|payroll|performance management|php|power bi|process improvement|procurement|product management|product marketing|production planning|project management|project scheduling|property management|prototyping|python|quality assurance|quality control|react|recruitment|reporting|research|retail sales|revenue growth|risk management|robotics|routing|safety|safety management|sales|sales management|sap|scheduling|scrum|seo|six sigma|snowflake|software development|software engineering|sql|staff training|stakeholder management|statistics|strategic planning|supply chain|supplier management|teaching|team leadership|technical support|test automation|time management|training|tpm|troubleshooting|vendor management|waste reduction|web development|windows|workload planning|worker training|workplace safety`;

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
