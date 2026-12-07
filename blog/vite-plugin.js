// Vite plugin that adds the blog to the site.
//
// - `npm run build` writes dist/blog/index.html, one dist/blog/<slug>/index.html
//   per post, dist/blog/rss.xml, dist/sitemap.xml and dist/404.html (the
//   not-found page, in the site's own look).
// - `npm run dev` serves the same pages live from blog/posts/, drafts included,
//   so a post can be previewed at http://localhost:5173/blog/<slug>/.
// - Every blog page loads src/blog/page.jsx and the site's own CSS, so it has
//   the same header, background and theme as the rest of the site. The build
//   bundles that script with the app and links its hashed files in each page.
// - index.html and the blog pages get a small script that applies the saved
//   theme before anything is drawn, so no page flashes the default colours.
// - The React app imports `virtual:blog-index` for the post list (titles,
//   dates, descriptions; no post bodies), which the terminal's `blog` command
//   and the standard view's Blog tab read.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { THEME_BOOT_MARKER, buildBlogFiles, loadPosts, postSummaries, themeBootScript } from './lib.js';

const BLOG_DIR = path.dirname(fileURLToPath(import.meta.url));
const POSTS_DIR = path.join(BLOG_DIR, 'posts');
const PAGE_ENTRY = path.resolve(BLOG_DIR, '../src/blog/page.jsx');
const DEV_ASSETS = { scripts: ['/src/blog/page.jsx'], styles: [], preloads: [] };

const VIRTUAL_ID = 'virtual:blog-index';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

export function blog() {
  let includeDrafts = false;

  return {
    name: 'portfolio-blog',

    // Build the blog pages' script alongside the app.
    config(userConfig, { command }) {
      if (command !== 'build') return null;
      const root = path.resolve(userConfig.root || process.cwd());
      return {
        build: {
          rollupOptions: {
            input: {
              main: path.join(root, 'index.html'),
              blog: PAGE_ENTRY,
            },
          },
        },
      };
    },

    // Apply the saved theme on the main page before it is drawn.
    transformIndexHtml(html) {
      if (html.includes(THEME_BOOT_MARKER)) return html;
      // Right after the viewport tag: ahead of the stylesheets and scripts,
      // but late enough that the charset tag stays at the very top.
      const viewport = html.match(/<meta name="viewport"[^>]*>\n?/);
      if (!viewport) return html.replace('</head>', `${themeBootScript()}\n</head>`);
      const at = viewport.index + viewport[0].length;
      return `${html.slice(0, at)}    ${themeBootScript()}\n${html.slice(at)}`;
    },

    configResolved(config) {
      includeDrafts = config.command === 'serve' && config.mode !== 'test';
    },

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },

    load(id) {
      if (id !== RESOLVED_ID) return null;
      const posts = loadPosts(POSTS_DIR, { includeDrafts });
      return `export const blogPosts = ${JSON.stringify(postSummaries(posts))};`;
    },

    configureServer(devServer) {
      devServer.watcher.add(POSTS_DIR);

      // Reload the post list in the app when a post is added or edited.
      const refresh = (file) => {
        if (!file.startsWith(POSTS_DIR)) return;
        const module = devServer.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) devServer.moduleGraph.invalidateModule(module);
        devServer.ws.send({ type: 'full-reload' });
      };
      devServer.watcher.on('add', refresh);
      devServer.watcher.on('change', refresh);
      devServer.watcher.on('unlink', refresh);

      devServer.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (url !== '/sitemap.xml' && url !== '/404.html' && url !== '/blog' && !url.startsWith('/blog/')) return next();

        if (url === '/blog') {
          res.statusCode = 301;
          res.setHeader('Location', '/blog/');
          res.end();
          return;
        }

        let files;
        try {
          files = buildBlogFiles(loadPosts(POSTS_DIR, { includeDrafts: true }), DEV_ASSETS);
        } catch (error) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(String(error.message || error));
          return;
        }

        let key = url.replace(/^\//, '');
        if (key.endsWith('/')) key += 'index.html';
        const body = files[key];
        if (body === undefined) return next();

        res.setHeader('Content-Type', CONTENT_TYPES[path.extname(key)] || 'text/plain; charset=utf-8');
        // HTML pages go through Vite like index.html does, which adds its
        // client and React's refresh hook so the page script runs in dev.
        res.end(key.endsWith('.html') ? await devServer.transformIndexHtml(url, body) : body);
      });
    },

    generateBundle(_options, bundle) {
      const files = buildBlogFiles(loadPosts(POSTS_DIR, { includeDrafts: false }), pageAssets(bundle));
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

// The hashed script, the stylesheets it needs and the chunks it imports, as
// written by this build.
export function pageAssets(bundle) {
  const chunks = Object.values(bundle).filter((item) => item.type === 'chunk');
  const entry = chunks.find((chunk) => chunk.isEntry && chunk.facadeModuleId === PAGE_ENTRY);
  if (!entry) {
    throw new Error('blog: the build did not include src/blog/page.jsx');
  }

  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const styles = new Set();
  const preloads = new Set();
  const visit = (chunk, seen = new Set()) => {
    if (!chunk || seen.has(chunk.fileName)) return;
    seen.add(chunk.fileName);
    // Imported chunks first, so the site's style.css comes before blog.css.
    for (const imported of chunk.imports || []) {
      preloads.add(`/${imported}`);
      visit(byName.get(imported), seen);
    }
    for (const css of chunk.viteMetadata?.importedCss || []) styles.add(`/${css}`);
  };
  visit(entry);

  return { scripts: [`/${entry.fileName}`], styles: [...styles], preloads: [...preloads] };
}
