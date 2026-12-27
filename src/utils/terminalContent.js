import { portfolioData } from '../../portfolio-data.js';
import { CALENDLY_URL, COMMAND_GROUPS, COMMAND_MANUALS, COMMAND_NAMES, EMAIL_HREF, RESUME_URL, THEMES } from '../constants/terminal.js';
import { formatBreaks, makeOutputEntry } from './terminalHelpers.js';
import { OWN_MODEL_ID } from './cogsworthLocal.js';
import { blogPosts } from 'virtual:blog-index';

// A command name the visitor can click or tap to run, as if they had typed it.
// It looks like any other command name; App.jsx handles the click via data-cmd.
export function runnableCommand(command, label = command) {
  const safe = String(command).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<span class="command run-command" role="button" tabindex="0" data-cmd="${safe}">${label}</span>`;
}

export function getBootEntry() {
  return makeOutputEntry(
    `Booting Cogsworth v25.0.0...<br><br>` +
    `Babbage imagined the machine.<br>` +
    `Lovelace saw what it could become.<br>` +
    `Turing asked if it could think.<br><br>` +
    `I'm still working on the answer.<br>` +
    `So far: production pipelines, parallel agents, and one memory allocator compiled to WebAssembly at 2am.<br><br>` +
    `Type or tap ${runnableCommand('help', "'help'")} to see what's here, or ask Cogsworth anything —<br>` +
    `it answers from my actual portfolio, not from thin air.` +
    (OWN_MODEL_ID
      ? `<br><br>Want to see something I built from scratch? Tap ${runnableCommand('cogsworth --model')} to run my own fine-tuned model in your browser.`
      : '')
  );
}

export function buildHelpHtml() {
  const groups = COMMAND_GROUPS.map(
    ({ title, commands }) =>
      `<div class="skills-category-title">${title}</div>` +
      `${commands.map((command) => runnableCommand(command)).join(', ')}`
  ).join('<br><br>');

  return (
    `You can ask me anything — <i>"What has Puja built with AI?"</i> or <i>"Is she available to hire?"</i><br><br>` +
    `Or use a command:<br><br>` +
    `${groups}` +
    `<br><br>Type <span class="command">man [command]</span> for details · ${runnableCommand('clear')} to reset · ${runnableCommand('all')} to dump everything`
  );
}

export function buildManPageHtml(command) {
  const manual = COMMAND_MANUALS[command];

  if (!manual) {
    return (
      `<div class="skills-category-title">MANUAL NOT FOUND</div>` +
      `No manual entry for <span class="command">${command}</span>.<br>` +
      `Try <span class="command">help</span> to see the supported commands.`
    );
  }

  return (
    `<div class="skills-category-title">NAME</div>` +
    `<span class="command">${command}</span> - ${manual.summary}<br><br>` +
    `<div class="skills-category-title">SYNOPSIS</div>` +
    `<span class="command">${manual.usage}</span><br><br>` +
    `<div class="skills-category-title">DESCRIPTION</div>` +
    `${manual.description}`
  );
}

function buildAboutHtml() {
  return `<div class="skills-category-title">About Me</div>${formatBreaks(portfolioData.about)}`;
}

export function buildThemeListHtml() {
  const rows = Object.entries(THEMES)
    .map(([key, theme]) => `<span class="command">${key}</span>${'&nbsp;'.repeat(Math.max(1, 14 - key.length))}- ${theme.name}`)
    .join('<br>');

  return (
    `<div class="skills-category-title">Available Themes</div>` +
    `${rows}<br><br>` +
    `Type <span class="command">theme [name]</span> to apply. Your choice is saved across visits.`
  );
}

export function buildThemeAppliedHtml(themeKey) {
  const theme = THEMES[themeKey];
  return (
    `Theme set to <span class="command">${theme.name}</span>.<br>` +
    `Type <span class="command">theme --list</span> to see all options.`
  );
}

function buildSysHelpHtml(unknownSubcommand = '') {
  const unknownNotice = unknownSubcommand
    ? `<span class="error">Unknown sys subcommand:</span> <span class="command">${unknownSubcommand}</span><br><br>`
    : '';

  return (
    `<div class="skills-category-title">sys namespace</div>` +
    `${unknownNotice}` +
    `<span class="command">sys --alloc</span> - allocator benchmark preview<br>` +
    `<span class="command">sys --threads</span> - threading and concurrency preview<br>` +
    `<span class="command">sys --shell</span> - mini shell demo preview<br>` +
    `<span class="command">sys --status</span> - live terminal diagnostics<br><br>` +
    `Use <span class="command">man sys --alloc</span>, <span class="command">man sys --threads</span>, <span class="command">man sys --shell</span>, or <span class="command">man sys --status</span> for details.`
  );
}

function formatBytes(value) {
  if (!Number.isFinite(value)) {
    return 'unavailable';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = value;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  const precision = unitIndex === 0 ? 0 : 1;
  return `${size.toFixed(precision)} ${units[unitIndex]}`;
}

function formatUptime(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) {
    return 'unavailable';
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }

  return `${seconds}s`;
}

function formatConnection(connection) {
  if (!connection) {
    return 'unavailable';
  }

  const parts = [];

  if (connection.effectiveType) {
    parts.push(connection.effectiveType);
  }

  if (Number.isFinite(connection.downlink)) {
    parts.push(`${connection.downlink} Mbps`);
  }

  if (Number.isFinite(connection.rtt)) {
    parts.push(`${connection.rtt} ms RTT`);
  }

  if (connection.saveData) {
    parts.push('save-data');
  }

  return parts.length ? parts.join(' | ') : 'available, no metrics exposed';
}

