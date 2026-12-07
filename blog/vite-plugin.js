// Vite plugin that adds the blog to the site.
//
// - `npm run build` writes dist/blog/index.html, one dist/blog/<slug>/index.html
//   per post, dist/blog/rss.xml and dist/sitemap.xml.
// - `npm run dev` serves the same pages live from blog/posts/, drafts included,
//   so a post can be previewed at http://localhost:5173/blog/<slug>/.
// - The React app imports `virtual:blog-index` for the post list (titles,
//   dates, descriptions; no post bodies), which the terminal's `blog` command
//   and the standard view's Blog tab read.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBlogFiles, loadPosts, postSummaries } from './lib.js';

const BLOG_DIR = path.dirname(fileURLToPath(import.meta.url));
const POSTS_DIR = path.join(BLOG_DIR, 'posts');
const CSS_FILE = path.join(BLOG_DIR, 'blog.css');

const VIRTUAL_ID = 'virtual:blog-index';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

export function blog() {
  let includeDrafts = false;

  const readCss = () => fs.readFileSync(CSS_FILE, 'utf8');

  return {
    name: 'portfolio-blog',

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

      devServer.middlewares.use((req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (url !== '/sitemap.xml' && url !== '/blog' && !url.startsWith('/blog/')) return next();

        if (url === '/blog') {
          res.statusCode = 301;
          res.setHeader('Location', '/blog/');
          res.end();
          return;
        }

        let files;
        try {
          files = buildBlogFiles(loadPosts(POSTS_DIR, { includeDrafts: true }), readCss());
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
        res.end(body);
      });
    },

    generateBundle() {
      const files = buildBlogFiles(loadPosts(POSTS_DIR, { includeDrafts: false }), readCss());
      for (const [fileName, source] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
