import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { blog, pageAssets } from './vite-plugin.js';

const ENTRY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/blog/page.jsx');

describe('pageAssets', () => {
  it('finds the blog script, its chunks and stylesheets, site styles first', () => {
    const bundle = {
      'assets/blog-1.js': {
        type: 'chunk',
        fileName: 'assets/blog-1.js',
        isEntry: true,
        facadeModuleId: ENTRY,
        imports: ['assets/shared-1.js'],
        viteMetadata: { importedCss: new Set(['assets/blog-1.css']) },
      },
      'assets/shared-1.js': {
        type: 'chunk',
        fileName: 'assets/shared-1.js',
        imports: [],
        viteMetadata: { importedCss: new Set(['assets/style-1.css']) },
      },
    };
    expect(pageAssets(bundle)).toEqual({
      scripts: ['/assets/blog-1.js'],
      styles: ['/assets/style-1.css', '/assets/blog-1.css'],
      preloads: ['/assets/shared-1.js'],
    });
  });

  it('fails the build loudly if the blog script is missing', () => {
    expect(() => pageAssets({})).toThrow(/src\/blog\/page.jsx/);
  });
});

describe('transformIndexHtml', () => {
  it('puts the theme script right after the viewport tag, once', () => {
    const plugin = blog();
    const html = '<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="x">\n<link rel="stylesheet" href="a.css">\n</head>';
    const out = plugin.transformIndexHtml(html);
    expect(out.indexOf('data-theme-boot')).toBeGreaterThan(out.indexOf('viewport'));
    expect(out.indexOf('data-theme-boot')).toBeLessThan(out.indexOf('a.css'));
    expect(plugin.transformIndexHtml(out)).toBe(out);
  });
});