export function buildDiagnosticsHtml(stats) {
  const memory = stats.memory;
  const heapLine = memory
    ? `${formatBytes(memory.usedJSHeapSize)} used / ${formatBytes(memory.totalJSHeapSize)} allocated / ${formatBytes(memory.jsHeapSizeLimit)} limit`
    : 'unavailable in this browser';
  const viewport = stats.viewport
    ? `${stats.viewport.width}x${stats.viewport.height} @ ${stats.viewport.devicePixelRatio}x`
    : 'unavailable';
  const screen = stats.screen ? `${stats.screen.width}x${stats.screen.height}` : 'unavailable';
  const timestamp = stats.timestamp instanceof Date ? stats.timestamp.toLocaleString() : 'unavailable';

  return (
    `<div class="skills-category-title">[DIAGNOSTICS]</div>` +
    `<pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
[cogsworth] status check requested
[sys] generated:        ${timestamp}
[sys] session uptime:   ${formatUptime(stats.uptimeSeconds)}
[sys] mode:             ${stats.mode}
[sys] theme:            ${stats.theme} (${stats.colorScheme})
[sys] active request:   ${stats.activeRequest ? 'yes' : 'no'}

[env] host:             ${stats.location?.host || 'unavailable'}
[env] protocol:         ${stats.location?.protocol || 'unavailable'}
[env] viewport:         ${viewport}
[env] screen:           ${screen}
[env] network:          ${formatConnection(stats.connection)}

[runtime] js heap:      ${heapLine}
[runtime] output rows:  ${stats.historyEntries}
[runtime] commands:     ${stats.commandHistoryEntries}

[log] no background diagnostics loop is running.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>`
  );
}

function buildLogHtml() {
  return (
    `<div class="skills-category-title">[SYSTEM LOG] Puja Sridhar - Career &amp; Life Events</div><pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

<span class="command">[BOOT]</span>       INIT        Bangalore, India.
                         Grew up on gojju avalaki, pineapple gojju,
                         mudde saru, and the kind of Bangalore sweet
                         sambar that ruins all other sambar forever.    

<span class="command">[2019-09-01]</span> ENROLLED    B.E. in AI &amp; ML @ BMS Institute of Technology
                         and Management, Bangalore.
                         First line of code. First all-nighter.
                         First "why does this work, I changed nothing."

<span class="command">[2023-02-01]</span> DEPLOYED    AI Co-pilot Developer @ HumanFractal.ai, Resolute
                         Shipped to production.

<span class="command">[2023-05-31]</span> SUCCESS     Built AI co-pilot systems that actually worked.
                         Shipped to production. Then shipped myself out.

<span class="command">[2024-01-01]</span> MIGRATED    New Brunswick, NJ, USA. Masters in CS @ Rutgers.
                         Left behind the weather I liked.
                         Brought the work ethic.

<span class="command">[2024-09-01]</span> TEACHING    Graduate Teaching Assistant @ Rutgers
                         OOP — 60 students
                         Data Management &amp; Curation — 30 students
                         Intro to AI — 60 students

                         
<span class="command">[2025-07-01]</span> DEPLOYED    AI Engineering Intern @ Pennant Education
                         
<span class="command">[2025-09-30]</span> COMPLETE    Shipped AI features that went into real hands.
                         
<span class="command">[2025-12-01]</span> CLOSED      TA role complete. 150 students, done.

<span class="command">[2026-01-06]</span> MILESTONE   MS in Computer Science. Conferred. Done.

<span class="command">[2026-03]</span>    DEPLOYED    Data Scientist @ Enrich Technology (Remote)
                         ETL from 5 source systems, forecasting models,
                         Tableau dashboards.

<span class="command">[2026-06-01]</span> MIGRATED    San Jose, CA.

<span class="command">[2026-06-13]</span> RELEASED    v25.0.0 live.
                         Status: actively seeking first full-time role.

<span class="command">[2026-11]</span>    CLOSED      Enrich Technology role complete.

<span class="command">[2026-11]</span>    MIGRATED    Back to Bengaluru, India.

<span class="command">[2026-12]</span>    DEPLOYED    AI Engineer @ Meetstream.ai
                         Building AI features at an early-stage startup.
                         Status: still seeking a full-time role.

<span class="command">[ACTIVE PROCESSES]</span>
◉ Biking           — wind in hair, zero traffic excuses
◉ Chess            — I will out-think you and be nice about it
◉ Baking           — the only pipeline I tune by smell
◉ Cooking          — Karnataka base. pineapple gojju on a Tuesday. no rules.
◉ Ultimate Frisbee — surprisingly aggressive for my height
◉ Basketball       — chaos on the court, structured off it
◉ Painting         — the original no-code project
◉ Embroidery       — precision work. patience loaded.
◉ Gardening        — I grow things. plants and codebases.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>`
  );
}

function buildVersionHtml() {
  return (
    `<div class="skills-category-title">COGSWORTH PROTOCOL - System Version</div>` +
    `<pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  Version:        25.0.0
  Status:         stable. took a minute. worth it.

  Operator:       Puja Sridhar
  Origin:         Bangalore → New Brunswick, NJ
  Current node:   Bengaluru, India

  Core modules:
    <span style="color:var(--color-accent);">◉ AI/ML Engineering      [ACTIVE]</span>
    <span style="color:var(--color-accent);">◉ Data Engineering       [LEARNING + SHIPPING]</span>
    <span style="color:var(--color-accent);">◉ Teaching &amp; Mentoring   [150 students. all survived.]</span>
    <span style="color:var(--color-accent);">◉ Distributed Systems    [ACTIVE - Airflow pipelines, WASM thread scheduler, parallel agents]</span>
    <span style="color:var(--color-accent);">◉ Pushups                [NEW. non-negotiable.]</span>
    <span style="color:var(--color-accent);">◉ Caffeine independence  [somehow achieved]</span>

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Type <span style="color:var(--color-accent);">'decisions'</span> — 6 real engineering tradeoffs with alternatives considered. Worth reading.
  Type <span style="color:var(--color-accent);">'diff'</span> to compare v24 and v25.
  Type <span style="color:var(--color-accent);">'patch notes'</span> for the release notes.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>`
  );
}

