import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {readFileSync} from 'fs';
import {defineConfig, loadEnv, type Plugin} from 'vite';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf-8'),
) as {version: string};

/**
 * Injects the package.json version into index.html and exposes it to the app.
 * Keeping the version in one place stops the UI from advertising a stale build.
 */
function versionPlugin(version: string): Plugin {
  return {
    name: 'nexus-version',
    transformIndexHtml(html) {
      return html
        .replaceAll('%APP_VERSION%', version)
        .replace('</head>', `    <meta name="nexus-version" content="${version}" />\n  </head>`);
    },
  };
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const isEmbedMode = mode === 'embed' || process.env.EMBED_MODE === 'true';
  
  return {
    // Default to the site root: GitHub Pages passes VITE_BASE_URL=/Nexus-IDE/.
    // Tauri, Capacitor, Docker and Vercel all serve from the root.
    base: env.VITE_BASE_URL || '/',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [react(), tailwindcss(), versionPlugin(pkg.version)],
    build: {
      rollupOptions: {
        output: {
          // Library builds must keep a predictable entry filename so the
          // Pages deploy and embed guide can reference nexus-embed.es.js.
          entryFileNames: isEmbedMode ? 'nexus-embed.es.js' : `assets/[name]-[hash].js`,
          chunkFileNames: `assets/[name]-[hash].js`,
          assetFileNames: `assets/[name]-[hash].[ext]`,
          // The embed build is consumed as a single <script type="module"> URL,
          // so it must not depend on sibling chunk files.
          inlineDynamicImports: isEmbedMode,
          manualChunks: isEmbedMode ? undefined : (id) => {
            if (id.includes('node_modules')) {
              if (id.includes('monaco-editor')) return 'monaco';
              if (id.includes('three') || id.includes('pixi') || id.includes('mermaid')) return 'graphics';
              if (id.includes('xterm')) return 'terminal';
              return 'vendor';
            }
          },
        }
      },
      // Generate web component build for embed mode
      lib: isEmbedMode ? {
        entry: path.resolve(import.meta.dirname, 'src/embed.tsx'),
        name: 'NexusIDE',
        fileName: (format) => `nexus-embed.${format}.js`,
        formats: ['es']
      } : undefined,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // The app is exposed through Arena's proxied preview hostname rather than
      // localhost. Vite must accept that hostname when running behind the
      // full-stack Express server.
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      headers: {
        // Required for v86 SharedArrayBuffer (x86 emulator)
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
      },
    },
    preview: {
      base: env.VITE_BASE_URL || '/',
      headers: {
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
      },
    },
    optimizeDeps: {
      exclude: ['@xterm/xterm', '@xterm/addon-fit'],
    },
  };
});
