<div align="center">

# 🚀 Nexus IDE (MIT)

### A state-of-the-art, high-performance, browser-native IDE.
**Static-first. Server-optional. Zero cloud lock-in. Bring-your-own-key privacy — all inside a browser tab.**

[![Live Demo](https://img.shields.io/badge/Try_It_Now-GitHub_Pages-2ea44f?style=for-the-badge&labelColor=1e293b&logo=github)](https://thestrongestoftomorrow.github.io/Nexus-IDE/)
[![Run Locally](https://img.shields.io/badge/Docs-Run_Locally-3b82f6?style=for-the-badge&labelColor=1e293b&logo=bookstack)](RUNNING_LOCALLY.md)
[![CI](https://github.com/TheStrongestOfTomorrow/Nexus-IDE/actions/workflows/ci.yml/badge.svg)](https://github.com/TheStrongestOfTomorrow/Nexus-IDE/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/Version-5.5.7-3b82f6?style=for-the-badge&labelColor=1e293b)](https://github.com/TheStrongestOfTomorrow/Nexus-IDE)
[![License](https://img.shields.io/badge/License-MIT-8b5cf6?style=for-the-badge&labelColor=1e293b)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Web_|_Tauri_|_Android-059669?style=for-the-badge&labelColor=1e293b)](https://github.com/TheStrongestOfTomorrow/Nexus-IDE)

---

### **[👉 Launch Nexus IDE on GitHub Pages](https://thestrongestoftomorrow.github.io/Nexus-IDE/)**
*No installs, no credit cards, no sign-ups. Starts nearly instantly.*

*GitHub Pages is a limited preview (no terminal/WebContainers). **[Run it locally](RUNNING_LOCALLY.md)** for the full experience.*

</div>

> **🆕 v5.5.7 — Reliability Refresh.** Vite 8 + React 19, a hardened collaboration/server layer, a real lint gate (oxlint) in CI, a self-contained embed build, and first-class Docker deployment. Production audit is down to two low-severity advisories. [Jump to the release notes](#-update-log).

---

## 💡 Why Nexus IDE?

Traditional web IDEs are caught in a frustrating trade-off. **Cloud containers** (e.g., GitHub Codespaces, Gitpod) offer full POSIX environments but suffer from high subscription fees, slow server cold starts (15-30s), and network keystroke latency. **Client-side playgrounds** (e.g., standard CodePen, JSFiddle) load instantly but run in restricted sandboxes without a real terminal, Node.js compilation, or shell binaries. 

Furthermore, modern AI assistants route your code through proprietary middle-man proxy servers, compromising privacy and introducing subscription markups.

**Nexus IDE is a total paradigm shift.** It delivers the speed and immediate boot times of a static webpage, combined with the execution power of a virtualized OS, advanced multi-modal AI agents, and frictionless platform portability.

### 🌟 Key Performance & Privacy Advantages:

*   **Zero Startup Lag (Nearly Instant):** Runs entirely inside your browser's client engine. There are no remote virtual machines to provision or warm up. Typing, search, and UI renders happen at native local-hardware speed.
*   **Absolute Code & Key Privacy:** Direct browser-to-LLM client network connections. Your API keys are encrypted with AES-GCM and saved in your local browser storage (IndexedDB) and your code is never routed through intermediate SaaS proxy databases.
*   **Dual-Engine Local Execution:**
    *   *v86 x86 VM:* Boots a real, native Alpine Linux kernel inside WebAssembly. Run raw POSIX binaries, write shell scripts, or compile code completely in-browser. Supports uploading custom ISO/IMG virtual disks (Ubuntu, Windows).
    *   *Node.js WebContainers:* Execute full, in-browser Node.js runtime instances. Run `npm install`, compile React/Vite/Express code, and host/preview development backends directly from your browser tab.
*   **Multi-Modal AI Agents (51 Built-in Tools):** Supports **12 top-tier AI providers** (Anthropic Claude, OpenAI, Google Gemini, xAI Grok, Mistral, DeepSeek, local Ollama, and more). Features **Chat, Agent, and Prototyper** modes. In Agent mode, the LLM can programmatically edit files, execute compile scripts in your terminal, manage git histories, and search the web.
*   **True Local Drive Synchronization:** Mount a real directory from your physical hard drive directly into the browser tab using the browser's modern **File System Access API**. Edits inside Nexus write back to your physical disk in real-time.
*   **Real-Time Collaboration, Self-Hosted:** Code together through the bundled WebSocket relay (or a relay you point at with `VITE_COLLAB_WS_URL`). Sessions are password-gated with SHA-256 hashing, scoped edit broadcasts, participant presence, and host controls (kick, transfer host).
*   **Universal Portability:** One codebase compiled for Web (static assets), Desktop (Tauri 2 wrappers for macOS, Windows, Linux), and Mobile (Capacitor wrapper compiled as an Android APK with swipe layouts and landscape/split view optimization).

---

## 🛠️ The Tech Stack & Architecture

Nexus IDE is an engineering marvel that integrates cutting-edge WebAssembly, DOM isolation, and virtualization tech into a single cohesive SPA:

```
+-----------------------------------------------------------------------------+
|                             NEXUS IDE WORKSPACE                             |
|  +--------------------+  +-----------------------+  +--------------------+  |
|  |     Monaco UI      |  | P2P Collaboration Hub |  |  Theme Studio (21) |  |
|  |   (VS Code Engine) |  | (Password-Gated Hashing)   |  | (Custom CSS Presets|  |
|  +---------+----------+  +-----------+-----------+  +---------+----------+  |
+------------|-------------------------|------------------------|-------------+
             | Bidirectional Sync      | Host Control           | Live Preview
             v                         v                        v
+-----------------------------------------------------------------------------+
|                            COMPUTE & COMPILING LAYER                        |
|  +-------------------------------------+  +------------------------------+  |
|  |     v86 WebAssembly x86 CPU VM      |  | WebContainer Node.js Engine  |  |
|  |  +-------------------------------+  |  |  (Fast client-side compiles) |  |
|  |  |   Virtualized Alpine Linux    |  |  |  +------------------------+  |  |
|  |  |   - Custom ISO/IMG Booting    |  |  |  | `npm install` & Server |  |  |
|  |  |   - Shared 9p File Bridge     |  |  |  +------------------------+  |  |
|  |  +-------------------------------+  |  |                              |  |
|  +-------------------------------------+  +------------------------------+  |
+-----------------------------------------------------------------------------+
             ^
             | Direct Client Endpoint Queries (BYOK)
             v
+-----------------------------------------------------------------------------+
|                      12-PROVIDER AI AGENT SYSTEM (51 TOOLS)                 |
|  +--------------------+  +--------------------+  +--------------------+  |
|  |    OpenAI / xAI    |  | Anthropic / Google |  | Ollama (Local/Off) |  |
|  +--------------------+  +--------------------+  +--------------------+  |
+-----------------------------------------------------------------------------+
```

### AI-Accelerated & Wasm-Powered Engineering

Nexus IDE is an ambitious experiment in building production-grade software at the absolute boundaries of modern web APIs. Our development process utilized advanced generative AI models for structural prototyping and boilerplate acceleration, integrated under strict human engineering supervision—a workflow that allowed us to rapidly bridge decades of virtualization engineering with modern browser sandboxing. 

The heart of the system relies on a **bidirectional filesystem bridge** utilizing the **9p filesystem protocol**. When you type in Monaco, an update is saved to the browser's IndexedDB and triggers a virtual "hardware interrupt" in the emulated v86 CPU. The virtualized guest Alpine kernel receives this update over the 9p mount and edits the corresponding files instantly. Compilations run inside the Alpine shell output binary products, which write back to the 9p mount and automatically update your Monaco workspace tree.

### Under-the-Hood Limitations (Transparent OSS Story):

*   **v86 CPU Overhead:** Because `v86` emulates a full x86 instruction set in WebAssembly without hardware acceleration, virtualized CPU speeds inside the browser are roughly 10x slower than native host execution. It is the perfect POSIX playground for runing lightweight scripts, learning terminal commands, and compiling small exercises, but not for compiling large multi-gigabyte packages.
*   **The SharedArrayBuffer Constraint:** Running local multi-threaded WebContainers or v86 workers requires **SharedArrayBuffer** support. Due to Spectre/Meltdown browser defenses, SharedArrayBuffer is exclusively active in **Secure Contexts** (HTTPS or localhost) and requires strict **COOP/COEP isolation headers** on the host. 
*   **GitHub Pages Isolation:** Standard GitHub Pages deployments do not support custom response headers, meaning the Alpine Terminal and WebContainers are automatically hidden on standard static page previews. However, the full editor, P2P collaboration, themes, and 12-provider AI Agent are completely functional out-of-the-box. Running the repo locally (`npm start`, see [RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)) or on header-supported hosts (Netlify, Render, Docker, or your own server) automatically unlocks the full terminal features.

---

## 📊 Feature Matrix & Platform Capabilities

| Feature | Standard Browser (GitHub Pages) | Local Development (`npm start`) / Isolated Hosts |
| :--- | :---: | :---: |
| **Monaco Code Editor** | ✅ Active | ✅ Active |
| **BYOK 12 AI Providers** | ✅ Active | ✅ Active |
| **AI Agent Mode (51 Tools)** | ✅ Active | ✅ Active |
| **IndexedDB Workspaces** | ✅ Active | ✅ Active |
| **P2P Collaboration** | ✅ Active | ✅ Active |
| **OpenVSX Extensions** | ✅ Active | ✅ Active |
| **Theme Studio (21 Vars)** | ✅ Active | ✅ Active |
| **v86 Alpine VM Terminal** | ⚠️ Hidden (Requires COOP/COEP) | ✅ Active (Out of the box) |
| **WebContainer (Node.js)** | ⚠️ Hidden (Requires COOP/COEP) | ✅ Active (Out of the box) |
| **Server-Side Terminal** | ❌ Unavailable | ✅ Active |

---

## ⚡ Quick Start

### 1. Web Version (Fastest Preview)
Open **[thestrongestoftomorrow.github.io/Nexus-IDE](https://thestrongestoftomorrow.github.io/Nexus-IDE/)** on any desktop, tablet, or mobile browser to start coding immediately. The Pages build is a static preview: the editor, AI providers, themes, and collaboration work, while the Alpine VM and WebContainers need the isolation headers that only a local or self-hosted deployment can send.

For the full IDE, follow **[RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)**.

### 2. One-Line Install (Recommended)
Install the Nexus IDE CLI and all dependencies with one command. It requires Node.js 20.19+ and npm:

```bash
curl -fsSL https://raw.githubusercontent.com/TheStrongestOfTomorrow/Nexus-IDE/main/install.sh | bash
```

Then start the IDE from any directory:

```bash
nexus-ide --open
```

The installed CLI checks GitHub for a newer release when it starts and every 30 minutes while it is running. Updates are installed in the background and never block offline startup. To disable automatic updates for one run, use `NEXUS_IDE_AUTO_UPDATE=false nexus-ide`.

### 3. Full Local Experience (Manual Source Install)
Run Nexus locally on your computer with complete SharedArrayBuffer and loopback permissions. The full walkthrough (prerequisites, ports, Docker, troubleshooting) lives in **[RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)**.

```bash
# Clone the repository
git clone https://github.com/TheStrongestOfTomorrow/Nexus-IDE.git
cd Nexus-IDE

# Node.js 20.19+ is required
npm ci
npm start
```
Your browser will open automatically at `http://localhost:3000` with the correct cross-origin isolation headers applied.

Useful development commands:

```bash
npm run dev        # Express + Vite dev server with HMR
npm run lint       # oxlint static analysis (also runs in CI)
npm run typecheck  # Strict TypeScript check (also runs in CI)
npm run build      # Production bundle
npm run check      # Lint + typecheck + build
```

### 4. Docker Deployment
```bash
docker-compose up -d
```

### 5. Desktop Compile (Tauri)
Nexus compiles to an ultra-lightweight native application (averaging under 25MB) using **Tauri 2**. Requires Rust stable plus the platform webview dependencies listed at [v2.tauri.app/start/prerequisites](https://v2.tauri.app/start/prerequisites/):
```bash
# Start Tauri Dev
npm run tauri:dev

# Build native binary (creates installer for your current OS)
npm run tauri:build
```

### 6. Mobile Compile (Capacitor Android APK)
Compile a native Android app optimized for touch input, landscape splits, and bottom-tab navigation:
```bash
npm install && npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

### 7. Build & Deploy Anywhere

| Target | Command / Config | Notes |
| :--- | :--- | :--- |
| **Docker** | `docker compose up -d --build` | Multi-stage build; healthcheck on `/api/health`. |
| **GitHub Pages** | push to `main` | `.github/workflows/gh-pages.yml` sets `VITE_BASE_URL=/Nexus-IDE/`. |
| **Static host** | `npm run build` | Set `VITE_COLLAB_WS_URL` to enable collaboration. |
| **Embeddable widget** | `npm run build:embed` | Emits a self-contained `dist-embed/nexus-embed.es.js` (see `EMBED_GUIDE.md`). |

> **Bring your own backend (optional):** `server.ts` provides GitHub OAuth, the collaboration relay, workspace hosting, and AI proxying. `docker-compose.yml` documents the required environment variables.

---

## 📝 Update Log

### Unreleased — GitHub Pages preview

- GitHub Pages is now the only hosted demo; the old Vercel preview and the fictional `docs.nexus-ide.dev` link have been removed.
- Added **[RUNNING_LOCALLY.md](RUNNING_LOCALLY.md)** with source, Docker, static-hosting, desktop/mobile, and troubleshooting instructions.
- The Pages build no longer registers a service worker, so a cached worker from an older deploy cannot serve an old `index.html` with missing chunks (the usual cause of a blank page). Unknown paths fall back to `404.html` → the app.
- Pyodide is loaded on demand instead of blocking first paint, and a boot fallback now shows a message with reload/local-run links instead of a white screen if the bundle cannot load.

### v5.5.7 — Reliability Refresh (current)

This release is a full maintenance and modernization pass. No data migration is required — existing IndexedDB workspaces, settings, and API keys keep working.

#### 🧰 Toolchain & code quality
- Upgraded to **Vite 8 (Rolldown), React 19, TypeScript 5.9, and Tailwind CSS 4**, with strict typechecking.
- Added **oxlint** (`.oxlintrc.json`, `npm run lint`) as a real quality gate in CI, Pages, and publish workflows. Current status: **0 errors**.
- Added Dependabot groups plus CodeQL scanning.
- Migrated the desktop shell to **Tauri 2** (v2 config, capability file, CLI/API 2.13, tray icon) and removed the invalid v1/v2 config mix that broke every desktop release.
- Updated GitHub Actions to the current Node 24 runtimes: `checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`, `setup-java@v6`, `codeql-action@v4`, and `tauri-action@v1`.
- Removed the unused `glob` dependency and overrode `dompurify`; production audit is now **2 low** advisories (`mermaid`/`katex`).

#### 🐛 Reliability fixes
- Session restore now runs **once** after boot instead of re-running on every tab/file change (no more reverted tabs).
- Fixed the never-firing 30-second autosave, the Pomodoro countdown, and stale bottom-panel resize listeners.
- Fixed collaboration auto-backup being reset by typing and saving stale participant data.
- Fixed WebSocket leaks, text frames misclassified as binary, Ollama error handling, and corrupted-localStorage crashes.
- Fixed the service worker deleting its own active asset/code/page caches and double-reload after an update.
- Single-sourced the version: `package.json` now feeds the UI, service worker, Tauri config, and update checker.

#### 🤝 Collaboration & server hardening
- Password-gated joins, host transfer, kicks, session timeouts, participant presence, and session-scoped edit broadcasts.
- Express server: configurable `PORT`/`HOST`, JSON 404s for unknown `/api/*`, OAuth CSRF state, safer token handling, hosted-workspace limits/TTL, graceful shutdown, and `/api/health` + `/api/version`.
- OAuth redirects and hosted-workspace URLs now respect `APP_URL` or `X-Forwarded-*` headers behind proxies.

#### 🧩 Embed & deployment
- The embed build is a **single self-contained ES module** with inlined Shadow DOM styles, a stable `nexus-embed.es.js` filename, and working `NexusIDE`/`NexusEmbed` exports. CDN imports now receive CORS/CORP headers.
- Added `Dockerfile` (multi-stage), `docker-compose.yml`, and `.dockerignore`; the shared GitHub Pages workflow deploys the static preview on every push to `main`.
- GitHub Pages sets the correct base path; generated `dist/` and `dist-embed/` output is ignored by Git.
- The installed CLI now resolves `tsx` correctly from hoisted dependencies, so `npm install -g` / `npx nexus-ide` works.

#### 🎨 UI refresh
- Refreshed title bar with a version chip and one-click Refresh, a gradient status bar, a glowing welcome screen, and better focus rings/tooltips.

#### 📋 Upgrade notes
- Node.js **20.19+** is required (Vite 8). Node 22 LTS is recommended.
- Retired AI model ID `gemini-2.5-pro-preview-06-05` is auto-migrated to `gemini-2.5-pro`.
- No environment variables are required for the static web build. See `.env.example` for OAuth/collaboration options.

### Update behavior

The updater only runs from the installed CLI (`nexus-ide`), uses the public GitHub Releases API, and fails silently when offline. It never interrupts the IDE boot sequence. If a release is found, it installs the matching package in the background; restart Nexus IDE to use the new version.

## 🤝 Contribution Guidelines

We love pull requests! As an open-source, vibe-coded tool, we welcome contributions of all shapes and sizes—from adding new AI providers to designing custom UI theme presets.

### Local Development Workflow

1.  **Fork the Repository:** Create your own fork of `TheStrongestOfTomorrow/Nexus-IDE`.
2.  **Create a Feature Branch:** We suggest naming your branch based on the feature: `feature/add-provider-x` or `bugfix/editor-leak`.
3.  **Code Quality Standards (Linting):** Ensure your changes compile and pass the linter before pushing:
    ```bash
    npm run lint       # oxlint (correctness errors, config in .oxlintrc.json)
    npm run typecheck  # tsc --noEmit
    npm run check      # lint + typecheck + production build
    ```
4.  **Local Testing:** Test your changes in both light/dark theme orientations and verify no global styles leak out of component bounds.

### Developer Conventions & Standards

*   **Branching Structure:**
    *   `main`: Active development—all pull requests should target this branch.
    *   `beta`: Experimental testing branch for power users and advanced WASM integrations.
    *   `cli`: Terminal-only, TUI-specific codebase edition.
*   **Commit Message Format (Conventional Commits):**
    To keep our release logs readable, we enforce Conventional Commit syntax:
    *   `feat(ai): add Alibaba Qwen Coder model integration`
    *   `fix(embed): resolve wheel event passive listener memory leak`
    *   `docs(embed): clarify COOP/COEP header configuration guidelines`
    *   `refactor(terminal): optimize v86 worker filesystem throughput`
*   **Adding New AI Providers:**
    Add your custom LLM connector under `src/services/ai/providers/`. Ensure you implement proper streaming response wrappers and define support for the BYOK model.

---

<div align="center">

### Made with ❤️ by Taz & the Open-Source Community
*No install. No lock-in. Just code.*

</div>
