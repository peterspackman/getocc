import {tokyoNightDay, tokyoNightStorm} from './src/theme/prism-tokyo-night';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const repoUrl = 'https://github.com/peterspackman/getocc';

const config: Config = {
  title: 'OCC',
  tagline: 'Open Computational Chemistry',
  favicon: 'img/favicon.ico',

  // Opt into all Docusaurus v4 behaviour ahead of time. In 3.10 this also
  // turns on every `future.faster` flag (Rspack/SWC/Lightning CSS, requires
  // @docusaurus/faster) and disables the MDX v1 compatibility shims.
  // See https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true,
  },

  url: 'https://getocc.xyz',
  baseUrl: '/',
  trailingSlash: false,

  // Only used by `docusaurus deploy` (GitHub Pages fallback). Production is
  // served from Cloudflare Workers, see wrangler.jsonc.
  organizationName: 'peterspackman',
  projectName: 'getocc',
  deploymentBranch: 'gh-pages',

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'throw',
      onBrokenMarkdownImages: 'throw',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: `${repoUrl}/tree/main/`,
          remarkPlugins: [remarkMath],
          rehypePlugins: [rehypeKatex],
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ['rss', 'atom'],
            xslt: true,
          },
          editUrl: `${repoUrl}/tree/main/`,
          onInlineTags: 'warn',
          onInlineAuthors: 'warn',
          onUntruncatedBlogPosts: 'warn',
          remarkPlugins: [remarkMath],
          rehypePlugins: [rehypeKatex],
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  // Keep this in sync with the katex version pulled in by rehype-katex
  // (node_modules/katex/package.json) and regenerate the integrity hash:
  //   curl -fsSL <href> | openssl dgst -sha384 -binary | openssl base64 -A
  stylesheets: [
    {
      href: 'https://cdn.jsdelivr.net/npm/katex@0.16.45/dist/katex.min.css',
      type: 'text/css',
      integrity:
        'sha384-UA8juhPf75SzzAMA/4fo3yOU7sBJ0om7SCD2GHq0fZqZco6tr1UCV7nUbk9J90JM',
      crossorigin: 'anonymous',
    },
  ],

  plugins: [
    // Dev server only: COOP/COEP headers so SharedArrayBuffer works for the
    // threaded WASM build. Production headers live in static/_headers.
    './plugins/headers-plugin.js',
    // C++ API reference at /api, from plugins/occ-api/data (bun run gen:api).
    './plugins/occ-api/index.ts',
  ],

  themeConfig: {
    image: 'img/occ_light.png',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'OCC',
      logo: {
        alt: 'OCC Logo',
        src: 'img/occ_light.png',
        srcDark: 'img/occ_dark.png',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docs',
          position: 'left',
          label: 'Docs',
        },
        {type: 'docSidebar', sidebarId: 'examples', position: 'left', label: 'Examples'},
        {type: 'docSidebar', sidebarId: 'commands', position: 'left', label: 'Commands'},
        {
          type: 'dropdown',
          label: 'API',
          position: 'left',
          items: [
            {label: 'C++', to: '/api?lang=cpp'},
            {label: 'Python', to: '/api?lang=python'},
            {label: 'JavaScript', to: '/api?lang=js'},
            {label: 'Lua', to: '/api?lang=lua'},
            {
              label: 'Python docstrings (pdoc)',
              href: 'pathname:///api/python/occpy.html',
              target: '_blank',
            },
            {
              label: 'JavaScript playground',
              to: '/api-playground',
            },
          ],
        },
        {to: '/blog', label: 'Blog', position: 'left'},
        {to: '/try', label: 'Try OCC', position: 'left'},
        {
          to: '/docs/references',
          label: 'Cite',
          position: 'right',
        },
        {
          to: 'https://github.com/peterspackman/occ',
          label: 'GitHub',
          position: 'right',
        },
        {
          to: 'https://github.com/peterspackman/occ/releases',
          label: 'Releases',
          position: 'right',
        },
        {
          to: 'https://doi.org/10.5281/zenodo.10703204',
          label: 'Zenodo',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {label: 'Docs', to: '/docs/intro'},
        {label: 'Commands', to: '/docs/cli/overview'},
        {label: 'Examples', to: '/docs/examples'},
        {label: 'API reference', to: '/api'},
        {label: 'Python API', href: 'pathname:///api/python/occpy.html'},
        {label: 'JS playground', to: '/api-playground'},
        {label: 'PyPI', href: 'https://pypi.org/project/occpy/'},
        {label: 'npm', href: 'https://www.npmjs.com/package/@peterspackman/occjs'},
        {label: 'GitHub', href: 'https://github.com/peterspackman/occ'},
        {label: 'Zenodo', href: 'https://doi.org/10.5281/zenodo.10703204'},
        {label: 'CrystalExplorer', href: 'https://crystalexplorer.net/'},
        {label: 'Wavefunction calculator', href: 'https://prs.wiki/utilities/wavefunction-calculator'},
        {label: 'Blog', to: '/blog'},
      ],
      copyright: 'occ is free software, released under the LGPL-3.0.',
    },
    prism: {
      // Code blocks sit on the same surface colour as the rest of the cells.
      theme: {...tokyoNightDay, plain: {...tokyoNightDay.plain, backgroundColor: '#f6f7fa'}},
      darkTheme: {...tokyoNightStorm, plain: {...tokyoNightStorm.plain, backgroundColor: '#16161e'}},
      additionalLanguages: ['lua'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
