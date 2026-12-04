import express from "express";
import axios from "axios";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { createServer } from "http";
import { spawn } from "child_process";
import os from "os";
import { existsSync, readFileSync } from "fs";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || "0.0.0.0";

  // Needed so rate limiting sees the real client IP behind a proxy.
  app.set("trust proxy", 1);

  const trimTrailingSlashes = (value: string): string => {
    let end = value.length;
    while (end > 0 && value[end - 1] === "/") end -= 1;
    return value.slice(0, end);
  };

  // Code scanning requires state-changing and file-serving routes to be rate limited.
  const apiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 180,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please retry shortly." },
  });
  const staticLimiter = rateLimit({
    windowMs: 60_000,
    limit: 900,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please retry shortly." },
  });

  // Cross-Origin Isolation headers required for WebContainer API (SharedArrayBuffer)
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    // The embeddable build is meant to be imported from other origins.
    if (req.path === '/nexus-embed.es.js') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    next();
  });

  app.use(express.json({ limit: "10mb" }));
  app.use(cookieParser());
  app.use("/api", apiLimiter);

  /** Read a GitHub token from `Authorization: token …` or `Bearer …`. */
  const getGithubToken = (req: express.Request): string | undefined => {
    const header = req.headers.authorization;
    if (!header) return undefined;
    const token = header.replace(/^(token|bearer)\s+/i, "").trim();
    return token || undefined;
  };

  /** Public origin of the app, for OAuth redirects and hosted-workspace links. */
  const getAppOrigin = (req: express.Request): string => {
    if (process.env.APP_URL) return trimTrailingSlashes(process.env.APP_URL);
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = forwardedProto || req.protocol || "http";
    const host = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
    return trimTrailingSlashes(`${protocol}://${host}`);
  };

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "nexus-ide",
      environment: process.env.NODE_ENV || "development",
      uptime: Math.round(process.uptime()),
    });
  });

  app.get("/api/version", (_req, res) => {
    let version = "0.0.0";
    try {
      version = JSON.parse(readFileSync(path.join(__dirname, "package.json"), "utf-8")).version;
    } catch {
      /* keep fallback */
    }
    res.json({ name: "nexus-ide", version });
  });

  // GitHub OAuth Routes
  app.get("/api/auth/github/url", (req, res) => {
    const clientId = process.env.GITHUB_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({ error: "GitHub OAuth is not configured (GITHUB_CLIENT_ID is missing)" });
    }
    const appUrl = getAppOrigin(req);
    const redirectUri = `${appUrl}/auth/github/callback`;
    const state = crypto.randomUUID();

    res.cookie("nexus_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl.startsWith("https://"),
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "repo read:user user:email",
      state,
    });
    res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
  });

  app.get("/auth/github/callback", async (req, res) => {
    const { code, state } = req.query;
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(503).send("GitHub OAuth is not configured.");
    }
    if (!code || typeof code !== "string") {
      return res.status(400).send("Missing OAuth code.");
    }
    const expectedState = req.cookies?.nexus_oauth_state;
    if (!expectedState || typeof state !== "string" || state !== expectedState) {
      return res.status(400).send("Invalid or expired OAuth state. Please try connecting again.");
    }
    res.clearCookie("nexus_oauth_state", {
      httpOnly: true,
      sameSite: "lax",
      secure: getAppOrigin(req).startsWith("https://"),
    });

    try {
      const response = await axios.post(
        "https://github.com/login/oauth/access_token",
        {
          client_id: clientId,
          client_secret: clientSecret,
          code,
        },
        {
          headers: {
            Accept: "application/json",
          },
        }
      );

      const { access_token: accessToken } = response.data;
      if (!accessToken) {
        return res.status(502).send("GitHub did not return an access token.");
      }

      // Serialize as JSON so no token content can break out of the script tag.
      const payload = JSON.stringify({
        type: "GITHUB_AUTH_SUCCESS",
        token: accessToken,
      }).replace(/</g, "\\u003c");

      res
        .status(200)
        .type("html")
        .send(`<!doctype html>
        <html>
          <body>
            <script>
              const payload = ${payload};
              if (window.opener) {
                window.opener.postMessage(payload, window.location.origin);
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>`);
    } catch (error) {
      console.error("GitHub Auth Error:", error);
      res.status(500).send("Authentication failed");
    }
  });

  // GitHub API Proxies

  // Auto-update: check latest release
  app.get("/api/github-proxy/latest-release", async (req, res) => {
    const token = getGithubToken(req);
    const headers: any = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'Nexus-IDE'
    };
    if (token) headers['Authorization'] = `token ${token}`;

    try {
      const response = await axios.get('https://api.github.com/repos/TheStrongestOfTomorrow/Nexus-IDE/releases/latest', { headers });
      res.json(response.data);
    } catch (err) {
      res.status(500).json({ error: 'Failed to check for updates' });
    }
  });

  app.get("/api/github/user", async (req, res) => {
    const token = getGithubToken(req);
    if (!token) return res.status(401).json({ error: "No token" });

    try {
      const response = await axios.get("https://api.github.com/user", {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  app.get("/api/github/repos", async (req, res) => {
    const token = getGithubToken(req);
    if (!token) return res.status(401).json({ error: "No token" });

    try {
      const response = await axios.get("https://api.github.com/user/repos?sort=updated", {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  app.get("/api/github/repos/:owner/:repo/contents/:path(*)", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const filePath = req.params[0];
    
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`, {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  app.post("/api/github/repos", async (req, res) => {
    const token = getGithubToken(req);
    if (!token) return res.status(401).json({ error: "No token" });

    try {
      const response = await axios.post("https://api.github.com/user/repos", req.body, {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  app.post("/api/github/repos/:owner/:repo/push", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const { message, files } = req.body; // files: [{path: string, content: string}]

    try {
      // 1. Get default branch
      const repoInfo = await axios.get(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { Authorization: `token ${token}` },
      });
      const branch = repoInfo.data.default_branch;

      // 2. Get latest commit SHA
      const refResponse = await axios.get(`https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`, {
        headers: { Authorization: `token ${token}` },
      });
      const latestCommitSha = refResponse.data.object.sha;

      // 3. Create blobs
      const tree = await Promise.all(files.map(async (file: any) => {
        const blobResponse = await axios.post(`https://api.github.com/repos/${owner}/${repo}/git/blobs`, {
          content: file.content,
          encoding: "utf-8"
        }, {
          headers: { Authorization: `token ${token}` },
        });
        return {
          path: file.path,
          mode: "100644",
          type: "blob",
          sha: blobResponse.data.sha
        };
      }));

      // 4. Create tree
      const treeResponse = await axios.post(`https://api.github.com/repos/${owner}/${repo}/git/trees`, {
        base_tree: latestCommitSha,
        tree
      }, {
        headers: { Authorization: `token ${token}` },
      });

      // 5. Create commit
      const commitResponse = await axios.post(`https://api.github.com/repos/${owner}/${repo}/git/commits`, {
        message,
        tree: treeResponse.data.sha,
        parents: [latestCommitSha]
      }, {
        headers: { Authorization: `token ${token}` },
      });

      // 6. Update ref
      await axios.patch(`https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`, {
        sha: commitResponse.data.sha
      }, {
        headers: { Authorization: `token ${token}` },
      });

      res.json({ success: true, sha: commitResponse.data.sha });
    } catch (error: any) {
      console.error("Push error:", error.response?.data || error.message);
      res.status(500).json(error.response?.data || { error: "Push failed" });
    }
  });

  // --- Git v5.2 API Proxies ---

  // Repo info (default branch, etc.)
  app.get("/api/github/repos/:owner/:repo/info", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}`, {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // List commits
  app.get("/api/github/repos/:owner/:repo/commits", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const { sha, per_page, page, path } = req.query;
    const params: Record<string, string> = {};
    if (sha) params.sha = sha as string;
    if (per_page) params.per_page = per_page as string;
    if (page) params.page = page as string;
    if (path) params.path = path as string;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/commits`, {
        params,
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Single commit details
  app.get("/api/github/repos/:owner/:repo/commits/:sha", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo, sha } = req.params;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/commits/${sha}`, {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // List branches
  app.get("/api/github/repos/:owner/:repo/branches", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/branches`, {
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Create git ref (used for branch creation)
  app.post("/api/github/repos/:owner/:repo/git/refs", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    try {
      const response = await axios.post(
        `https://api.github.com/repos/${owner}/${repo}/git/refs`,
        req.body,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Delete branch
  app.delete("/api/github/repos/:owner/:repo/branches/:branch", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo, branch } = req.params;
    try {
      const response = await axios.delete(
        `https://api.github.com/repos/${owner}/${repo}/git/refs/heads/${branch}`,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data || { success: true });
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Get tree
  app.get("/api/github/repos/:owner/:repo/git/trees/:ref", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo, ref } = req.params;
    const { recursive } = req.query;
    const params: Record<string, string> = {};
    if (recursive) params.recursive = recursive as string;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/git/trees/${ref}`, {
        params,
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Create or update file content
  app.put("/api/github/repos/:owner/:repo/contents/:path(*)", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const filePath = req.params[0];
    try {
      const response = await axios.put(
        `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
        req.body,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Delete file
  app.delete("/api/github/repos/:owner/:repo/contents/:path(*)", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const filePath = req.params[0];
    try {
      const response = await axios.delete(
        `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
        {
          data: req.body,
          headers: { Authorization: `token ${token}` },
        }
      );
      res.json(response.data || { success: true });
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Compare branches
  app.get("/api/github/repos/:owner/:repo/compare/:base...:head", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo, base, head } = req.params;
    try {
      const response = await axios.get(
        `https://api.github.com/repos/${owner}/${repo}/compare/${base}...${head}`,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // List pull requests
  app.get("/api/github/repos/:owner/:repo/pulls", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const { state } = req.query;
    const params: Record<string, string> = {};
    if (state) params.state = state as string;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
        params,
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Create pull request
  app.post("/api/github/repos/:owner/:repo/pulls", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    try {
      const response = await axios.post(
        `https://api.github.com/repos/${owner}/${repo}/pulls`,
        req.body,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Merge pull request
  app.put("/api/github/repos/:owner/:repo/pulls/:number/merge", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo, number } = req.params;
    try {
      const response = await axios.put(
        `https://api.github.com/repos/${owner}/${repo}/pulls/${number}/merge`,
        req.body,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // List issues
  app.get("/api/github/repos/:owner/:repo/issues", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    const { state } = req.query;
    const params: Record<string, string> = {};
    if (state) params.state = state as string;
    try {
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/issues`, {
        params,
        headers: { Authorization: `token ${token}` },
      });
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // Create issue
  app.post("/api/github/repos/:owner/:repo/issues", async (req, res) => {
    const token = getGithubToken(req);
    const { owner, repo } = req.params;
    try {
      const response = await axios.post(
        `https://api.github.com/repos/${owner}/${repo}/issues`,
        req.body,
        { headers: { Authorization: `token ${token}` } }
      );
      res.json(response.data);
    } catch (error: any) {
      res.status(error.response?.status || 500).json(error.response?.data || { error: "Failed" });
    }
  });

  // AI Provider Proxies - Unified handler for all providers
  app.post("/api/ai/:provider", async (req, res) => {
    const provider = String(req.params.provider || "").toLowerCase();
    const apiKey = getGithubToken(req)?.trim();
    
    if (!apiKey && provider !== 'ollama') {
      return res.status(401).json({ error: "Missing API Key" });
    }

    // Provider endpoints configuration
    const providerEndpoints: Record<string, { url: string; headers: Record<string, string> }> = {
      openai: {
        url: "https://api.openai.com/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      anthropic: {
        url: "https://api.anthropic.com/v1/messages",
        headers: { 
          "x-api-key": apiKey || '',
          "anthropic-version": "2023-06-01",
        }
      },
      xai: {
        url: "https://api.x.ai/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      mistral: {
        url: "https://api.mistral.ai/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      deepseek: {
        url: "https://api.deepseek.com/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      alibaba: {
        url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      groq: {
        url: "https://api.groq.com/openai/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      cohere: {
        url: "https://api.cohere.ai/v2/chat",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      perplexity: {
        url: "https://api.perplexity.ai/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      together: {
        url: "https://api.together.ai/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
      cerebras: {
        url: "https://api.cerebras.ai/v1/chat/completions",
        headers: { Authorization: `Bearer ${apiKey}` }
      },
    };

    try {
      let response;
      
      if (provider === 'ollama') {
        const requested = String(req.headers['x-ollama-url'] || 'http://localhost:11434');
        let ollamaUrl: URL;
        try {
          ollamaUrl = new URL(requested);
        } catch {
          return res.status(400).json({ error: "Invalid Ollama URL" });
        }
        if (!['http:', 'https:'].includes(ollamaUrl.protocol)) {
          return res.status(400).json({ error: "Ollama URL must use http or https" });
        }
        // Only loopback hosts and explicitly configured hosts may be proxied.
        // This prevents the proxy from being used to reach arbitrary internal
        // services (or cloud metadata endpoints) on a public deployment.
        const ollamaHost = ollamaUrl.hostname.toLowerCase();
        const scheme = ollamaUrl.protocol === "https:" ? "https:" : "http:";
        // Loopback origins are hard-coded, and remote origins come from the
        // server-side allowlist rather than from the request, so the request
        // host can never steer the proxy at an arbitrary destination.
        const loopbackOrigins = new Map<string, string>([
          ["localhost", `${scheme}//localhost`],
          ["127.0.0.1", `${scheme}//127.0.0.1`],
          ["[::1]", `${scheme}//[::1]`],
        ]);
        const allowedOrigins = new Map<string, string>();
        for (const entry of (process.env.OLLAMA_ALLOWED_URLS || "").split(",")) {
          const raw = entry.trim();
          if (!raw) continue;
          try {
            const parsed = new URL(raw);
            if (parsed.protocol === "http:" || parsed.protocol === "https:") {
              allowedOrigins.set(parsed.hostname.toLowerCase(), parsed.origin);
            }
          } catch {
            // Ignore malformed allowlist entries.
          }
        }
        const ollamaOrigin = loopbackOrigins.get(ollamaHost) ?? allowedOrigins.get(ollamaHost);
        if (!ollamaOrigin) {
          return res.status(400).json({
            error: "Ollama host is not allowed. Use localhost or set OLLAMA_ALLOWED_URLS.",
          });
        }
        const ollamaPort = ollamaUrl.port ? Number(ollamaUrl.port) : 11434;
        if (!Number.isInteger(ollamaPort) || ollamaPort < 1 || ollamaPort > 65535) {
          return res.status(400).json({ error: "Invalid Ollama port" });
        }
        const ollamaPath = trimTrailingSlashes(ollamaUrl.pathname);
        response = await axios.post(`${ollamaOrigin}:${ollamaPort}${ollamaPath}/api/chat`, req.body, {
          timeout: 120_000,
        });
      } else if (providerEndpoints[provider]) {
        const { url, headers } = providerEndpoints[provider];
        response = await axios.post(url, req.body, {
          headers: { "Content-Type": "application/json", ...headers }
        });
      } else {
        return res.status(400).json({ error: `Unsupported provider: ${provider}` });
      }

      res.json(response.data);
    } catch (error: any) {
      console.error("AI Proxy Error:", provider, error.response?.data || error.message);
      res.status(error.response?.status || 500).json(error.response?.data || { error: "AI Request failed" });
    }
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer });

  type SessionParticipant = { id: string; isHost: boolean };
  interface CollabSession {
    clients: Map<WebSocket, SessionParticipant>;
    lastActivity: number;
    hostId: string;
    passwordHash: string | null;
    timeoutMs: number;
  }

  const clients = new Set<WebSocket>();
  const minecraftClients = new Map<string, WebSocket>(); // sessionId -> Minecraft WS
  const sessions = new Map<string, CollabSession>();
  const hostedWorkspaces = new Map<string, { files: { name: string, content: string }[], lastUpdate: number }>();
  const DEFAULT_SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes
  const MIN_SESSION_TIMEOUT = 60 * 1000; // 1 minute
  const MAX_SESSION_TIMEOUT = 8 * 60 * 60 * 1000; // 8 hours
  const HOSTED_WORKSPACE_TTL = 2 * 60 * 60 * 1000; // 2 hours
  const MAX_HOSTED_FILES = 500;
  const MAX_HOSTED_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_SESSION_ID_LENGTH = 64;

  const normalizeSessionId = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const id = value.trim().toUpperCase();
    return /^[A-Z0-9_-]{3,64}$/.test(id) ? id : null;
  };

  const toParticipantList = (session: CollabSession) =>
    Array.from(session.clients.values()).map((participant) => ({
      id: participant.id,
      isHost: participant.isHost,
    }));

  const sendJson = (client: WebSocket, payload: Record<string, unknown>): boolean => {
    if (client.readyState !== WebSocket.OPEN) return false;
    client.send(JSON.stringify(payload));
    return true;
  };

  const broadcastToSession = (
    session: CollabSession,
    payload: Record<string, unknown>,
    except?: WebSocket,
  ) => {
    session.clients.forEach((_participant, client) => {
      if (client !== except) sendJson(client, payload);
    });
  };

  const readPasswordHash = (data: Record<string, unknown>): string | undefined => {
    const value = data.password_hash ?? data.passwordHash;
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  };

  const clampTimeout = (minutes: unknown): number | null => {
    const value = Number(minutes);
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.min(Math.max(value * 60 * 1000, MIN_SESSION_TIMEOUT), MAX_SESSION_TIMEOUT);
  };

  /** Locate a usable shell without assumed binaries on PATH. */
  const resolveShell = (): string => {
    if (os.platform() === 'win32') {
      return process.env.COMSPEC || 'powershell.exe';
    }
    const candidates = [
      process.env.SHELL,
      '/data/data/com.termux/files/usr/bin/bash',
      '/bin/bash',
      '/usr/bin/bash',
      '/bin/sh',
      '/usr/bin/sh',
      'bash',
      'sh',
    ].filter((candidate): candidate is string => Boolean(candidate));

    const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    for (const candidate of candidates) {
      if (candidate.includes('/')) {
        if (existsSync(candidate)) return candidate;
      } else if (pathDirs.some((dir) => existsSync(path.join(dir, candidate)))) {
        return candidate;
      }
    }
    return 'sh';
  };

  // Self-hosting route
  app.get("/hosted/:sessionId/*", apiLimiter, (req, res) => {
    const { sessionId } = req.params;
    const filePath = ((req.params as unknown as Record<string, string>)[0]) || "index.html";
    const workspace = hostedWorkspaces.get(sessionId);

    if (!workspace) {
      return res.status(404).send("Workspace not found or not hosted.");
    }

    const file = workspace.files.find(f => f.name === filePath);
    if (!file) {
      // Try index.html if it's a directory-like path
      const indexFile = workspace.files.find(f => f.name === (filePath ? `${filePath}/index.html` : "index.html"));
      if (indexFile) {
        res.setHeader("Content-Type", "text/html");
        return res.send(indexFile.content);
      }
      return res.status(404).send("File not found in hosted workspace.");
    }

    const ext = path.extname(file.name).toLowerCase();
    const mimeTypes: Record<string, string> = {
      ".html": "text/html",
      ".js": "application/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".svg": "image/svg+xml",
      ".txt": "text/plain",
    };

    res.setHeader("Content-Type", mimeTypes[ext] || "text/plain");
    res.send(file.content);
  });

  // Unknown API routes must return JSON, never the SPA shell.
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Central error handler so a rejected route cannot crash the process.
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Unhandled request error:", err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Internal server error" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    // Serve a previously built embed bundle in dev so embed-example.html works.
    app.get("/nexus-embed.es.js", staticLimiter, (_req, res, next) => {
      const embedFile = path.join(__dirname, "dist-embed", "nexus-embed.es.js");
      if (!existsSync(embedFile)) return next();
      res.type("application/javascript").sendFile(embedFile);
    });

    // Vite is only needed for the dev middleware; import it lazily so
    // production startup does not pay for it.
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", staticLimiter, (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/hosted/")) {
        return next();
      }
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }


  // Cleanup inactive sessions and expired hosted workspaces
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    sessions.forEach((session, sessionId) => {
      if (now - session.lastActivity > session.timeoutMs) {
        console.log(`Session ${sessionId} timed out due to inactivity.`);
        broadcastToSession(session, {
          type: 'session:timeout',
          sessionId,
          reason: 'inactivity',
        });
        sessions.delete(sessionId);
      }
    });

    hostedWorkspaces.forEach((workspace, sessionId) => {
      if (now - workspace.lastUpdate > HOSTED_WORKSPACE_TTL) {
        hostedWorkspaces.delete(sessionId);
      }
    });
  }, 60000);
  cleanupTimer.unref?.();

  wss.on("connection", (ws, req) => {
    clients.add(ws);
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const isMinecraft = url.pathname === '/minecraft';
    const minecraftSessionId = normalizeSessionId(url.searchParams.get('sid'));

    console.log(`${isMinecraft ? 'Minecraft' : 'IDE'} client connected. Total clients:`, clients.size);

    if (isMinecraft && minecraftSessionId) {
      minecraftClients.set(minecraftSessionId, ws);
      // Notify IDE clients in this session
      const session = sessions.get(minecraftSessionId);
      if (session) {
        broadcastToSession(session, { type: 'minecraft:connected', sessionId: minecraftSessionId });
      }
    }

    let shell: ReturnType<typeof spawn> | null = null;
    let currentSessionId: string | null = null;
    let hasJoinedSession = false;

    const leaveCurrentSession = () => {
      if (!currentSessionId) return;
      const session = sessions.get(currentSessionId);
      const participant = session?.clients.get(ws);
      if (session && participant) {
        session.clients.delete(ws);
        broadcastToSession(session, {
          type: 'session:participant_left',
          sessionId: currentSessionId,
          participantId: participant.id,
        });

        if (session.clients.size === 0) {
          sessions.delete(currentSessionId);
        } else if (session.hostId === participant.id) {
          const nextHost = session.clients.values().next().value as SessionParticipant | undefined;
          if (nextHost) {
            nextHost.isHost = true;
            session.hostId = nextHost.id;
            broadcastToSession(session, {
              type: 'session:host_transferred',
              sessionId: currentSessionId,
              newHostId: nextHost.id,
            });
          }
        }
      }
      currentSessionId = null;
      hasJoinedSession = false;
    };

    const joinSession = (sessionId: string, data: Record<string, unknown>, mode: 'join' | 'auth') => {
      const session = sessions.get(sessionId);
      if (!session) {
        sendJson(ws, mode === 'auth'
          ? { type: 'auth-failed', sessionId, message: 'Session not found' }
          : { type: 'session:error', sessionId, message: 'Session not found' });
        return;
      }

      if (session.passwordHash && readPasswordHash(data) !== session.passwordHash) {
        sendJson(ws, mode === 'auth'
          ? { type: 'auth-failed', sessionId, message: 'Incorrect password' }
          : { type: 'session:password_required', sessionId });
        return;
      }

      if (currentSessionId && currentSessionId !== sessionId) {
        leaveCurrentSession();
      }

      const requestedId = typeof data.userId === 'string' ? data.userId.trim() : '';
      const participantId = requestedId
        ? requestedId.slice(0, MAX_SESSION_ID_LENGTH)
        : `user_${Math.random().toString(36).substring(2, 8)}`;

      const participant: SessionParticipant = {
        id: participantId,
        isHost: session.hostId === participantId,
      };
      session.clients.set(ws, participant);
      session.lastActivity = Date.now();
      currentSessionId = sessionId;
      hasJoinedSession = true;

      sendJson(ws, {
        type: 'session:joined',
        sessionId,
        participantId,
        hostId: session.hostId,
        participants: toParticipantList(session),
        locked: Boolean(session.passwordHash),
        timeoutMinutes: Math.round(session.timeoutMs / 60000),
      });

      broadcastToSession(session, {
        type: 'session:participant_joined',
        sessionId,
        participant,
      }, ws);
    };

    ws.on("message", (message: any, isBinary: boolean) => {
      try {
        if (isBinary) {
          // Handle binary message
          const buffer = Buffer.isBuffer(message) ? message : Buffer.from(message);
          if (buffer.length < 2) return;
          const type = buffer.readUInt8(0);
          if (type === 0x01) { // Minecraft Command
            const sessionLen = buffer.readUInt8(1);
            const sessionId = normalizeSessionId(buffer.toString('utf8', 2, 2 + sessionLen));
            const command = buffer.toString('utf8', 2 + sessionLen);
            if (!sessionId) return;

            const mcWs = minecraftClients.get(sessionId);
            if (mcWs && mcWs.readyState === WebSocket.OPEN) {
              const requestId = Math.random().toString(36).substring(7);
              mcWs.send(JSON.stringify({
                header: {
                  version: 1,
                  requestId,
                  messagePurpose: "commandRequest",
                  messageType: "commandRequest"
                },
                body: {
                  version: 1,
                  commandLine: command,
                  origin: { type: "player" }
                }
              }));
            }
          }
          return;
        }

        const raw = message.toString();
        if (raw.length > 4 * 1024 * 1024) return;
        const data = JSON.parse(raw) as Record<string, unknown>;

        // Forward Minecraft events to IDE clients
        if (isMinecraft && minecraftSessionId) {
          const session = sessions.get(minecraftSessionId);
          if (session) {
            broadcastToSession(session, { type: 'minecraft:event', data });
          }
          return;
        }

        if (data.type === "session:create") {
          const sessionId = normalizeSessionId(data.sessionId);
          if (!sessionId) {
            sendJson(ws, { type: 'session:error', message: 'Invalid session ID' });
            return;
          }
          if (sessions.has(sessionId)) {
            sendJson(ws, { type: 'session:error', sessionId, message: 'Session already exists' });
            return;
          }

          const requestedId = typeof data.userId === 'string' ? data.userId.trim() : '';
          const participantId = requestedId
            ? requestedId.slice(0, MAX_SESSION_ID_LENGTH)
            : `user_${Math.random().toString(36).substring(2, 8)}`;

          const session: CollabSession = {
            clients: new Map([[ws, { id: participantId, isHost: true }]]),
            lastActivity: Date.now(),
            hostId: participantId,
            passwordHash: readPasswordHash(data) ?? null,
            timeoutMs: clampTimeout(data.timeoutMinutes) ?? DEFAULT_SESSION_TIMEOUT,
          };
          sessions.set(sessionId, session);
          currentSessionId = sessionId;
          hasJoinedSession = true;

          sendJson(ws, {
            type: 'session:created',
            sessionId,
            participantId,
            hostId: participantId,
            participants: toParticipantList(session),
            locked: Boolean(session.passwordHash),
            timeoutMinutes: Math.round(session.timeoutMs / 60000),
          });
        } else if (data.type === "session:join" || data.type === "join-request" || data.type === "session:auth") {
          const sessionId = normalizeSessionId(data.sessionId);
          if (!sessionId) {
            sendJson(ws, { type: 'session:error', message: 'Invalid session ID' });
            return;
          }
          joinSession(sessionId, data, data.type === "session:auth" ? 'auth' : 'join');
        } else if (data.type === "session:info") {
          const sessionId = normalizeSessionId(data.sessionId) ?? currentSessionId;
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (session) {
            sendJson(ws, {
              type: 'session:info',
              sessionId,
              participants: toParticipantList(session),
              hostId: session.hostId,
              locked: Boolean(session.passwordHash),
              timeoutMinutes: Math.round(session.timeoutMs / 60000),
            });
          }
        } else if (data.type === "session:lock" || data.type === "session:unlock") {
          const sessionId = normalizeSessionId(data.sessionId) ?? currentSessionId;
          const session = sessionId ? sessions.get(sessionId) : undefined;
          const participant = session?.clients.get(ws);
          if (!session || !sessionId) return;
          if (!participant?.isHost) {
            sendJson(ws, { type: 'session:error', sessionId, message: 'Only the host can change the session lock' });
            return;
          }
          if (data.type === "session:lock") {
            const hash = readPasswordHash(data);
            if (!hash) {
              sendJson(ws, { type: 'session:error', sessionId, message: 'A password hash is required' });
              return;
            }
            session.passwordHash = hash;
          } else {
            session.passwordHash = null;
          }
          session.lastActivity = Date.now();
          broadcastToSession(session, {
            type: 'session:info',
            sessionId,
            locked: Boolean(session.passwordHash),
            participants: toParticipantList(session),
            hostId: session.hostId,
          });
        } else if (data.type === "session:validate-password") {
          const sessionId = normalizeSessionId(data.sessionId);
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (!sessionId) return;
          const valid = Boolean(session) && (
            !session?.passwordHash || readPasswordHash(data) === session.passwordHash
          );
          sendJson(ws, {
            type: valid ? 'session:password-valid' : 'session:password-invalid',
            sessionId,
          });
        } else if (data.type === "session:kick") {
          const sessionId = normalizeSessionId(data.sessionId);
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (!session || !sessionId) return;
          const requester = session.clients.get(ws);
          if (!requester?.isHost) {
            sendJson(ws, { type: 'session:error', sessionId, message: 'Only the host can remove participants' });
            return;
          }
          const targetId = typeof data.participantId === 'string' ? data.participantId : '';
          for (const [targetWs, participant] of session.clients) {
            if (participant.id === targetId && targetWs !== ws) {
              session.clients.delete(targetWs);
              sendJson(targetWs, { type: 'session:kicked', sessionId, participantId: targetId });
              broadcastToSession(session, {
                type: 'session:participant_left',
                sessionId,
                participantId: targetId,
              });
              break;
            }
          }
        } else if (data.type === "session:transfer_host") {
          const sessionId = normalizeSessionId(data.sessionId);
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (!session || !sessionId) return;
          const requester = session.clients.get(ws);
          if (!requester?.isHost) {
            sendJson(ws, { type: 'session:error', sessionId, message: 'Only the host can transfer ownership' });
            return;
          }
          const newHostId = typeof data.newHostId === 'string' ? data.newHostId : '';
          const target = Array.from(session.clients.values()).find((p) => p.id === newHostId);
          if (!target) {
            sendJson(ws, { type: 'session:error', sessionId, message: 'Participant not found' });
            return;
          }
          session.clients.forEach((p) => { p.isHost = p.id === newHostId; });
          session.hostId = newHostId;
          broadcastToSession(session, {
            type: 'session:host_transferred',
            sessionId,
            newHostId,
          });
        } else if (data.type === "session:timeout") {
          const sessionId = normalizeSessionId(data.sessionId);
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (!session || !sessionId) return;
          const timeoutMs = clampTimeout(data.timeoutMinutes);
          if (!timeoutMs) return;
          session.timeoutMs = timeoutMs;
          session.lastActivity = Date.now();
          broadcastToSession(session, {
            type: 'session:timeout',
            sessionId,
            timeoutMinutes: Math.round(timeoutMs / 60000),
          });
        } else if (data.type === "collab") {
          const sessionId = normalizeSessionId(data.sessionId) ?? currentSessionId;
          const session = sessionId ? sessions.get(sessionId) : undefined;
          if (!session || !session.clients.has(ws)) {
            sendJson(ws, {
              type: 'session:error',
              sessionId: sessionId ?? undefined,
              message: 'Join a collaboration session before sending edits',
            });
            return;
          }
          session.lastActivity = Date.now();
          broadcastToSession(session, data, ws);
        } else if (data.type === "terminal-init") {
          if (shell) shell.kill();

          const shellCmd = resolveShell();
          shell = spawn(shellCmd, [], {
            env: { ...process.env, TERM: "xterm-256color" },
            cwd: process.cwd(),
          });

          shell.stdout?.on("data", (chunk: Buffer) => {
            sendJson(ws, { type: "terminal-output", data: chunk.toString() });
          });

          shell.stderr?.on("data", (chunk: Buffer) => {
            sendJson(ws, { type: "terminal-output", data: chunk.toString() });
          });

          shell.on("error", (err: Error) => {
            sendJson(ws, {
              type: "terminal-output",
              data: `\r\nFailed to start shell (${shellCmd}): ${err.message}\r\n`,
            });
          });

          shell.on("close", () => {
            sendJson(ws, { type: "terminal-output", data: "\r\nProcess exited\r\n" });
            shell = null;
          });
        } else if (data.type === "run-file") {
          const { content, language } = data as { content?: string; language?: string };
          if (typeof content !== "string") {
            sendJson(ws, { type: "terminal-output", data: "\r\nNo file content to run.\r\n" });
            return;
          }
          let command = "";
          let args: string[] = [];

          if (language === "javascript") {
            command = "node";
            args = ["-e", content];
          } else if (language === "python") {
            command = "python3";
            args = ["-c", content];
          } else if (language === "html") {
            // HTML files are usually previewed, but we can echo them
            sendJson(ws, { type: "terminal-output", data: "\r\nHTML file - please use the Preview pane.\r\n" });
            return;
          }

          if (command) {
            const runner = spawn(command, args, { timeout: 30_000 });
            runner.stdout.on("data", (chunk: Buffer) => sendJson(ws, { type: "terminal-output", data: chunk.toString() }));
            runner.stderr.on("data", (chunk: Buffer) => sendJson(ws, { type: "terminal-output", data: chunk.toString() }));
            runner.on("error", (err: Error) => {
              sendJson(ws, { type: "terminal-output", data: `\r\nFailed to run ${language}: ${err.message}\r\n` });
            });
            runner.on("close", (code) => sendJson(ws, { type: "terminal-output", data: `\r\nProcess finished with exit code ${code}\r\n` }));
          }
        } else if (data.type === "terminal-input") {
          if (shell && typeof data.data === "string") {
            shell.stdin?.write(data.data);
          }
        } else if (data.type === "workspace:host") {
          const sessionId = normalizeSessionId(data.sessionId);
          const files = data.files;
          if (!sessionId || !Array.isArray(files)) {
            sendJson(ws, {
              type: "workspace:error",
              message: "A session ID and file list are required.",
            });
            return;
          }

          const safeFiles = files
            .filter((file: any) =>
              file &&
              typeof file.name === "string" &&
              typeof file.content === "string" &&
              file.content.length <= MAX_HOSTED_FILE_BYTES,
            )
            .slice(0, MAX_HOSTED_FILES)
            .map((file: any) => ({
              name: path.normalize(file.name).replace(/\\/g, "/").replace(/^(\.\.[/\\])+/, "").replace(/^[/\\]+/, ""),
              content: file.content as string,
            }));

          if (safeFiles.length === 0) {
            sendJson(ws, { type: "workspace:error", message: "No valid files to host." });
            return;
          }

          hostedWorkspaces.set(sessionId, { files: safeFiles, lastUpdate: Date.now() });

          const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
          const protocol = forwardedProto ||
            ((req.socket as { encrypted?: boolean }).encrypted ? "https" : "http");
          const host = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
          const origin = (process.env.APP_URL || `${protocol}://${host}`).replace(/\/+$/, "");

          sendJson(ws, {
            type: 'workspace:hosted',
            url: `${origin}/hosted/${encodeURIComponent(sessionId)}/index.html`,
          });
        } else if (data.type === "minecraft:command") {
          const sessionId = normalizeSessionId(data.sessionId);
          const command = typeof data.command === "string" ? data.command : null;
          const mcWs = sessionId ? minecraftClients.get(sessionId) : undefined;
          if (mcWs && command && mcWs.readyState === WebSocket.OPEN) {
            const requestId = Math.random().toString(36).substring(7);
            mcWs.send(JSON.stringify({
              header: {
                version: 1,
                requestId,
                messagePurpose: "commandRequest",
                messageType: "commandRequest"
              },
              body: {
                version: 1,
                commandLine: command,
                origin: { type: "player" }
              }
            }));
          }
        } else if (data.type === "minecraft:subscribe") {
          const sessionId = normalizeSessionId(data.sessionId);
          const eventName = typeof data.eventName === "string" ? data.eventName : null;
          const mcWs = sessionId ? minecraftClients.get(sessionId) : undefined;
          if (mcWs && eventName && mcWs.readyState === WebSocket.OPEN) {
            const requestId = Math.random().toString(36).substring(7);
            mcWs.send(JSON.stringify({
              header: {
                version: 1,
                requestId,
                messagePurpose: "subscribe",
                messageType: "commandRequest"
              },
              body: { eventName }
            }));
          }
        }
      } catch (err) {
        console.error("WS Message Error:", err);
        sendJson(ws, { type: "session:error", message: "Malformed message" });
      }
    });

    ws.on("close", () => {
      clients.delete(ws);
      if (isMinecraft && minecraftSessionId) {
        minecraftClients.delete(minecraftSessionId);
        const session = sessions.get(minecraftSessionId);
        if (session) {
          broadcastToSession(session, { type: 'minecraft:disconnected', sessionId: minecraftSessionId });
        }
      }
      leaveCurrentSession();
      if (shell) {
        shell.kill();
        shell = null;
      }
      console.log("Client disconnected. Total clients:", clients.size);
    });

    ws.on("error", (err) => {
      console.error("WebSocket error:", err.message);
    });
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`Nexus IDE server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down...`);
    clearInterval(cleanupTimer);
    wss.clients.forEach((client) => client.close(1001, "Server shutting down"));
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((error) => {
  console.error("Failed to start Nexus IDE server:", error);
  process.exit(1);
});
