// Turns the Markdown files in blog/posts/ into static pages.
//
// Everything here runs at build time (or in the dev server), never in the
// visitor's browser. Each post becomes its own plain HTML file at
// /blog/<slug>/, so link previews on LinkedIn, Hacker News, Reddit, Slack and
// the like see the post's own title, description and image without running
// any JavaScript.

import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { DEFAULT_THEME, THEMES } from '../src/constants/themes.js';

export const SITE_URL = 'https://pujasridhar.github.io';
export const BLOG_PATH = '/blog/';
export const AUTHOR = 'Puja Sridhar';
export const BLOG_TITLE = 'Puja Sridhar // Blog';
export const BLOG_DESCRIPTION =
  'Notes from building things: what I made, what broke, and what I learned fixing it.';
export const DEFAULT_IMAGE = `${SITE_URL}/og-image.png?v=2`;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

// A small reader for the "---" block at the top of a post. It understands the
// handful of shapes a post needs:
//   title: Some title
//   tags: [agents, python]
//   draft: true
export function parseFrontMatter(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { data: {}, body: text };
  }

  const data = {};
  for (const rawLine of match[1].split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    const rawValue = line.slice(colon + 1).trim();

    if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
      data[key] = rawValue
        .slice(1, -1)
        .split(',')
        .map((item) => unquote(item))
        .filter(Boolean);
    } else if (rawValue === 'true' || rawValue === 'false') {
      data[key] = rawValue === 'true';
    } else {
      data[key] = unquote(rawValue);
    }
  }

  return { data, body: match[2] };
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z0-9#]+;/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function createMarkdownRenderer() {
  const marked = new Marked({ gfm: true });
  const seen = new Map();

  marked.use({
    hooks: {
      preprocess(markdown) {
        seen.clear();
        return markdown;
      },
    },
    renderer: {
      // Headings get an id and a "#" link, so a section can be shared directly.
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const base = slugify(inner) || 'section';
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        const id = count ? `${base}-${count}` : base;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${inner}</h${depth}>\n`;
      },
      // Links that leave the site open in a new tab.
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const external = /^https?:\/\//i.test(href) && !href.startsWith(SITE_URL);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        const target = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(href)}"${titleAttr}${target}>${inner}</a>`;
      },
      image({ href, title, text }) {
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${titleAttr} loading="lazy">`;
      },
    },
  });

  return marked;
}

const markdown = createMarkdownRenderer();

export function renderMarkdown(body) {
  return markdown.parse(body);
}

export function readingMinutes(body) {
  const words = body.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export function postUrl(slug) {
  return `${SITE_URL}${BLOG_PATH}${slug}/`;
}

function absoluteUrl(value) {
  if (!value) return DEFAULT_IMAGE;
  if (/^https?:\/\//i.test(value)) return value;
  return `${SITE_URL}${value.startsWith('/') ? '' : '/'}${value}`;
}

// Reads one post file and checks it has what a page and a link preview need.
export function parsePost(fileName, source) {
  const slug = path.basename(fileName, '.md');
  const { data, body } = parseFrontMatter(source);
  const problems = [];

  if (!SLUG_PATTERN.test(slug)) {
    problems.push('file name must be lowercase words joined by dashes, like my-first-post.md');
  }
  if (!data.title) problems.push('missing "title"');
  if (!data.description) problems.push('missing "description" (used for link previews and RSS)');
  if (!data.date || !DATE_PATTERN.test(data.date) || Number.isNaN(Date.parse(`${data.date}T00:00:00Z`))) {
    problems.push('missing or invalid "date" (use YYYY-MM-DD)');
  }
  if (data.updated && (!DATE_PATTERN.test(data.updated) || Number.isNaN(Date.parse(`${data.updated}T00:00:00Z`)))) {
    problems.push('invalid "updated" (use YYYY-MM-DD)');
  }

  if (problems.length) {
    throw new Error(`blog/posts/${fileName}: ${problems.join('; ')}`);
  }

  return {
    slug,
    title: data.title,
    description: data.description,
    date: data.date,
    updated: data.updated || null,
    tags: Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [],
    image: absoluteUrl(data.image),
    draft: data.draft === true,
    readingMinutes: readingMinutes(body),
    url: postUrl(slug),
    path: `${BLOG_PATH}${slug}/`,
    html: renderMarkdown(body),
  };
}

// Every post in a folder, newest first. Files starting with "_" are skipped,
// so _template.md never becomes a page. Drafts are left out unless asked for.
export function loadPosts(postsDir, { includeDrafts = false } = {}) {
  if (!fs.existsSync(postsDir)) return [];

  const posts = fs
    .readdirSync(postsDir)
    .filter((file) => file.endsWith('.md') && !file.startsWith('_'))
    .map((file) => parsePost(file, fs.readFileSync(path.join(postsDir, file), 'utf8')))
    .filter((post) => includeDrafts || !post.draft);

  return posts.sort((a, b) => (a.date === b.date ? a.slug.localeCompare(b.slug) : b.date.localeCompare(a.date)));
}

// What the terminal and the standard view need: no post bodies.
export function postSummaries(posts) {
  return posts.map(({ slug, title, description, date, tags, readingMinutes: minutes, path: postPath, draft }) => ({
    slug,
    title,
    description,
    date,
    tags,
    readingMinutes: minutes,
    path: postPath,
    draft,
  }));
}

export function formatDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

// Runs in <head> before anything is drawn: applies the colour theme and
// light/dark choice the visitor picked on the site, so a page never flashes
// the default colours first. Used by the blog pages and by index.html.
export const THEME_BOOT_MARKER = 'data-theme-boot';

export function themeBootScript() {
  const themes = Object.fromEntries(
    Object.entries(THEMES).map(([key, theme]) => [key, { light: theme.light, dark: theme.dark }])
  );
  return `<script ${THEME_BOOT_MARKER}>(function(){try{var T=${JSON.stringify(themes).replace(/</g, '\\u003c')},s=localStorage,t=T[s.getItem('cogsworth-theme')]||T[${JSON.stringify(DEFAULT_THEME)}],d=s.getItem('darkMode')==='true',v=d?t.dark:t.light,r=document.documentElement;for(var k in v)r.style.setProperty(k,v[k]);if(d)r.classList.add('dark')}catch(e){}})();</script>`;
}

// The JS and CSS the build made for the blog pages (see vite-plugin.js).
// With none (tests), the pages are still complete, readable HTML.
const NO_ASSETS = { scripts: [], styles: [], preloads: [] };

function assetTags(assets = NO_ASSETS) {
  return [
    ...(assets.styles || []).map((href) => `    <link rel="stylesheet" crossorigin href="${escapeHtml(href)}">`),
    ...(assets.preloads || []).map((href) => `    <link rel="modulepreload" crossorigin href="${escapeHtml(href)}">`),
    ...(assets.scripts || []).map((src) => `    <script type="module" crossorigin src="${escapeHtml(src)}"></script>`),
  ].join('\n');
}

function headTags({ title, description, url, image, type, extra = '', assets }) {
  return `    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="author" content="${AUTHOR}">
    <meta name="theme-color" content="#5A6050">
    <link rel="canonical" href="${escapeHtml(url)}">
    <link rel="alternate" type="application/rss+xml" title="${escapeHtml(BLOG_TITLE)}" href="${SITE_URL}${BLOG_PATH}rss.xml">

    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="Puja Sridhar">
    <meta property="og:url" content="${escapeHtml(url)}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:image" content="${escapeHtml(image)}">
${extra}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(image)}">

    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Courier+Prime&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap" rel="stylesheet">
    ${themeBootScript()}
${assetTags(assets)}`;
}

// The same frame as the main site: the moving network and scanlines behind,
// the header with name, clock, weather and icons (drawn by src/blog/page.jsx),
// and one card that scrolls, like the standard view's.
function pageShell({ head, prompt, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
${head}
</head>
<body class="p-4 md:p-8 blog-body">
  <canvas id="network-canvas" aria-hidden="true"></canvas>
  <div id="scanlines"></div>

  <div id="root">
    <div class="terminal-container w-full max-w-4xl mx-auto">
      <div id="blog-header">
        <div id="contact-icons-wrapper">
          <div id="contact-icons-container">
            <div id="status-bar" class="flex items-center gap-4 ml-4"><a id="site-name" class="blog-fallback-home" href="/">Puja Sridhar</a></div>
          </div>
        </div>
      </div>

      <main id="gui-mode" class="blog-page w-full rounded-lg shadow-2xl shadow-stone-500/20 p-8 overflow-y-auto" tabindex="-1">
${prompt ? `        <div class="blog-prompt"><span class="prompt-live">Cogsworth@linux <a href="/" class="blog-crumb" title="Back to the site">~</a>/<a href="${BLOG_PATH}" class="blog-crumb">blog</a> %</span> <span class="command">${prompt}</span></div>
` : ''}${body}
        <div id="gui-footer">&copy; ${new Date().getUTCFullYear()} ${AUTHOR}. All rights reserved. | <a href="${BLOG_PATH}rss.xml" class="link">RSS</a> | <a href="/" class="link">Back to the site</a></div>
      </main>
    </div>
  </div>
</body>
</html>
`;
}

function tagList(tags) {
  if (!tags.length) return '';
  return `<span class="blog-tags">${tags.map((tag) => `<span class="blog-tag">#${escapeHtml(tag)}</span>`).join(' ')}</span>`;
}

function draftBadge(post) {
  return post.draft ? '<span class="blog-draft">draft · only shown in npm run dev</span>' : '';
}

export function renderIndexPage(posts, assets) {
  const items = posts.length
    ? posts
        .map(
          (post) => `      <li class="blog-item">
        <div class="blog-item-meta"><time datetime="${post.date}">${formatDate(post.date)}</time> · ${post.readingMinutes} min read ${draftBadge(post)}</div>
        <a class="blog-item-title link" href="${post.path}">${escapeHtml(post.title)}</a>
        <p class="blog-item-desc">${escapeHtml(post.description)}</p>
        ${tagList(post.tags)}
      </li>`
        )
        .join('\n')
    : `      <li class="blog-empty">No posts yet. The first one is on its way. <a class="link" href="${BLOG_PATH}rss.xml">Follow the RSS feed</a> to hear when it's up.</li>`;

  return pageShell({
    head: headTags({
      title: BLOG_TITLE,
      description: BLOG_DESCRIPTION,
      url: `${SITE_URL}${BLOG_PATH}`,
      image: DEFAULT_IMAGE,
      type: 'website',
      assets,
    }),
    body: `        <div class="gui-identity">
          <h1 class="gui-identity-name">Blog</h1>
          <p class="gui-identity-title">${escapeHtml(BLOG_DESCRIPTION)}</p>
        </div>
        <ul class="blog-list blog-reading">
${items}
        </ul>`,
  });
}

export function renderPostPage(post, assets) {
  const published = `${post.date}T00:00:00Z`;
  const extra = [
    `    <meta property="article:published_time" content="${published}">`,
    post.updated ? `    <meta property="article:modified_time" content="${post.updated}T00:00:00Z">` : '',
    `    <meta property="article:author" content="${AUTHOR}">`,
    ...post.tags.map((tag) => `    <meta property="article:tag" content="${escapeHtml(tag)}">`),
    `    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.description,
      datePublished: published,
      dateModified: post.updated ? `${post.updated}T00:00:00Z` : published,
      author: { '@type': 'Person', name: AUTHOR, url: SITE_URL },
      image: post.image,
      mainEntityOfPage: post.url,
    }).replace(/</g, '\\u003c')}</script>`,
  ]
    .filter(Boolean)
    .join('\n');

  const updated = post.updated
    ? ` · updated <time datetime="${post.updated}">${formatDate(post.updated)}</time>`
    : '';

  return pageShell({
    head: headTags({
      title: `${post.title} — Puja Sridhar`,
      description: post.description,
      url: post.url,
      image: post.image,
      type: 'article',
      extra,
      assets,
    }),
    body: `      <nav class="blog-crumbs"><a class="blog-crumb" href="/">Home</a> <span class="blog-muted">/</span> <a class="blog-crumb" href="${BLOG_PATH}">Blog</a></nav>
      <article class="blog-post blog-reading">
        <header class="blog-post-header">
          <h1 class="blog-title gui-identity-name">${escapeHtml(post.title)}</h1>
          <div class="blog-item-meta"><time datetime="${post.date}">${formatDate(post.date)}</time>${updated} · ${post.readingMinutes} min read ${draftBadge(post)}</div>
          ${tagList(post.tags)}
        </header>
        <div class="blog-prose">
${post.html}
        </div>
      </article>
      <nav class="blog-post-nav"><a class="link" href="${BLOG_PATH}">&larr; All posts</a></nav>`,
  });
}

// The page GitHub Pages shows for any address that doesn't exist, in the
// same frame and theme as everything else.
export function renderNotFoundPage(assets) {
  const head = `    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Page not found — Puja Sridhar</title>
    <meta name="robots" content="noindex">
    <meta name="theme-color" content="#5A6050">
    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="icon" type="image/svg+xml" href="/favicon.svg">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Courier+Prime&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap" rel="stylesheet">
    ${themeBootScript()}
${assetTags(assets)}`;

  return pageShell({
    head,
    prompt: `cd <span id="missing-path"></span>`,
    body: `        <div class="gui-identity">
          <h1 class="gui-identity-name">Page not found</h1>
          <p class="gui-identity-title"><span class="error">cd: no such file or directory.</span> The link may be old or mistyped.</p>
        </div>
        <ul class="blog-list blog-not-found">
          <li><a class="link" href="/">cd ~</a> <span class="blog-muted">· back to the terminal</span></li>
          <li><a class="link" href="${BLOG_PATH}">cd ~/blog</a> <span class="blog-muted">· all posts</span></li>
        </ul>
        <script>(function(){var p=location.pathname;try{p=decodeURI(p)}catch(e){}document.getElementById('missing-path').textContent=p})();</script>`,
  });
}

// The post body as it should appear in the RSS feed, for readers and for
// dev.to / Hashnode RSS import: every link and image is a full https:// URL,
// and the "#" link before each heading is dropped.
export function feedHtml(post) {
  return post.html
    .replace(/<a class="anchor" href="#[^"]*" aria-hidden="true">#<\/a>/g, '')
    .replace(/(href|src)="#([^"]*)"/g, (_, attr, hash) => `${attr}="${post.url}#${hash}"`)
    .replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, attr, rest) => `${attr}="${SITE_URL}/${rest}"`)
    .replace(/(href|src)="(?![a-z][a-z0-9+.-]*:|\/\/)([^"]+)"/gi, (_, attr, rest) => `${attr}="${new URL(rest, post.url).href}"`);
}