function buildAvailabilityHtml() {
  return (
    `<div class="skills-category-title">Availability</div>` +
    `Open to <span class="command">SWE</span>, <span class="command">AI</span>, and <span class="command">Data Engineering</span> roles.<br>` +
    `Location: <span class="command">Bengaluru, India</span> - open to roles in India and the US, and to remote<br>` +
    `Start date: <span class="command">available immediately</span>`
  );
}

function buildEducationHtml() {
  const items = portfolioData.education
    .map(
      (education) =>
        `<span class="command">${education.school}</span><br>${education.degree}<br><i>${education.details}</i>`
    )
    .join('<br><br>');

  return `<div class="skills-category-title">Education</div>${items}`;
}

function buildExperienceHtml() {
  const items = portfolioData.experience
    .map(
      (experience) =>
        `<span class="command">${experience.role}</span> @ ${experience.company} (${experience.period})<br>` +
        experience.desc.join('<br><br>')
    )
    .join('<br><br>');

  return `<div class="skills-category-title">Experience</div>${items}`;
}

const FEATURED_PROJECTS = {
  blackbox: {
    name: 'Agent Black Box',
    tagline: 'Analytics for a single agent run, from the trace file it already writes. No SDK, no vendor, no model calls',
    tech: 'Python · DuckDB · Claude Code + Codex CLI traces · Claude Code hooks',
    github: 'https://github.com/PujaSridhar/agent-blackbox',
    live: null,
    pipeline: [
      'Read a Claude Code or Codex CLI trace file as it is; nothing to install in the agent',
      'Load every event into DuckDB and rebuild the call graph, including subagents and resumed sessions',
      'Price each message by cache tier, so a long cached prefix being rebuilt shows up as cost',
      'Six detectors find wasted work (retry loops, edit thrash, error clusters and more) and price it',
      'Every report replays byte-identical from its own event store, checked in CI',
      'The same detectors run as a Claude Code hook that stops a retry loop while it happens',
    ],
    highlight:
      'Checked against 5,763 agent runs labelled by a published study: 82% of flagged turns were waste by the study\'s own judge (89.5% for retry loops), in under six seconds. Precise, not complete: it catches only part of the waste.',
  },
  'patch-race': {
    name: 'Patch Race',
    tagline: 'Red test in, verified fix out: several models race to fix one failing test, and your own tests pick the winner',
    tech: 'Python (standard library only) · Ollama · OpenAI-compatible streaming · Gemini / Fireworks AI lanes (optional) · single-file HTML race view',
    github: 'https://github.com/PujaSridhar/patch-race',
    live: null,
    pipeline: [
      'Run your test command once in a sandbox to capture the failure output and the source files it names',
      'Hand it to several lanes at once, each with its own approach: smallest change, root cause, edge cases, clean rewrite',
      'Apply each answer in a fresh sandbox copy of the project and run your real tests on it',
      'Reject edits to test files, paths outside the project, or code that is not in the file',
      'A red lane gets its new failure and tries again (up to --rounds); repeated attempts are caught before the tests rerun',
      'The first lane your tests prove wins; its diff is written into the project only when you press Apply',
    ],
    highlight:
      'A 7B model on a Mac laptop fixed the quick_cart demo in 19.7 s on round 1. The rupee-formatting demo is still unsolved, even by a 14B model on a GPU, whose 4 lanes took 207 s against 821 s back to back.',
  },
  openapply: {
    name: 'OpenApply',
    tagline: 'A free, open-source job search agent you run yourself. It drafts and pre-fills; you press Submit',
    tech: 'Python · SQLite · Playwright · Greenhouse, Lever, Ashby, SmartRecruiters + Workday public endpoints · read-only IMAP · Gemini / Groq / Ollama (optional) · system keyring',
    github: 'https://github.com/PujaSridhar/openapply',
    live: null,
    pipeline: [
      'Find open roles on company boards (Greenhouse, Lever, Ashby, SmartRecruiters, Workday) through their public endpoints',
      'Hard filters that always hold: title, seniority, location, citizenship or clearance, visa sponsorship, posting age',
      'Score each role against your resume, with the reasons and concerns behind every score',
      'Draft tailored bullets and answers that may reword your resume but never add to it, checked for numbers and skills it does not have',
      'Pre-fill the real application form page by page and stop before Submit; never ticks a box or answers demographic questions',
      'Track replies from your inbox over read-only IMAP, moving each application forward',
    ],
    highlight:
      'No subscription and no application credits: it runs on your own machine. The apply agent was tested on recorded forms, not yet in a live browser, and the README says so.',
  },
  finsight: {
    name: 'FinSight',
    tagline: 'Fine-tuned Mistral-7B that turns earnings press releases into structured JSON',
    tech: 'Python · Mistral-7B · QLoRA (PEFT, bitsandbytes) · Transformers · vLLM · FastAPI · SEC EDGAR + XBRL',
    github: 'https://github.com/PujaSridhar/finsight',
    live: null,
    pipeline: [
      'Pull earnings releases (8-K Item 2.02, Exhibit 99.1) from SEC EDGAR; keep the opening plus the income statement',
      'Label each release with the figures the company later filed in XBRL, plus year-ago and year-to-date distractor values',
      'Keep a release only if its labelled figures appear in the text; split train / validation / test by company',
      'QLoRA fine-tune of Mistral-7B-Instruct in 4-bit (a 16 GB T4, then an A100), loss on the JSON answer only',
      'Compare on 100 held-out releases: base 14%, base + 2 retrieved examples 68%, fine-tuned 94% fully right',
      'Serve with vLLM (about 1 s per release on an A100); a live watcher answers new filings and scores them against the later 10-Q',
      'Live run on 516 new releases: 90% fully right; it exposed made-up bank revenue, fixed by retraining with null labels (0% to 95% on unseen banks)',
    ],
    highlight:
      'Labels are free and checkable: the company files the same figures in XBRL weeks later. 94% fully right on unseen companies at about 1 s per release, against 68% for retrieval.',
  },
  silhouette: {
    name: 'Silhouette',
    tagline: 'A styling reasoning engine: a solver picks the outfit, rules explain why it works',
    tech: 'Python · OR-Tools CP-SAT · YAML rules engine · CIEDE2000 colour · JavaScript · Mask2Former (W1)',
    github: 'https://github.com/PujaSridhar/silhouette',
    live: null,
    pipeline: [
      'Garments and a body frame are described with explicit fields (rise, length, volume, structure, colour)',
      'Geometry turns each outfit into a visual break point and a lift score: how much longer the leg line reads',
      '18 rules written as YAML: hard constraints for feasibility, weighted soft rules for the score',
      'Exact solver enumerates every candidate (158 µs each); CP-SAT plans a week of outfits from one shared wardrobe',
      'Explanations are rendered from the rules that fired, with the numbers that made them fire',
      'Eval harness fits rule weights from ratings and only accepts weights that beat the hand-set ones out of sample',
    ],
    highlight:
      'A JavaScript port of the rules runs the interactive demo and replays 76 cases from the Python engine, matching all 76. Expert labels and the W1 garment segmenter are next.',
  },
  notary: {
    name: 'Notary',
    tagline: 'Admission control for agent memory: a lesson is kept only if it helps, breaks nothing and comes from a trusted source',
    tech: 'Python · MongoDB Atlas (Vector Search, transactions, change streams) · Atlas Agent Engine · Voyage AI · OpenAI · ElevenLabs · FastAPI',
    github: 'https://github.com/PujaSridhar/Notary',
    live: null,
    pipeline: [
      'A refund agent proposes lessons from its grouped failures, or they are pulled out of customer chats and calls',
      'Atlas Vector Search compares each candidate with lessons already quarantined, as a fast first check',
      'Run held-out, regression and adversarial suites with and without the lesson, three times each',
      'A deterministic grader checks every decision against hard business rules; no LLM judge',
      'Promote, reject or quarantine; a promotion or rollback is one multi-document transaction',
      'Trusted lessons live in Atlas Agent Engine procedural memory, where the gate is the only writer',
    ],
    highlight:
      'Of six lessons, it promoted the good one (held-out 18 to 42 of 42) and quarantined a near-identical draft that added 9 rule violations. A separate test of the gate showed what its suites could not see.',
  },
  'causal-crew': {
    name: 'Causal Crew',
    tagline: 'Checks whether a moved number is real, then gives every lead its own investigator and lets the evidence decide',
    tech: 'Python · DuckDB · Gemini via RocketRide · FastAPI · pandas · Cognee (optional memory)',
    github: 'https://github.com/PujaSridhar/CausalCrew',
    live: null,
    pipeline: [
      'Health check first: freshness, row counts, duplicate ids, null spikes, unit breaks; any failure stops the run',
      'A planner turns the biggest movers and matching changelog notes into leads; the LLM may add leads, never remove them',
      'Each lead gets its own investigator and its own DuckDB database, drilling down two levels in parallel',
      'A plain-Python judge checks noise, seasonality, consistency and timing, and merges overlapping leads',
      'The report shows the SQL behind every number; the LLM never writes a number or a verdict',
      'A learned investigation can be saved as a Rote Play that replays it with no LLM calls',
    ],
    highlight:
      'On 637,296 synthetic orders with a planted cause, it traces 58.9% of a 14.4% drop to new West customers on the day of a fee change, and rejects a seasonal email decoy.',
  },
  posthog: {
    name: 'PostHog Engineering Impact Dashboard',
    tagline: 'Production data pipeline: GitHub API → Airflow → dbt → FastAPI → Redis → React',
    tech: 'Python · Airflow · dbt · PostgreSQL · FastAPI · Redis · React · Vercel',
    github: 'https://github.com/PujaSridhar/posthog-impact-dashboard',
    live: 'https://posthog-impact-dashboard-pujasridhar2001.vercel.app/',
    pipeline: [
      'Airflow DAG extracts commits, PRs, reviews, issues from GitHub REST API daily at 2am UTC',
      'Raw data lands in PostgreSQL bronze layer (raw schema)',
      'dbt runs 6 models: 4 staging views (silver) + 2 mart tables (gold) — fct_engineer_impact and fct_engineer_weekly_trends',
      'FastAPI serves /api/leaderboard, /api/trends/:login, /api/team-summary, /api/pipeline-status',
      'Redis caches all endpoints with 5-min TTL, X-Cache HIT/MISS headers on every response',
      'React dashboard with recharts — leaderboard, trend charts, DNA score bars, badge logic',
    ],
    highlight: 'Impact score formula: PRs×8 + Changes Requested×4 + Reviews×3 + Issues×2 + Commits×1 + Approvals×1',
    screenshots: ['/projects/posthog/posthog.png', '/projects/posthog/posthog1.png', '/projects/posthog/posthog2.png'],
  },
  locallens: {
    name: 'LocalLens',
    tagline: 'Vibe-first city discovery — find places by atmosphere, not category',
    tech: 'FastAPI · React · Groq · Google Places API · Foursquare · WalkScore',
    github: 'https://github.com/PujaSridhar/LocalLens',
    live: 'https://local-lens-six.vercel.app/',
    pipeline: [
      'User submits a natural language query: "cozy indie cafe to work from near Alfama in Lisbon"',
      'Stage 1 — Groq LLM parses intent: extracts location, vibe keywords, venue category',
      'Stage 2 — Google Places API fetches real, live businesses at the parsed coordinates',
      'Stage 3 — Foursquare adds category depth; WalkScore adds walkability context',
      'Stage 4 — Groq agent scores each venue against the vibe, ranks them, generates a neighborhood snapshot',
      'React frontend renders curated shortlist + synthesized area summary',
    ],
    highlight: '4-stage agentic pipeline — no static data, all live API calls, real vibe matching',
    screenshots: ['/projects/locallens/localLens.png', '/projects/locallens/localLens1.png'],
  },
  lexai: {
    name: 'LexAI',
    tagline: 'Automated contract intelligence — 5-agent pipeline, 15–25 second full analysis',
    tech: 'Gemini 2.5 Flash · Vercel Serverless · React 18 (CDN) · Node.js',
    github: 'https://github.com/PujaSridhar/Lexai',
    live: 'https://lexai-gem.vercel.app/',
    pipeline: [
      'User uploads a PDF contract or pastes plain text',
      'Agent 1 (Triage) — classifies contract type: NDA, SaaS, Employment, etc.',
      'Agent 2 (Summary) — distills core obligations, parties, deadlines',
      'Agents 3 & 4 run in parallel — Clause Analyzer grades Fairness/Clarity/Completeness/Enforceability; Red Flag Detector hunts predatory terms',
      'Agent 5 (Negotiation) — generates counter-proposals and specific wording to use',
      'Report Engine compiles all agent outputs into a dashboard + downloadable HTML report',
    ],
    highlight:
      'Parallel agent execution (stages 3+4) cuts analysis time — full pipeline in 15–25s. Secure API key proxy via Vercel serverless.',
    screenshots: ['/projects/lexai/lexai.png', '/projects/lexai/lexai1.png'],
  },
  'neighborhood-watch': {
    name: 'AI Neighborhood Watch',
    tagline: 'Community safety platform with AI categorization and a two-voice podcast briefing',
    tech: 'Flask · PostgreSQL · Gemini · ElevenLabs · Leaflet.js · Tailwind · pydub',
    github: 'https://github.com/PujaSridhar/ai-neighborhood-watch',
    live: 'https://ai-neighborhood-watch.vercel.app/',
    pipeline: [
      'Neighbor submits an incident report via the Leaflet map interface',
      'Flask backend sends the text to Gemini, which auto-assigns a structured safety category',
      'Report stored in PostgreSQL with coordinates, timestamp, and AI-generated category tag',
      'Map renders color-coded markers by category for all users in real time',
      'Daily briefing endpoint: Gemini generates a two-character dialogue script (Ava + Mateo)',
      'ElevenLabs synthesizes separate voice segments; pydub stitches them into a broadcast-ready MP3',
    ],
    highlight:
      'Custom audio stitching pipeline with automatic single-voice fallback if a voice profile fails. X-Podcast-Hosts header drives avatar display on the frontend.',
    screenshots: ['/projects/neighborhood-watch/aineighborhood.png'],
  },
  'smart-doc-finder': {
    name: 'Smart Doc Finder',
    tagline: 'AI-powered semantic document search — find files by meaning, not keywords',
    tech: 'Python · Redis (Streams + Vector DB + Semantic Cache) · MongoDB · React · Docker',
    github: 'https://github.com/krshsl/smart-doc-finder',
    live: null,
    pipeline: [
      'Redis Streams monitors a document directory and catches new uploads the moment they arrive',
      'Python backend chunks files >4MB into contextual blocks to avoid API payload limits',
      'Each chunk is embedded via an AI model and stored in Redis Cloud Vector Search',
      'Document metadata (filename, timestamp, permissions) stored in MongoDB',
      'User types a natural language query in the React frontend',
      'Semantic cache checked first — if similar prompt was recent, returns instantly without recomputing',
      'Otherwise: query embedded → vector similarity match in Redis → results merged with MongoDB metadata → ranked list returned',
    ],
    highlight: 'Redis doing 3 jobs simultaneously: event streaming, vector database, and semantic cache — all in one service.',
    screenshots: ['/projects/smart-doc-finder/smartdoc.png', '/projects/smart-doc-finder/smartdoc1.png', '/projects/smart-doc-finder/smartdoc2.png', '/projects/smart-doc-finder/smartdoc3.png'],
  },
};

