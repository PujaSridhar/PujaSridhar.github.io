import fs from 'node:fs';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildBlogFiles,
  loadPosts,
  parseFrontMatter,
  parsePost,
  renderMarkdown,
  renderRss,
  SITE_URL,
  themeBootScript,
} from './lib.js';
import { THEMES } from '../src/constants/themes.js';

const POST = `---
title: Why my agent kept retrying
description: A loop I found in my own traces, and the fix.
date: 2026-12-10
tags: [agents, "python"]
---

## The loop

Some \`code\` and a [link](https://example.com).

## The loop

Again.
`;

function tempPosts(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-posts-'));
  for (const [name, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), body);
  }
  return dir;
}

describe('parseFrontMatter', () => {
  it('reads strings, lists and booleans', () => {
    const { data, body } = parseFrontMatter('---\ntitle: "Hi: there"\ntags: [a, b]\ndraft: true\n---\nBody');
    expect(data).toEqual({ title: 'Hi: there', tags: ['a', 'b'], draft: true });
    expect(body).toBe('Body');
  });

  it('treats a file without front matter as all body', () => {
    expect(parseFrontMatter('# Hello').data).toEqual({});
  });
});

describe('parsePost', () => {
  it('builds a post with a stable URL from the file name', () => {
    const post = parsePost('why-my-agent-kept-retrying.md', POST);
    expect(post.slug).toBe('why-my-agent-kept-retrying');
    expect(post.url).toBe(`${SITE_URL}/blog/why-my-agent-kept-retrying/`);
    expect(post.tags).toEqual(['agents', 'python']);
    expect(post.draft).toBe(false);
  });

  it('names what is missing', () => {
    expect(() => parsePost('bad.md', '---\ntitle: x\n---\nhi')).toThrow(/description.*date/);
  });

  it('rejects file names that would make awkward URLs', () => {
    expect(() => parsePost('My Post.md', POST)).toThrow(/file name/);
  });
});

describe('renderMarkdown', () => {
  it('gives headings unique ids and opens outside links in a new tab', () => {
    const html = renderMarkdown('## The loop\n\n## The loop\n\n[x](https://example.com)');
    expect(html).toContain('id="the-loop"');
    expect(html).toContain('id="the-loop-1"');
    expect(html).toContain('target="_blank"');
  });
});

describe('loadPosts', () => {
  it('sorts newest first, skips _files and leaves drafts out by default', () => {
    const dir = tempPosts({
      'older.md': POST.replace('2026-12-10', '2026-12-01'),
      'newer.md': POST,
      'wip.md': POST.replace('tags:', 'draft: true\ntags:'),
      '_template.md': 'not a post',
    });
    expect(loadPosts(dir).map((post) => post.slug)).toEqual(['newer', 'older']);
    expect(loadPosts(dir, { includeDrafts: true }).map((post) => post.slug)).toContain('wip');
  });

  it('returns nothing for a missing folder', () => {
    expect(loadPosts(path.join(os.tmpdir(), 'no-such-blog-folder'))).toEqual([]);
  });

  it('keeps the bundled sample post a draft, so it never goes live', () => {
    const postsDir = path.join(path.dirname(new URL(import.meta.url).pathname), 'posts');
    expect(loadPosts(postsDir).map((post) => post.slug)).not.toContain('sample-post');
  });
});

