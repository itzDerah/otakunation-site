// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages project sites are served from /<repository>/, not the domain root.
// Local development keeps the root path so the existing preview URLs still work.
const isGitHubPages = process.env.DEPLOY_TARGET === 'github-pages';
const [owner, repository] = (process.env.GITHUB_REPOSITORY ?? '').split('/');

// Canonical production origin (the A1 server behind nginx + Let's Encrypt).
const CANONICAL_ORIGIN = 'https://otakunation.dpdns.org';

// Server-only routes: admin, dynamic content, JSON API. They are injected
// only into the Node build so the static GitHub Pages build stays untouched.
const SERVER_ROUTES = [
  ['/news', './src/ssr/pages/news/index.astro'],
  ['/news/[slug]', './src/ssr/pages/news/[slug].astro'],
  ['/events', './src/ssr/pages/events/index.astro'],
  ['/events/[slug]', './src/ssr/pages/events/[slug].astro'],
  ['/opportunities', './src/ssr/pages/opportunities/index.astro'],
  ['/opportunities/[slug]', './src/ssr/pages/opportunities/[slug].astro'],
  ['/gallery', './src/ssr/pages/gallery/index.astro'],
  ['/gallery/[slug]', './src/ssr/pages/gallery/[slug].astro'],
  ['/p/[slug]', './src/ssr/pages/p/[slug].astro'],
  ['/admin/login', './src/ssr/pages/admin/login.astro'],
  ['/admin', './src/ssr/pages/admin/index.astro'],
  ['/admin/posts', './src/ssr/pages/admin/posts/index.astro'],
  ['/admin/posts/new', './src/ssr/pages/admin/posts/new.astro'],
  ['/admin/posts/[id]', './src/ssr/pages/admin/posts/[id].astro'],
  ['/admin/media', './src/ssr/pages/admin/media.astro'],
  ['/api/news', './src/ssr/pages/api/news.json.ts'],
  ['/api/admin/login', './src/ssr/pages/api/admin/login.ts'],
  ['/api/admin/logout', './src/ssr/pages/api/admin/logout.ts'],
  ['/api/admin/posts', './src/ssr/pages/api/admin/posts.ts'],
  ['/api/admin/posts/[id]', './src/ssr/pages/api/admin/posts/[id].ts'],
  ['/api/admin/preview', './src/ssr/pages/api/admin/preview.ts'],
  ['/api/admin/upload', './src/ssr/pages/api/admin/upload.ts'],
  ['/api/admin/media/[id]', './src/ssr/pages/api/admin/media/[id].ts'],
  ['/uploads/[file]', './src/ssr/pages/uploads/[file].ts'],
];

function serverRoutes() {
  return {
    name: 'otakunation-server-routes',
    hooks: {
      /** @param {{ injectRoute: (route: { pattern: string; entrypoint: string }) => void }} api */
      'astro:config:setup': ({ injectRoute }) => {
        for (const [pattern, entrypoint] of SERVER_ROUTES) {
          injectRoute({ pattern, entrypoint });
        }
      },
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: isGitHubPages && owner ? `https://${owner.toLowerCase()}.github.io` : CANONICAL_ORIGIN,
  base: isGitHubPages && repository ? `/${repository}` : undefined,
  adapter: isGitHubPages ? undefined : node({ mode: 'standalone' }),
  integrations: isGitHubPages ? [] : [serverRoutes()],
  vite: {
    plugins: [tailwindcss()],
  },
});
