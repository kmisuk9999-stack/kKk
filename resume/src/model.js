/* Folio — résumé model, text export and the ATS check.
   Pure functions, no DOM, so the scoring can be checked on its own. */

export const STOPWORDS = new Set((
  "a an the and or but of to in on at by for with from as is are was were be been being this that these those " +
  "you your yours we our us they their them it its he she his her i me my mine " +
  "will would can could should may might must shall have has had do does did done " +
  "not no nor if then than so such about into over under between across per each other more most less very " +
  "work working works role position job team teams company companies years year experience experienced " +
  "ability able strong excellent good great new using use used within while also both all any some " +
  "including include includes plus etc via across within our who whom which what when where why how " +
  "required require requirements preferred desirable responsibilities responsibility duties day days " +
  "opportunity opportunities candidate candidates applicant apply application please contact benefits salary " +
  "looking look join want wants need needs ensure ensuring help helping support supporting drive driving " +
  "knowledge understanding familiar familiarity comfortable excellent proven track record strong " +
  "next run runs end top level make making take taking get put keep keeping well also around within"
).split(/\s+/));

export const WEAK_OPENERS = [
  "responsible for", "worked on", "worked with", "helped", "helped with", "assisted", "assisted with",
  "duties included", "involved in", "participated in", "tasked with", "in charge of", "was part of",
  "supported", "handled", "dealt with"
];

export const ACTION_VERBS = new Set((
  "led built designed shipped launched reduced improved automated managed owned delivered developed created " +
  "implemented migrated scaled cut drove grew negotiated coordinated ran wrote analyzed analysed modelled modeled " +
  "tested validated debugged mentored hired trained presented partnered streamlined refactored architected prototyped " +
  "commissioned installed maintained optimized optimised increased decreased saved accelerated resolved diagnosed " +
  "specified sourced negotiated forecast budgeted launched rebuilt reworked redesigned standardized standardised " +
  "documented published taught facilitated chaired planned scheduled procured inspected audited certified achieved " +
  "exceeded won secured produced manufactured assembled machined fabricated programmed simulated benchmarked " +
  "investigated evaluated assessed mapped consolidated simplified upgraded introduced established founded grew"
).split(/\s+/));

const DATE_RE = /^(\d{4}(-\d{2})?|[A-Z][a-z]{2,8}\.? \d{4}|\d{1,2}\/\d{4})$/;

export function makeBlank() {
  return {
    name: "", headline: "", email: "", phone: "", location: "", linkedin: "", website: "",
    summary: "",
    experience: [emptyExperience()],
    education: [emptyEducation()],
    skills: [{ label: "Design", items: "" }, { label: "Software", items: "" }],
    projects: [],
    certs: [],
    template: "modern",
    pageSize: "a4",
    fontSize: 10,
    accent: "#0f5647"
  };
}

export function emptyExperience() {
  return { title: "", company: "", location: "", start: "", end: "", current: false, bullets: [] };
}
export function emptyEducation() {
  return { school: "", degree: "", location: "", start: "", end: "", details: "" };
}
export function emptyProject() {
  return { name: "", role: "", start: "", end: "", bullets: [] };
}
export function emptyCert() {
  return { name: "", issuer: "", year: "" };
}

