import { portfolioData } from '../../portfolio-data.js';
import { OWN_MODEL_DOWNLOAD, OWN_MODEL_ID } from '../utils/cogsworthLocal.js';

export const PROMPT_TEXT = 'Cogsworth@linux ~ % ';
export { CALENDLY_URL, EMAIL_HREF, RESUME_URL } from './links.js';

export { DEFAULT_THEME, THEMES } from './themes.js';


export const COMMAND_NAMES = [
  'cogsworth --version',
  ...(OWN_MODEL_ID ? ['cogsworth --model'] : []),
  'availability',
  'download resume',
  'diff',
  'patch notes',
  'sys --alloc',
  'sys --threads',
  'sys --shell',
  'sys --status',
  'sys --help',
  'diagnostics',
  'theme --list',
  'help',
  'man',
  'about',
  'log',
  'education',
  'experience',
  'projects',
  ...portfolioData.projects.map((project) => `projects ${project.slug}`),
  'blog',
  'skills',
  'languages',
  'certifications',
  'hackathons',
  'talks',
  'leadership',
  'resume',
  'contact',
  'contact --schedule',
  'creator',
  'sudo hire',
  'decisions',
  'all',
  'clear',
];

export const COMMAND_GROUPS = [
  {
    title: 'About this site',
    commands: ['cogsworth --version', ...(OWN_MODEL_ID ? ['cogsworth --model'] : []), 'diff', 'patch notes', 'decisions', 'diagnostics', 'theme --list', 'creator'],
  },
  {
    title: 'Portfolio',
    commands: ['about', 'experience', 'education', 'projects', 'blog', 'hackathons', 'skills', 'languages', 'certifications', 'talks', 'leadership'],
  },
  {
    title: 'Systems demos',
    commands: ['sys --alloc', 'sys --threads', 'sys --shell', 'sys --status'],
  },
  {
    title: 'Contact & hiring',
    commands: ['contact', 'contact --schedule', 'availability', 'resume', 'download resume', 'sudo hire'],
  },
  {
    title: 'Terminal',
    commands: ['help', 'man', 'log', 'all', 'clear'],
  },
];

