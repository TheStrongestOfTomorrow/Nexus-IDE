# Running Nexus IDE Locally

The GitHub Pages demo at <https://thestrongestoftomorrow.github.io/Nexus-IDE/> is a
**limited static preview**. It can host the editor, Monaco, themes, BYOK AI
providers, collaboration, and workspaces, but it cannot send the
`Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` response headers
that `SharedArrayBuffer` requires. Without those headers the Alpine Linux VM,
the v86 x86 terminal, and Node.js WebContainers stay hidden.

Running Nexus IDE on your own machine takes about two minutes and unlocks the
full IDE.

---

## Requirements

| Tool | Minimum | Notes |
| :--- | :--- | :--- |
| Node.js | **20.19+** | Node 22 LTS recommended (Vite 8 requirement) |
| npm | 10+ | Ships with Node |
| Git | any recent | Only needed for the source install |

Optional:

- Rust stable + platform webview libraries for the Tauri desktop build
  ([prerequisites](https://v2.tauri.app/start/prerequisites/)).
- Java 17 + Android SDK for the Capacitor Android build.
- Docker for the container workflow.

---

## Option 1 — Run from source (recommended)

```bash
git clone https://github.com/TheStrongestOfTomorrow/Nexus-IDE.git
cd Nexus-IDE

npm ci          # reproducible install from package-lock.json
npm start       # Express + Vite on http://localhost:3000
```

`npm start` serves the app through `server.ts` and opens
`http://localhost:3000`. The server sends the COOP/COEP headers, so
`crossOriginIsolated` is `true` and the terminal and WebContainers are
available.

Useful commands:

```bash
npm run dev        # same server, explicit development mode
npm run lint       # oxlint
npm run typecheck  # tsc --noEmit
npm run build      # production bundle in dist/
npm run check      # lint + typecheck + build
```

### Ports and host

```bash
PORT=4000 HOST=127.0.0.1 npm start
```

`PORT` defaults to `3000`; `HOST` defaults to `0.0.0.0`. Put shared settings in
`.env` (copy `.env.example`). Nothing is required for the static app; OAuth and
the collaboration relay are optional.

---

## Option 2 — Docker

```bash
docker compose up -d --build
# open http://localhost:3000, health check at /api/health
```

Or without Compose:

```bash
docker build -t nexus-ide .
docker run --rm -p 3000:3000 nexus-ide
```

The container runs the compiled bundle behind the bundled Express server, so
the isolation headers are present.

---

## Option 3 — Static build only

```bash
npm run build
npx serve dist -p 3000
```

This is enough to explore the editor. To get the terminal you must serve the
build with these headers:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Netlify, Render, Cloudflare Pages, and a reverse proxy such as nginx can set
them. Plain GitHub Pages cannot.

---

## Desktop and mobile

```bash
npm run tauri:dev      # desktop development window
npm run tauri:build    # native installer for the current OS

npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

---

## Troubleshooting

### The page is blank / white

1. **Hard reload** the tab (`Ctrl/Cmd + Shift + R`). The GitHub Pages preview
   deliberately unregisters its service worker now, but a worker cached by an
   older deploy can survive until it is removed.
2. Open DevTools → **Application** → **Service Workers** and click
   **Unregister**, then **Storage** → **Clear site data**, and reload.
3. Check the browser console. A blocked `cdn.jsdelivr.net` request used to delay
   startup; Pyodide now loads only when you run a Python file. If your network
   blocks that CDN, Python support will report a load failure while the rest of
   the IDE keeps working.
4. If the boot screen stays on "A required script failed to load", an extension
   or proxy is blocking a chunk. Try an incognito window or run locally.

### `crossOriginIsolated` is `false` / terminal hidden

The page is being served without COOP/COEP headers. Use `npm start`, Docker, or
a host that can set response headers. This is expected on GitHub Pages.

### Port 3000 is already in use

```bash
PORT=3001 npm start
```

### `npm ci` fails on Node 20.18 or older

Vite 8 requires Node **20.19+**. Upgrade Node (`nvm install 22 && nvm use 22`).

### Ollama does not connect

The server proxy only reaches loopback (`localhost`, `127.0.0.1`, `::1`) by
default. For a remote Ollama box, list its origin in `OLLAMA_ALLOWED_URLS`
(comma-separated, full origin such as `http://192.168.1.20:11434`).

---

## Where things live

| Path | Purpose |
| :--- | :--- |
| `server.ts` | Express server, AI proxy, OAuth, collaboration relay, static hosting |
| `src/` | React application |
| `public/` | Static assets copied into builds (service worker, v86 BIOS images) |
| `.github/workflows/gh-pages.yml` | Static preview deploy on pushes to `main` |
| `EMBED_GUIDE.md` | Embedding Nexus IDE in another page |
| `README.md` | Product overview and feature matrix |