const OTHER_PROJECTS = {
  'systems-sandbox': {
    name: 'Systems Sandbox (sys namespace)',
    tagline: 'Low-level systems demos compiled to WASM and embedded live in the terminal',
    tech: 'C, WebAssembly, Emscripten, React',
    github: 'https://github.com/PujaSridhar/PujaSridhar.github.io',
    live: null,
    pipeline: [
      'Free-list malloc/free implementation backed by a static heap, with coalescing on free',
      'Mini shell supporting pipes, redirection, and a virtual filesystem',
      'Round-robin thread scheduler with deadlock visualization',
      'Each demo compiled with Emscripten (STANDALONE_WASM) and runs in-browser with a JS fallback',
    ],
    highlight: 'Type sys --alloc, sys --shell, or sys --threads to run these demos directly.',
  },
};

const ALL_PROJECTS = { ...FEATURED_PROJECTS, ...OTHER_PROJECTS };

function escapeText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatPostDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function buildBlogHtml(posts = blogPosts) {
  const header =
    `<div class="skills-category-title">Blog</div>` +
    `<a href="/blog/" class="link">pujasridhar.github.io/blog</a> · <a href="/blog/rss.xml" class="link">RSS</a>` +
    ` · <a href="${portfolioData.contact.medium}" target="_blank" rel="noreferrer" class="link">personal writing on Medium</a><br><br>`;

  if (!posts.length) {
    return `${header}total 0<br>No posts yet. The first one is on its way.`;
  }

  const items = posts
    .map(
      (post) =>
        `<span class="command">${formatPostDate(post.date)}</span> · ${post.readingMinutes} min` +
        (post.draft ? ' · <i>draft, local only</i>' : '') +
        `<br><a href="${post.path}" class="link">${escapeText(post.title)}</a><br>` +
        `${escapeText(post.description)}`
    )
    .join('<br><br>');

  return `${header}total ${posts.length}<br><br>${items}`;
}