export function makeSample() {
  return {
    name: "Maya Chen",
    headline: "Mechanical Design Engineer — consumer robotics",
    email: "maya.chen@mail.com",
    phone: "+49 30 1234 5678",
    location: "Berlin, Germany",
    linkedin: "linkedin.com/in/mayachen",
    website: "mayachen.dev",
    summary: "Mechanical engineer with six years in consumer robotics, from concept to mass production. Owns tolerance stack-ups, DFM reviews and supplier ramp-up across Europe and Asia. Shipped four products, three of them into 10k-unit production.",
    experience: [
      {
        title: "Senior Mechanical Design Engineer",
        company: "Helio Robotics",
        location: "Berlin, Germany",
        start: "2023-03",
        end: "",
        current: true,
        bullets: [
          "Cut enclosure mass 18% and tooling cost €40k by moving to a stamped aluminium frame and consolidating 14 parts into 5.",
          "Led DFM reviews with three suppliers in Germany and Poland, taking two products from prototype to 10k-unit production.",
          "Built the tolerance stack-up model for the 6-axis arm, reducing field returns from 2.1% to 0.4%.",
        ]
      },
      {
        title: "Mechanical Engineer",
        company: "Aurel Motion",
        location: "Munich, Germany",
        start: "2020-08",
        end: "2023-02",
        current: false,
        bullets: [
          "Designed a modular gearbox family covering 40–120 Nm; three variants reused 70% of parts.",
          "Ran thermal and vibration validation to IEC 60068, cutting test time 30% with a redesigned fixture.",
          "Resolved 23 open issues with the contract manufacturer in Czechia before start of production."
        ]
      },
      {
        title: "Engineering Intern",
        company: "Institute for Robotics, TU München",
        location: "Munich, Germany",
        start: "2019-06",
        end: "2019-12",
        current: false,
        bullets: [
          "Built a force-sensing gripper prototype and documented the test rig in a 20-page report.",
          "Worked with the lab's electronics team on sensor calibration.",
          "Wrote the Python data pipeline that reduced test analysis from two days to three hours."
        ]
      }
    ],
    education: [
      {
        school: "Technical University of Munich",
        degree: "M.Sc. Mechanical Engineering",
        location: "Munich, Germany",
        start: "2018-10",
        end: "2020-07",
        details: "Focus: robotics, control systems. Thesis on compliant gripper design."
      },
      {
        school: "Yonsei University",
        degree: "B.Sc. Mechanical Engineering",
        location: "Seoul, Korea",
        start: "2014-03",
        end: "2018-02",
        details: ""
      }
    ],
    skills: [
      { label: "Design", items: "GD&T, tolerance stack-up, DFM/DFA, sheet metal, injection moulding" },
      { label: "Software", items: "SolidWorks, Onshape, ANSYS, MATLAB, Python" },
      { label: "Languages", items: "English (fluent), German (B2), Korean (native)" }
    ],
    projects: [
      {
        name: "Kite — open-source 5-DOF arm",
        role: "Designer and maintainer",
        start: "2024-01",
        end: "",
        bullets: [
          "Released CAD, BOM and assembly guide; 1,200 GitHub stars and 40 builds reported by users.",
        ]
      }
    ],
    certs: [
      { name: "Six Sigma Green Belt", issuer: "ASQ", year: "2022" },
      { name: "Certified SolidWorks Professional", issuer: "Dassault Systèmes", year: "2021" }
    ],
    template: "modern",
    pageSize: "a4",
    fontSize: 10,
    accent: "#0f5647"
  };
}

export const SAMPLE_JD = `Senior Mechanical Engineer — Humanoid Robotics

We are looking for a senior mechanical engineer to own the design of sheet metal and machined structures for our next-generation humanoid robot. You will run tolerance analysis and tolerance stack-ups, drive DFM and DFA reviews with suppliers, and take designs from prototype through production ramp. Experience with thermal management, vibration and shock validation to IEC 60068, and PLM release processes is required. Proficiency in SolidWorks or Onshape, GD&T per ISO 1101, and injection moulding is expected. You will work cross-functionally with electrical, controls and manufacturing teams, manage supplier quality, and support cost reduction. Python or MATLAB for test analysis is a plus. We value engineers who document decisions, mentor junior team members, and communicate clearly in English and German.`;

/* ------------------------------------------------------------------ text */

export function pad2(value) {
  return String(value).padStart(2, "0");
}