describe('buildBlogFiles', () => {
  it('writes a page per post with its own link preview tags', () => {
    const post = parsePost('why-my-agent-kept-retrying.md', POST);
    const files = buildBlogFiles([post]);
    const page = files['blog/why-my-agent-kept-retrying/index.html'];

    expect(page).toContain('<meta property="og:title" content="Why my agent kept retrying — Puja Sridhar">');
    expect(page).toContain('<meta property="og:description" content="A loop I found in my own traces, and the fix.">');
    expect(page).toContain(`<link rel="canonical" href="${SITE_URL}/blog/why-my-agent-kept-retrying/">`);
    expect(page).toContain('og:image');
    expect(files['blog/index.html']).toContain('href="/blog/why-my-agent-kept-retrying/"');
    expect(files['sitemap.xml']).toContain(`${SITE_URL}/blog/why-my-agent-kept-retrying/`);
    expect(files['sitemap.xml']).toContain(`<loc>${SITE_URL}/</loc>`);
  });

  it('escapes titles so a stray < or quote cannot break the page', () => {
    const post = parsePost('x.md', POST.replace('Why my agent kept retrying', 'A <b> "quoted" title'));
    const page = buildBlogFiles([post])['blog/x/index.html'];
    expect(page).toContain('A &lt;b&gt; &quot;quoted&quot; title');
  });

  it('uses the same frame as the site: header, background, card and footer', () => {
    const page = buildBlogFiles([parsePost('p.md', POST)])['blog/p/index.html'];
    expect(page).toContain('<body class="p-4 md:p-8 blog-body">');
    expect(page).toContain('<canvas id="network-canvas"');
    expect(page).toContain('<div id="scanlines"></div>');
    expect(page).toContain('class="terminal-container w-full max-w-4xl mx-auto"');
    expect(page).toContain('<div id="blog-header">');
    expect(page).toContain('<main id="gui-mode" class="blog-page w-full rounded-lg shadow-2xl shadow-stone-500/20 p-8');
    expect(page).toContain('<div id="gui-footer">');
    expect(page).toContain('data-theme-boot');
  });

  it('shows posts in a reading layout, without the terminal prompt', () => {
    const files = buildBlogFiles([parsePost('p.md', POST)]);
    const page = files['blog/p/index.html'];
    expect(page).not.toContain('Cogsworth@linux');
    expect(page).toContain('<article class="blog-post blog-reading">');
    expect(page).toContain('<nav class="blog-crumbs">');
    expect(page).toContain('&larr; All posts');
    expect(page).toContain('family=Source+Serif+4');
    expect(files['blog/index.html']).not.toContain('Cogsworth@linux');
    expect(files['blog/index.html']).toContain('<ul class="blog-list blog-reading">');
  });

  it('links the built script and stylesheets, site styles first', () => {
    const page = buildBlogFiles([], {
      scripts: ['/assets/blog-1.js'],
      styles: ['/assets/style-1.css', '/assets/blog-1.css'],
      preloads: ['/assets/react-1.js'],
    })['blog/index.html'];
    const site = page.indexOf('href="/assets/style-1.css"');
    const blogCss = page.indexOf('href="/assets/blog-1.css"');
    expect(site).toBeGreaterThan(page.indexOf('data-theme-boot'));
    expect(blogCss).toBeGreaterThan(site);
    expect(page).toContain('<link rel="modulepreload" crossorigin href="/assets/react-1.js">');
    expect(page).toContain('<script type="module" crossorigin src="/assets/blog-1.js"></script>');
  });

  it('writes no separate blog.css now that the build bundles it', () => {
    expect(Object.keys(buildBlogFiles([]))).not.toContain('blog/blog.css');
  });

  it('writes a not-found page in the same frame, kept out of search results', () => {
    const page = buildBlogFiles([])['404.html'];
    expect(page).toContain('Page not found');
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).toContain('<main id="gui-mode"');
    expect(page).toContain('data-theme-boot');
  });

  it('shows an empty list page before the first post', () => {
    expect(buildBlogFiles([])['blog/index.html']).toContain('No posts yet');
  });
});

describe('renderRss', () => {
  it('lists each post with its permanent link', () => {
    const rss = renderRss([parsePost('why-my-agent-kept-retrying.md', POST)]);
    expect(rss).toContain(`<guid isPermaLink="true">${SITE_URL}/blog/why-my-agent-kept-retrying/</guid>`);
    expect(rss).toContain('<category>agents</category>');
  });

  it('carries the full post with absolute links, for dev.to and Hashnode import', () => {
    const post = parsePost(
      'p.md',
      POST + '\n![chart](/blog/images/chart.png)\n\n[repo](/projects) [up](#the-loop) [rel](notes/) [ext](https://example.com)\n'
    );
    const rss = renderRss([post]);
    expect(rss).toContain('<content:encoded><![CDATA[');
    expect(rss).toContain(`src="${SITE_URL}/blog/images/chart.png"`);
    expect(rss).toContain(`href="${SITE_URL}/projects"`);
    expect(rss).toContain(`href="${SITE_URL}/blog/p/#the-loop"`);
    expect(rss).toContain(`href="${SITE_URL}/blog/p/notes/"`);
    expect(rss).toContain('href="https://example.com"');
    expect(rss).not.toContain('class="anchor"');
  });
});

describe('themeBootScript', () => {
  function run(saved) {
    const styles = {};
    const classes = new Set();
    const code = themeBootScript().replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
    vm.runInNewContext(code, {
      localStorage: { getItem: (key) => (key in saved ? saved[key] : null) },
      document: {
        documentElement: {
          style: { setProperty: (key, value) => (styles[key] = value) },
          classList: { add: (name) => classes.add(name) },
        },
      },
    });
    return { styles, classes };
  }

  it('applies the theme and dark mode saved on the site before the page is drawn', () => {
    const { styles, classes } = run({ 'cogsworth-theme': 'mulberry', darkMode: 'true' });
    expect(styles).toEqual(THEMES.mulberry.dark);
    expect(classes.has('dark')).toBe(true);
  });

  it('falls back to the default light theme for a first visit or an unknown theme', () => {
    expect(run({}).styles).toEqual(THEMES.ivory.light);
    expect(run({ 'cogsworth-theme': 'nope' }).styles).toEqual(THEMES.ivory.light);
  });
});