function buildProjectsHtml() {
  const featured = Object.entries(FEATURED_PROJECTS)
    .map(([key, project]) => `<span class="command">projects ${key}</span><br>${project.tagline}`)
    .join('<br><br>');

  const other = portfolioData.projects
    .filter((project) => !project.featured)
    .map((project) => {
      const tagline = project.tagline || project.desc[0].replace(/<[^>]*>/g, '').trim();
      return `<span class="command">projects ${project.slug}</span><br>${tagline}`;
    })
    .join('<br><br>');

  return (
    `<div class="skills-category-title">Featured Projects</div>` +
    `${featured}<br><br>` +
    `<div class="skills-category-title">Other Work</div>` +
    `${other}<br><br>` +
    `Type <span class="command">projects [name]</span> for the full breakdown, stack, and live demo link.`
  );
}

function buildProjectDetailHtml(name) {
  const project = ALL_PROJECTS[name];
  if (project) {
    const pipelineSteps = project.pipeline
      .map((step, index) => `  <span class="command">[${index + 1}]</span> ${step}`)
      .join('<br>');

    const demoLine = project.live
      ? `Demo:   <a href="${project.live}" target="_blank" rel="noreferrer" class="link">${project.live}</a>`
      : 'Demo:   coming soon';

    const screenshotsHtml = project.screenshots?.length
      ? `<br><br><span class="command">Screenshots</span><br>` +
        `<div class="project-screenshots">${project.screenshots.map((src) => `<img src="${src}" alt="" class="project-screenshot" loading="lazy">`).join('')}</div>`
      : '';

    return (
      `<div class="skills-category-title">${project.name}</div>` +
      `<i>${project.tagline}</i><br><br>` +
      `<span class="command">Stack</span><br>${project.tech}<br><br>` +
      `<span class="command">Pipeline</span><br>${pipelineSteps}<br><br>` +
      `<span class="command">★</span> ${project.highlight}<br><br>` +
      `GitHub: <a href="${project.github}" target="_blank" rel="noreferrer" class="link">${project.github}</a><br>` +
      `${demoLine}` +
      screenshotsHtml
    );
  }

  const archived = portfolioData.projects.find((entry) => entry.slug === name && !entry.featured);
  if (archived) {
    return (
      `<div class="skills-category-title">${archived.name}</div>` +
      `<i>${archived.date}</i><br><br>` +
      `<span class="command">Stack</span><br>${archived.tech}<br><br>` +
      `${archived.desc.join('<br>')}<br><br>` +
      `GitHub: <a href="${archived.url}" target="_blank" rel="noreferrer" class="link">${archived.url}</a>`
    );
  }

  const available = [
    ...Object.keys(FEATURED_PROJECTS),
    ...portfolioData.projects.filter((entry) => !entry.featured).map((entry) => entry.slug),
  ].join(', ');
  return (
    `<span class="error">Project not found:</span> <span class="command">${name}</span><br>` +
    `Available: ${available}<br>` +
    `Type <span class="command">projects</span> for the full list.`
  );
}