export function formatMonth(value) {
  if (!value) return "";
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (m) {
    const month = Number(m[2]);
    if (month >= 1 && month <= 12) {
      const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${names[month - 1]} ${m[1]}`;
    }
  }
  return value;
}

export function dateRange(start, end, current) {
  const from = formatMonth(start);
  const to = current ? "Present" : formatMonth(end);
  if (from && to) return `${from} — ${to}`;
  if (from) return `${from} —`;
  return to || "";
}

export function resumeBlocks(resume) {
  const blocks = [];
  if (resume.name) blocks.push({ type: "name", text: resume.name });
  if (resume.headline) blocks.push({ type: "role", text: resume.headline });
  const contact = [resume.email, resume.phone, resume.location, resume.linkedin, resume.website]
    .filter((v) => String(v || "").trim());
  if (contact.length) blocks.push({ type: "contact", items: contact });
  if (String(resume.summary || "").trim()) {
    blocks.push({ type: "section", text: "Summary" });
    blocks.push({ type: "summary", text: resume.summary.trim() });
  }
  const roles = (resume.experience || []).filter((e) => e.title || e.company);
  if (roles.length) {
    blocks.push({ type: "section", text: "Experience" });
    roles.forEach((role) => {
      const title = [role.title, role.company].filter(Boolean).join(" — ");
      blocks.push({
        type: "entry",
        title,
        sub: role.location || "",
        dates: dateRange(role.start, role.end, role.current)
      });
      (role.bullets || []).filter((b) => String(b).trim()).forEach((bullet) => {
        blocks.push({ type: "bullet", text: String(bullet).trim() });
      });
    });
  }
  const schools = (resume.education || []).filter((e) => e.school || e.degree);
  if (schools.length) {
    blocks.push({ type: "section", text: "Education" });
    schools.forEach((edu) => {
      const title = [edu.degree, edu.school].filter(Boolean).join(" — ");
      blocks.push({
        type: "entry",
        title,
        sub: [edu.location, edu.details].filter(Boolean).join(" · "),
        dates: dateRange(edu.start, edu.end, false)
      });
    });
  }
  const skills = (resume.skills || []).filter((s) => s.label || s.items);
  if (skills.length) {
    blocks.push({ type: "section", text: "Skills" });
    skills.forEach((group) => blocks.push({ type: "skill", label: group.label || "", text: group.items || "" }));
  }
  const projects = (resume.projects || []).filter((p) => p.name);
  if (projects.length) {
    blocks.push({ type: "section", text: "Projects" });
    projects.forEach((project) => {
      blocks.push({
        type: "entry",
        title: [project.name, project.role].filter(Boolean).join(" — "),
        sub: "",
        dates: dateRange(project.start, project.end, project.end === "")
      });
      (project.bullets || []).filter((b) => String(b).trim()).forEach((bullet) => {
        blocks.push({ type: "bullet", text: String(bullet).trim() });
      });
    });
  }
  const certs = (resume.certs || []).filter((c) => c.name);
  if (certs.length) {
    blocks.push({ type: "section", text: "Certifications" });
    certs.forEach((cert) => {
      blocks.push({
        type: "cert",
        text: [cert.name, cert.issuer, cert.year].filter(Boolean).join(" — ")
      });
    });
  }
  return blocks;
}

export function resumeText(resume) {
  const blocks = resumeBlocks(resume);
  const lines = [];
  blocks.forEach((b) => {
    if (b.type === "name") lines.push(b.text.toUpperCase());
    else if (b.type === "role") lines.push(b.text);
    else if (b.type === "contact") lines.push(b.items.join(" · "));
    else if (b.type === "section") lines.push("", b.text.toUpperCase());
    else if (b.type === "summary") lines.push(b.text);
    else if (b.type === "entry") lines.push("", b.title + (b.dates ? `    ${b.dates}` : ""), b.sub || "");
    else if (b.type === "bullet") lines.push(`• ${b.text}`);
    else if (b.type === "skill") lines.push(`${b.label}: ${b.text}`);
    else if (b.type === "cert") lines.push(`• ${b.text}`);
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* ------------------------------------------------------------------ tokens */

function normalize(text) {
  return String(text || "")
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-");
}

export function tokens(text) {
  return (normalize(text).toLowerCase().match(/[a-z][a-z0-9+#.]{1,}/g) || [])
    .map((word) => word.replace(/[.\-]+$/, ""))
    .filter((word) => word.length > 1);
}

function stem(word) {
  return word
    .replace(/(ing|ed|es|s)$/i, "")
    .replace(/([a-z])\1$/, "$1");
}

function resumeWordSet(resume) {
  const set = new Set();
  tokens(resumeText(resume)).forEach((word) => {
    set.add(word);
    set.add(stem(word));
  });
  return set;
}

export function jobKeywords(jd) {
  const all = tokens(jd).filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  const freq = new Map();
  all.forEach((w) => freq.set(w, (freq.get(w) || 0) + 1));
  const ranked = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w);

  const bigrams = new Map();
  for (let i = 0; i < all.length - 1; i += 1) {
    const a = all[i];
    const b = all[i + 1];
    if (STOPWORDS.has(a) || STOPWORDS.has(b)) continue;
    const phrase = `${a} ${b}`;
    bigrams.set(phrase, (bigrams.get(phrase) || 0) + 1);
  }
  const phraseRanked = Array.from(bigrams.entries())
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([p]) => p);

  return { terms: ranked.slice(0, 20), phrases: phraseRanked.slice(0, 6) };
}

export function keywordMatch(resume, jd) {
  const { terms, phrases } = jobKeywords(jd);
  if (!terms.length && !phrases.length) {
    return { coverage: 0, matched: [], missing: [], terms: [], phrases: [] };
  }
  const words = resumeWordSet(resume);
  const text = normalize(resumeText(resume)).toLowerCase();
  const matched = [];
  const missing = [];

  terms.forEach((term) => {
    const ok = words.has(term) || words.has(stem(term)) || text.includes(term);
    (ok ? matched : missing).push(term);
  });
  phrases.forEach((phrase) => {
    const compact = phrase.replace(/\s+/g, " ");
    const ok = text.includes(compact) || words.has(compact.split(" ")[0]) && words.has(compact.split(" ")[1]);
    (ok ? matched : missing).push(phrase);
  });

  const total = terms.length + phrases.length;
  return {
    coverage: total ? Math.round((matched.length / total) * 100) : 0,
    matched,
    missing,
    terms,
    phrases,
    total
  };
}

/* ---------------------------------------------------------------- analysis */

const QUANT = /(\d|%|\$|€|£|₩|\bpercent\b)/i;
const BAD_CHARS = /[\t\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

function wordCount(text) {
  return (String(text || "").match(/[A-Za-z0-9][A-Za-z0-9'’\-]*/g) || []).length;
}

function allBullets(resume) {
  const out = [];
  (resume.experience || []).forEach((role) => (role.bullets || []).forEach((b) => out.push({ text: String(b).trim(), role })));
  (resume.projects || []).forEach((project) => (project.bullets || []).forEach((b) => out.push({ text: String(b).trim(), role: project })));
  return out.filter((b) => b.text);
}

export function analyze(resume, opts = {}) {
  const jd = String(opts.jd || "");
  const pages = Number(opts.pages || 0);
  const bullets = allBullets(resume);
  const issues = [];
  const add = (level, text, fix) => issues.push({ level, text, fix: fix || "" });

  const roles = (resume.experience || []).filter((r) => r.title || r.company);
  const schools = (resume.education || []).filter((e) => e.school || e.degree);
  const skillCount = (resume.skills || []).reduce((n, g) => n + String(g.items || "").split(",").map((s) => s.trim()).filter(Boolean).length, 0);
  const words = wordCount(resumeText(resume));

  /* contact — 15 */
  let contact = 0;
  if (String(resume.name).trim()) contact += 3; else add("error", "No name at the top", "Recruiters and parsers both start here.");
  if (String(resume.email).trim()) {
    contact += /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(resume.email) ? 4 : 2;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(resume.email)) add("warn", "The email address does not look complete", "Use name@domain.com.");
  } else add("error", "No email address", "Add one in the header; a parser cannot infer it.");
  if (String(resume.phone).trim()) contact += 3; else add("warn", "No phone number", "Some systems use it to match applications.");
  if (String(resume.location).trim()) contact += 2; else add("warn", "No location", "City and country are enough; it matters for remote filters.");
  if (String(resume.linkedin || resume.website).trim()) contact += 3; else add("tip", "No LinkedIn or portfolio link", "One link is enough; two is plenty.");

  /* structure — 20 */
  let structure = 0;
  if (String(resume.headline).trim()) structure += 3; else add("warn", "No headline under your name", "Say the role you want in one line.");
  const summaryWords = wordCount(resume.summary);
  if (summaryWords >= 25) structure += 3;
  else if (summaryWords > 0) { structure += 2; add("tip", "The summary is very short", "Aim for 30–70 words with the role, years and domain."); }
  else add("warn", "No summary", "Three lines at the top do a lot of work.");
  if (summaryWords > 110) add("tip", "The summary is long", "Cut it below 70 words; the roles carry the detail.");

  if (roles.length && roles.every((r) => r.title && r.company)) structure += 5;
  else if (roles.length) { structure += 2; add("warn", "A role is missing its title or company", "Every role needs both for the parser to build a work history."); }
  else add("error", "No experience section", "Even one role or a relevant project is better than nothing.");

  if (schools.length) structure += 3; else add("warn", "No education section", "Add the degree, school and years.");

  if (skillCount >= 8) structure += 4;
  else if (skillCount >= 4) { structure += 2; add("tip", "Few skills listed", "Group seven to fifteen tools and methods you would defend in an interview."); }
  else add("warn", "The skills section is nearly empty", "Parsers search this section for the posting's tools.");

  const incompleteDates = roles.filter((r) => !r.start || (!r.current && !r.end));
  if (!incompleteDates.length && roles.length) structure += 2;
  else if (incompleteDates.length) add("warn", `${incompleteDates.length} role${incompleteDates.length > 1 ? "s" : ""} without a full date range`, "Use month and year, e.g. Mar 2023 — Present.");

  const oddDates = roles.concat(schools).filter((r) => (r.start && !DATE_RE.test(r.start)) || (r.end && !DATE_RE.test(r.end)));
  if (oddDates.length) add("tip", "A date is written in an unusual shape", "Mar 2023 or 2023-03 parse cleanly; \"Spring 2023\" often does not.");

  /* impact — 25 */
  const quantified = bullets.filter((b) => QUANT.test(b.text)).length;
  const quantRatio = bullets.length ? quantified / bullets.length : 0;
  let impact = 0;
  if (bullets.length >= 6) {
    if (quantRatio >= 0.6) impact += 15;
    else if (quantRatio >= 0.35) impact += 11;
    else if (quantRatio > 0) impact += 6;
    else impact += 0;
  } else if (bullets.length) impact += Math.min(8, bullets.length);

  const strong = bullets.filter((b) => ACTION_VERBS.has((b.text.match(/^[A-Za-z]+/) || [""])[0].toLowerCase())).length;
  const strongRatio = bullets.length ? strong / bullets.length : 0;
  if (strongRatio >= 0.7) impact += 10;
  else if (strongRatio >= 0.45) impact += 7;
  else if (strongRatio > 0) impact += 3;

  if (!bullets.length) add("error", "No bullet points", "Three to five per role, each with a result.");
  else if (quantRatio < 0.35) add("warn", `Only ${quantified} of ${bullets.length} bullets carry a number`, "Add scale, time, money or a percentage to most of them.");
  else if (quantRatio < 0.6) add("tip", "Add a few more numbers", "About two in three bullets should show a measurable result.");

  if (strongRatio < 0.45 && bullets.length) add("warn", "Weak opening verbs", "Start each bullet with a verb: Led, Built, Cut, Shipped.");

  const weak = bullets.filter((b) => WEAK_OPENERS.some((w) => b.text.toLowerCase().startsWith(w)));
  if (weak.length) add("warn", `${weak.length} bullet${weak.length > 1 ? "s" : ""} start with a passive phrase`, `“${weak[0].text.slice(0, 48)}…” — rewrite it with the verb first.`);

  const pronouns = bullets.filter((b) => /\b(I|my|me)\b/.test(b.text));
  if (pronouns.length) add("tip", "First person in bullets", "Drop “I” and “my”; the résumé is already yours.");

  const long = bullets.filter((b) => b.text.length > 240);
  if (long.length) add("tip", `${long.length} bullet${long.length > 1 ? "s are" : " is"} over two lines`, "Cut to the result and the number.");

  const shortRoles = roles.filter((r) => (r.bullets || []).filter((b) => String(b).trim()).length < 2);
  if (shortRoles.length && roles.length > 1) add("tip", "A role has fewer than two bullets", "Give every role at least two lines, or cut it to one line of scope.");

  // Polish costs points, so the score moves when the advice is followed.
  impact -= Math.min(6, weak.length * 3 + pronouns.length + long.length);
  impact = Math.max(0, impact);
  structure = Math.max(0, structure - Math.min(2, shortRoles.length));

  /* keywords — 25, only when a posting is pasted */
  const match = jd.trim() ? keywordMatch(resume, jd) : null;
  let keywords = 0;
  if (match && match.total) {
    keywords = Math.round((match.coverage / 100) * 25);
    if (match.coverage < 55) add("warn", `${match.coverage}% of the posting's key terms appear in your résumé`, `Start with: ${match.missing.slice(0, 5).join(", ")}.`);
    else if (match.coverage < 75) add("tip", `${100 - match.coverage}% of the posting's key terms are missing`, "Add the ones you can honestly claim.");
  }

  /* length — 15 */
  let length = 0;
  const twoPageOk = words > 700;
  if (!pages) {
    length = words >= 300 && words <= 900 ? 10 : 6;
  } else if (pages === 1) {
    length = words >= 280 && words <= 800 ? 15 : 11;
  } else if (pages === 2) {
    length = words <= 1100 ? 12 : 8;
    if (!twoPageOk) add("tip", "Two pages for a short career", "Try to get it onto one page.");
  } else {
    length = 5;
    add("warn", `${pages} pages is too long`, "Cut the oldest roles to a single line each.");
  }
  if (pages > 1 && words > 600) add("tip", "Check the second page", "Aim for at least a third of the second page, not two orphan lines.");

  if (words < 200) add("warn", "Very little text", "A parser has almost nothing to match against.");
  if (words > 1200) add("warn", "Very long", "Recruiters spend seconds; cut to the evidence.");

  const raw = String(resumeText(resume));
  if (BAD_CHARS.test(raw) || /\u2022/.test(resume.summary || "")) add("tip", "Stray bullet or tab characters in the text", "Keep bullets in the bullet fields, not inside sentences.");
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  if (emoji.test(raw)) add("warn", "Emoji in the document", "Some parsers drop the whole line that contains one.");

  const cats = [
    { key: "contact", label: "Contact", earned: contact, max: 15 },
    { key: "structure", label: "Structure", earned: structure, max: 20 },
    { key: "impact", label: "Impact", earned: impact, max: 25 },
    { key: "length", label: "Length", earned: length, max: 15 }
  ];
  if (match && match.total) cats.splice(3, 0, { key: "keywords", label: "Keywords", earned: keywords, max: 25 });

  const max = cats.reduce((n, c) => n + c.max, 0);
  const earned = cats.reduce((n, c) => n + c.earned, 0);
  const score = Math.max(0, Math.min(100, Math.round((earned / max) * 100)));

  const order = { error: 0, warn: 1, tip: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);

  const verdict = score >= 85 ? "Ready to send" : score >= 70 ? "Solid — a few fixes" : score >= 50 ? "Needs work" : "Risky for parsers";

  return {
    score,
    verdict,
    cats,
    issues,
    match,
    stats: {
      words,
      bullets: bullets.length,
      quantified,
      quantRatio: Math.round(quantRatio * 100),
      actionRatio: Math.round(strongRatio * 100),
      skills: skillCount,
      roles: roles.length,
      pages: pages || null
    },
    errors: issues.filter((i) => i.level === "error").length,
    warnings: issues.filter((i) => i.level === "warn").length
  };
}