function cdata(text) {
  return `<![CDATA[${String(text).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

export function renderRss(posts) {
  const latest = posts[0]?.updated || posts[0]?.date;
  const items = posts
    .map(
      (post) => `    <item>
      <title>${escapeHtml(post.title)}</title>
      <link>${post.url}</link>
      <guid isPermaLink="true">${post.url}</guid>
      <pubDate>${new Date(`${post.date}T00:00:00Z`).toUTCString()}</pubDate>
      <dc:creator>${AUTHOR}</dc:creator>
      <description>${escapeHtml(post.description)}</description>
      <content:encoded>${cdata(feedHtml(post))}</content:encoded>
${post.tags.map((tag) => `      <category>${escapeHtml(tag)}</category>`).join('\n')}
    </item>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeHtml(BLOG_TITLE)}</title>
    <link>${SITE_URL}${BLOG_PATH}</link>
    <description>${escapeHtml(BLOG_DESCRIPTION)}</description>
    <language>en</language>
    <atom:link href="${SITE_URL}${BLOG_PATH}rss.xml" rel="self" type="application/rss+xml" />
${latest ? `    <lastBuildDate>${new Date(`${latest}T00:00:00Z`).toUTCString()}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
}

export function renderSitemap(posts) {
  const urls = [
    { loc: `${SITE_URL}/`, changefreq: 'monthly', priority: '1.0' },
    { loc: `${SITE_URL}${BLOG_PATH}`, changefreq: 'weekly', priority: '0.8' },
    ...posts.map((post) => ({ loc: post.url, lastmod: post.updated || post.date, priority: '0.7' })),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (url) => `  <url>
    <loc>${url.loc}</loc>${url.lastmod ? `\n    <lastmod>${url.lastmod}</lastmod>` : ''}${url.changefreq ? `\n    <changefreq>${url.changefreq}</changefreq>` : ''}
    <priority>${url.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
}

// Every file the blog adds to the site, keyed by its path under dist/.
// `assets` are the built script and stylesheets each page loads.
export function buildBlogFiles(posts, assets = NO_ASSETS) {
  const files = {
    'blog/index.html': renderIndexPage(posts, assets),
    'blog/rss.xml': renderRss(posts),
    'sitemap.xml': renderSitemap(posts),
    '404.html': renderNotFoundPage(assets),
  };
  for (const post of posts) {
    files[`blog/${post.slug}/index.html`] = renderPostPage(post, assets);
  }
  return files;
}