function buildSkillsHtml() {
  let html = '<div class="skills-container"><div class="skills-category-title">Skills</div>';

  Object.entries(portfolioData.skills).forEach(([category, skills]) => {
    html += `<div class="skills-subcategory-title">${category}</div>`;
    html += '<div class="skills-grid">';
    skills.forEach((skill) => {
      html += `<div class="skill-box">${skill}</div>`;
    });
    html += '</div>';
  });

  html += '</div>';
  return html;
}

function buildLanguagesHtml() {
  const items = portfolioData.languages
    .map((language) => `<span class="command">${language.lang}:</span> ${language.proficiency}`)
    .join('<br>');

  return `<div class="skills-category-title">Languages</div>${items}`;
}

function buildCertificationsHtml() {
  const items = portfolioData.certifications
    .map((certification) => {
      const name = `<span class="command">${certification.name}</span>`;
      if (certification.url) {
        return `<a href="${certification.url}" class="link">${name}</a> - ${certification.issuer}`;
      }

      return `${name} - ${certification.issuer}`;
    })
    .join('<br><br>');

  return `<div class="skills-category-title">Certifications</div>${items}`;
}

function buildHackathonsHtml() {
  const items = portfolioData.hackathons
    .map(
      (h) =>
        `<span class="command">${h.name}</span> <span class="dim">${h.date} · ${h.team}</span><br>${h.desc}<br><a href="${h.url}" class="link" target="_blank" rel="noreferrer">GitHub →</a>`
    )
    .join('<br><br>');

  return `<div class="skills-category-title">Hackathons</div>${items}`;
}

function buildTalksHtml() {
  const items = portfolioData.talks
    .map((talk) => `<span class="command">"${talk.title}"</span><br><i>Presented at ${talk.venue}, ${talk.date}</i>`)
    .join('<br><br>');

  return `<div class="skills-category-title">Talks & Lectures</div>${items}`;
}

function buildLeadershipHtml() {
  const items = portfolioData.leadership
    .map(
      (role) =>
        `<span class="command">${role.role}</span> | ${role.org} (${role.period})<br>` +
        role.points.map((point) => `- ${point}`).join('<br>')
    )
    .join('<br><br>');

  return `<div class="skills-category-title">Leadership</div>${items}`;
}

function buildResumeHtml() {
  return (
    `<div class="skills-category-title">Resume</div>` +
    `Access my full resume here: <a href="${RESUME_URL}" class="link">PujaSridhar_Resume.pdf</a>`
  );
}