export const COMMAND_MANUALS = {
  'cogsworth --model': {
    summary: "Try Puja's own fine-tuned model, running in your browser.",
    usage: 'cogsworth --model [on|off]',
    description: `Without an argument, explains the model. "on" downloads it (${OWN_MODEL_DOWNLOAD}, once) and lets it answer; replies it can't back with the portfolio fall back to the engine. "off" returns to the default assistant. On phones and mobile data it asks first; "on --anyway" downloads regardless.`,
  },
  'cogsworth --version': {
    summary: 'Show the current Cogsworth release metadata.',
    usage: 'cogsworth --version',
    description: 'Prints the v25 release number, launch date, and current runtime status.',
  },
  availability: {
    summary: 'Show current job search availability.',
    usage: 'availability',
    description: 'Shows open role types, preferred location setup, and immediate start status.',
  },
  'download resume': {
    summary: 'Download the resume PDF without leaving the terminal.',
    usage: 'download resume',
    description: 'Triggers a browser download for the latest resume and prints the direct file link.',
  },
  diff: {
    summary: 'Show what changed between the last two release markers.',
    usage: 'diff',
    description: 'Summarizes the visible changes between v24 and v25 in plain English.',
  },
  'patch notes': {
    summary: 'Show the v25 release notes.',
    usage: 'patch notes',
    description: 'Lists the v25.0.0 release notes, including the main upgrades and the known footguns.',
  },
  sys: {
    summary: 'List available sys namespace commands.',
    usage: 'sys --help',
    description: 'Shows the supported systems-portfolio subcommands and what each one demonstrates. Equivalent to sys --help.',
  },
  'sys --alloc': {
    summary: 'Preview allocator benchmark work.',
    usage: 'sys --alloc',
    description: 'Reserved sys namespace entry for the custom allocator benchmark view.',
  },
  'sys --threads': {
    summary: 'Preview threading and concurrency work.',
    usage: 'sys --threads',
    description: 'Reserved sys namespace entry for the threads and synchronization demo view.',
  },
  'sys --shell': {
    summary: 'Preview the shell demo workspace.',
    usage: 'sys --shell',
    description: 'Reserved sys namespace entry for the mini shell demo linked against the allocator project.',
  },
  'sys --status': {
    summary: 'Print live terminal diagnostics.',
    usage: 'sys --status',
    description: 'Prints the same one-shot diagnostics block as diagnostics, using live browser and session stats.',
  },
  'sys --help': {
    summary: 'List available sys namespace commands.',
    usage: 'sys --help',
    description: 'Shows the supported systems-portfolio subcommands and what each one demonstrates.',
  },
  diagnostics: {
    summary: 'Print live terminal diagnostics.',
    usage: 'diagnostics',
    description: 'Prints a one-shot health block with actual runtime stats from the current browser session.',
  },
  'theme --list': {
    summary: 'Show all available colour themes.',
    usage: 'theme --list',
    description: 'Lists every built-in theme by name. Use theme [name] to apply one. Your choice is remembered.',
  },
  help: {
    summary: 'Show available commands and usage guidance.',
    usage: 'help',
    description:
      'Lists the built-in terminal commands and reminds visitors that they can also ask natural-language questions.',
  },
  man: {
    summary: 'Display a manual page for a built-in command.',
    usage: 'man [command]',
    description:
      'Opens a Unix-style manual page with the command summary, usage, and behavior. Example: man projects',
  },
  about: {
    summary: 'Print the personal background section.',
    usage: 'about',
    description: 'Shows Puja Sridhar’s story, interests, and current academic direction.',
  },
  log: {
    summary: 'View career and life system log.',
    usage: 'log',
    description: 'Prints a chronological deployment log of career events, milestones, and active background processes.',
  },
  education: {
    summary: 'Show academic history.',
    usage: 'education',
    description: 'Prints degree, school, graduation, and GPA details.',
  },
  experience: {
    summary: 'Show professional experience.',
    usage: 'experience',
    description: 'Lists internships, teaching roles, and day-to-day impact across positions.',
  },
  projects: {
    summary: 'List all projects with descriptions and links.',
    usage: 'projects [name]',
    description:
      'Without an argument, shows Featured Projects and Other Work with one-line descriptions and links. ' +
      'With a name, shows the full deep-dive: stack, pipeline, GitHub, and live demo where available. ' +
      `Names: ${portfolioData.projects.map((project) => project.slug).join(', ')}`,
  },
  skills: {
    summary: 'Show technical skill categories.',
    usage: 'skills',
    description: 'Displays grouped skills across languages, frameworks, tools, and domains.',
  },
  languages: {
    summary: 'Show spoken languages.',
    usage: 'languages',
    description: 'Prints language fluency information.',
  },
  certifications: {
    summary: 'Show certifications and credentials.',
    usage: 'certifications',
    description: 'Lists certifications with issuers and links where available.',
  },
  hackathons: {
    summary: 'Show hackathon projects.',
    usage: 'hackathons',
    description: 'Lists hackathons participated in, what was built, team size, and links.',
  },
  talks: {
    summary: 'Show talks and presentations.',
    usage: 'talks',
    description: 'Prints speaking engagements, lecture topics, and venues.',
  },
  leadership: {
    summary: 'Show leadership roles.',
    usage: 'leadership',
    description: 'Lists organizations, roles, and measurable leadership contributions.',
  },
  blog: {
    summary: 'List blog posts.',
    usage: 'blog',
    description: 'Lists posts newest first with dates and one-line summaries. Each title opens the post; the full blog lives at /blog/ with an RSS feed at /blog/rss.xml.',
  },
  resume: {
    summary: 'Open the latest resume.',
    usage: 'resume',
    description: 'Shows a direct link to the current hosted PDF resume.',
  },
  contact: {
    summary: 'Show contact links.',
    usage: 'contact',
    description: 'Prints email, LinkedIn, GitHub and Medium contact paths.',
  },
  'contact --schedule': {
    summary: 'Open the scheduling link directly.',
    usage: 'contact --schedule',
    description: 'Shows the Calendly link so recruiters can book time without hunting for it.',
  },
  creator: {
    summary: 'Show the signature ASCII creator card.',
    usage: 'creator',
    description: 'Renders the portfolio’s ASCII art easter egg.',
  },
  'sudo hire': {
    summary: 'Print the strongest quick case for hiring Puja.',
    usage: 'sudo hire',
    description: 'Outputs a concise hiring pitch with resume and scheduling links.',
  },
  decisions: {
    summary: 'Show real engineering tradeoffs behind the work.',
    usage: 'decisions',
    description:
      'Six concrete implementation decisions with alternatives considered and tradeoffs made — WASM constraints, Airflow task design, parallel agent execution, caching strategy.',
  },
  all: {
    summary: 'Print all portfolio sections in sequence.',
    usage: 'all',
    description: 'Outputs the full portfolio content as one long terminal session.',
  },
  clear: {
    summary: 'Clear the terminal output and reboot the shell.',
    usage: 'clear',
    description: 'Resets terminal history and restarts the boot message.',
  },
};