function buildContactHtml() {
  return (
    `<div class="skills-category-title">Contact</div>` +
    `Email: <a href="${EMAIL_HREF}" class="link">${portfolioData.contact.email}</a><br>` +
    `LinkedIn: <a href="${portfolioData.contact.linkedin}" class="link">${portfolioData.contact.linkedin}</a><br>` +
    `GitHub: <a href="${portfolioData.contact.github}" class="link">${portfolioData.contact.github}</a><br>` +
    `Medium: <a href="${portfolioData.contact.medium}" target="_blank" rel="noreferrer" class="link">${portfolioData.contact.medium}</a> (personal writing)<br>` +
    `Schedule: <a href="${CALENDLY_URL}" target="_blank" rel="noreferrer" class="link">${CALENDLY_URL}</a>`
  );
}

function buildSudoHireHtml() {
  return (
    `[sudo] password for hiring_manager: ••••••••<br><br>` +
    `I don't build things to have them on a resume.<br>` +
    `I build them because something was bothering me.<br><br>` +
    `Why are five agents running sequentially when they could finish in parallel and be done in 15 seconds? Why is Redis sitting there doing one job when it can clearly handle three? Why does "cafe" return every coffee shop in a two-mile radius when you asked for something specific?<br><br>` +
    `These questions turned into LexAI, Smart Doc Finder, LocalLens.<br>` +
    `Lately they're about agents: why a coding agent keeps paying for the same failed retry (Agent Black Box), how to pull four numbers out of an earnings release without mixing them up with last year's (FinSight), and what an agent should be allowed to remember (Notary).<br>` +
    `The questions before those turned into the data pipeline behind my own PostHog Engineering Impact Dashboard and a medical AI co-pilot I designed the safety boundaries for, after sitting down with nurses and a nutritionist to understand what "good" actually meant.<br><br>` +
    `I also compiled a memory allocator to WebAssembly at 2am once.<br>` +
    `Not for a job. Just to know I could.<br>` +
    `(Type <span class="command">sys --alloc</span> if you want to run it.)<br><br>` +
    `MS Computer Science, Rutgers. January 2026.<br>` +
    `Bengaluru, India. Available immediately.<br>` +
    `Looking for roles where intelligence and infrastructure actually have to talk to each other.<br><br>` +
    `Resume: <a href="${RESUME_URL}" target="_blank" rel="noreferrer" class="link">PujaSridhar_Resume.pdf</a><br>` +
    `Schedule: <a href="${CALENDLY_URL}" target="_blank" rel="noreferrer" class="link">Book time with me</a><br><br>` +
    `The terminal you're reading this in?<br>` +
    `I built that too.<br><br>` +
    `(Type <span class="command">decisions</span> if you want to see how I actually think through a tradeoff.)`
  );
}

function buildDiffHtml() {
  return (
    `<div class="skills-category-title">Diff: v24 → v25</div>` +
    `<pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- Academic A* / NLP coursework projects from 2022-2024
+ Production systems: PostHog dashboard, LocalLens, LexAI,
  AI Neighborhood Watch, Smart Doc Finder
+ Since then: Agent Black Box, FinSight, Patch Race, Notary,
  Causal Crew and OpenApply
+ Live WASM systems demos (allocator, shell, thread scheduler)
  compiled from C, embedded directly in the terminal
+ Migrated to React 19 + Vite, rebuilt the terminal UI from scratch
+ Added Cogsworth, a RAG-grounded assistant that answers questions
  about this portfolio instead of just rendering static text
+ Relocated from the East Coast to San Jose, CA,
  then back home to Bengaluru in November 2026
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>` +
    `At 24, I was optimizing for proof. At 25, I’m optimizing for clarity. The work is still ambitious, but now I care more about what a stranger can trust in the first thirty seconds than what sounds impressive on a slide. That change made the portfolio feel quieter, more honest, and a lot more like me.`
  );
}

function buildPatchNotesHtml() {
  return (
    `<div class="skills-category-title">v25.0.0 Patch Notes</div>` +
    `<pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
v25.0.0 — Quarter Century Deploy (June 2026)
  ADDED:   san_jose.env — relocated cross-country
           (retired Nov 2026: back on bengaluru.env)
  ADDED:   WASM systems demos — proof of low-level work
  ADDED:   RAG pipeline on Cogsworth — grounded AI, not hallucination
  REMOVED: imposter_syndrome.exe — deprecated after 25 years of evidence
  KNOWN BUGS: still makes chai too strong
              occasionally over-engineers the solution
              cannot stop adding features to this portfolio
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>`
  );
}

function buildDecisionsHtml() {
  return (
    `<div class="skills-category-title">Engineering Decisions</div>` +
    `<pre class="log-entry">━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
These are real tradeoffs made during implementation.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

<span class="command">[1] WASM allocator: static heap instead of mmap</span>

    WASM has no virtual memory. mmap doesn't exist in a
    STANDALONE_WASM build without POSIX emulation.
    Options: use Emscripten's full JS glue (adds ~100KB, requires
    a loader), or back the free-list with a static char array.
    Chose static array — same free-list semantics, zero runtime
    dependencies, loads directly with WebAssembly.instantiateStreaming.
    Tradeoff: fixed 1MB ceiling. Acceptable for a demo allocator;
    a production allocator would need a growth strategy.

<span class="command">[2] WASM build: STANDALONE_WASM + --no-entry vs default Emscripten</span>

    Default Emscripten output is a .wasm + .js glue pair.
    The JS glue handles memory setup, imports, and exports but
    adds a loading dependency that breaks on GitHub Pages without
    extra Vite config. STANDALONE_WASM=1 + --no-entry produces a
    single .wasm file with no JS glue. The JS side handles
    WebAssembly.instantiateStreaming directly, with a fallback to
    ArrayBuffer instantiation for browsers that block streaming.
    Tradeoff: manual memory pointer arithmetic in JS, but full
    control and zero extra files in the build.

<span class="command">[3] WASM timing: performance.now() on JS side, not clock_gettime in C</span>

    clock_gettime is a POSIX syscall. In STANDALONE_WASM it's
    either unavailable or requires a WASI import that adds
    complexity. performance.now() in the browser has sub-ms
    resolution and is available without any WASM imports.
    The benchmark function returns op count, not elapsed time —
    JS divides elapsed ms by ops to get ns/op. This is actually
    more accurate than in-WASM timing because it measures the
    full round-trip including JS→WASM call overhead.

<span class="command">[4] Airflow DAG: trigger_rule="all_done" on log task</span>

    Default Airflow trigger rule is "all_success" — if any
    upstream task fails, downstream tasks are skipped. For the
    pipeline_run logging task, skipping on failure is the worst
    outcome: you lose the failure record entirely. trigger_rule=
    "all_done" fires regardless of upstream state, so every run
    (success or partial failure) gets logged with accurate status
    and error details. The log task itself reads XCom counts and
    task states to determine final status.

<span class="command">[5] PostHog API: SQL in FastAPI vs reading from dbt mart tables</span>

    Two options: run ad-hoc SQL in FastAPI endpoints (flexible,
    no dbt dependency at query time), or read from pre-computed
    mart tables (fast reads, complexity in dbt layer).
    Used both deliberately. /api/leaderboard reads from raw schema
    with its own CTEs because it needs time-window filtering
    (?days=) that dbt's static tables don't support. The dbt mart
    tables (fct_engineer_impact) exist for the base case and as
    the source of truth for the impact formula. Redis caches both
    paths with SHA-256 keyed cache entries so the time-window
    params are part of the cache key.

<span class="command">[6] LexAI: parallel agent execution for stages 3+4</span>

    Sequential 5-agent pipeline would serialize all API calls.
    Clause analysis and red flag detection are independent —
    neither needs the other's output. Running them in parallel
    against Gemini cuts wall-clock time by roughly the duration
    of one of those calls. The Negotiation agent (stage 5) needs
    both outputs, so it waits on the parallel pair. This is a
    fork-join pattern: fan out where dependencies allow, rejoin
    before the next dependent stage.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</pre>`
  );
}

function buildAllHtml() {
  return [
    buildAboutHtml(),
    buildLogHtml(),
    buildVersionHtml(),
    buildDecisionsHtml(),
    buildEducationHtml(),
    buildExperienceHtml(),
    buildProjectsHtml(),
    buildHackathonsHtml(),
    buildSkillsHtml(),
    buildLanguagesHtml(),
    buildCertificationsHtml(),
    buildTalksHtml(),
    buildLeadershipHtml(),
    buildResumeHtml(),
    buildContactHtml(),
  ].join('<br><br>');
}

export function getCommandEntries(command) {
  if (command.startsWith('projects ')) {
    return [makeOutputEntry(buildProjectDetailHtml(command.slice('projects '.length).trim()))];
  }

  switch (command) {
    case 'cogsworth --version':
      return [makeOutputEntry(buildVersionHtml())];
    case 'availability':
      return [makeOutputEntry(buildAvailabilityHtml())];
    case 'diff':
      return [makeOutputEntry(buildDiffHtml())];
    case 'patch notes':
      return [makeOutputEntry(buildPatchNotesHtml())];
    case 'sys --help':
      return [makeOutputEntry(buildSysHelpHtml())];
    case 'diagnostics':
      return [
        makeOutputEntry(
          `<div class="skills-category-title">[DIAGNOSTICS]</div>` +
            `Run <span class="command">diagnostics</span> or <span class="command">sys --status</span> in the terminal for live runtime stats.`
        ),
      ];
    case 'help':
      return [makeOutputEntry(buildHelpHtml())];
    case 'about':
      return [makeOutputEntry(buildAboutHtml())];
    case 'log':
      return [makeOutputEntry(buildLogHtml())];
    case 'education':
      return [makeOutputEntry(buildEducationHtml())];
    case 'experience':
      return [makeOutputEntry(buildExperienceHtml())];
    case 'projects':
      return [makeOutputEntry(buildProjectsHtml())];
    case 'blog':
      return [makeOutputEntry(buildBlogHtml())];
    case 'skills':
      return [makeOutputEntry(buildSkillsHtml())];
    case 'languages':
      return [makeOutputEntry(buildLanguagesHtml())];
    case 'certifications':
      return [makeOutputEntry(buildCertificationsHtml())];
    case 'hackathons':
      return [makeOutputEntry(buildHackathonsHtml())];
    case 'talks':
      return [makeOutputEntry(buildTalksHtml())];
    case 'leadership':
      return [makeOutputEntry(buildLeadershipHtml())];
    case 'resume':
      return [makeOutputEntry(buildResumeHtml())];
    case 'contact':
      return [makeOutputEntry(buildContactHtml())];
    case 'contact --schedule':
      return [
        makeOutputEntry(
          `<div class="skills-category-title">Schedule</div>` +
            `Book time here: <a href="${CALENDLY_URL}" target="_blank" rel="noreferrer" class="link">${CALENDLY_URL}</a>`
        ),
      ];
    case 'creator':
      return [makeOutputEntry(
        `<div class="creator-portrait-wrapper">` +
          `<img src="/headshot.png" alt="Puja Sridhar" class="creator-portrait">` +
          `<div class="creator-caption">Puja Sridhar — Software &amp; AI Engineer</div>` +
        `</div>`
      )];
    case 'sudo hire':
      return [makeOutputEntry(buildSudoHireHtml())];
    case 'decisions':
      return [makeOutputEntry(buildDecisionsHtml())];
    case 'all':
      return [makeOutputEntry(buildAllHtml())];
    case 'clear':
      return [getBootEntry()];
    default:
      if (command.startsWith('sys')) {
        return [makeOutputEntry(buildSysHelpHtml(command.slice(4).trim() || 'sys'))];
      }
      if (command.startsWith('projects ')) {
        return [makeOutputEntry(buildProjectDetailHtml(command.slice(9).trim()))];
      }
      return null;
  }
}
