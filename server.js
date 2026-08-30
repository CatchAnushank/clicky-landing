// Minimal static server with correct MIME types and HTTP Range support
// (needed for <video> seeking / preload="metadata"). Usage: node server.js [port]
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const PORT = Number(process.argv[2] || process.env.PORT || 3000);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
  ".riv": "application/octet-stream",
  ".txt": "text/plain; charset=utf-8",
};

// Local stand-in for the Vercel functions in /api (same handler signature).
function runApi(req, res, name) {
  const file = path.join(ROOT, "api", name.replace(/[^a-z0-9_-]/gi, "") + ".mjs");
  if (!fs.existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain" }).end("not found");
    return;
  }
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    const raw = Buffer.concat(chunks).toString("utf8");
    try {
      req.body = raw && /json/.test(req.headers["content-type"] || "") ? JSON.parse(raw) : raw;
    } catch {
      req.body = raw;
    }
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (obj) => {
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.end(JSON.stringify(obj));
    };
    try {
      const mod = await import(file + "?t=" + Date.now());
      await mod.default(req, res);
    } catch (e) {
      res.writeHead(500, { "content-type": "text/plain" }).end("function error: " + e.message);
    }
  });
}

http
  .createServer((req, res) => {
    let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (urlPath.startsWith("/api/")) return runApi(req, res, urlPath.slice(5));
    if (urlPath.endsWith("/")) urlPath += "index.html";
    let file = path.normalize(path.join(ROOT, urlPath));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403).end();
      return;
    }
    // Clean URLs: /trust → /trust/index.html (same as Vercel's static routing)
    try {
      if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    } catch {}
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { "content-type": "text/plain" }).end("not found");
        return;
      }
      const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
      const headers = {
        "content-type": type,
        "accept-ranges": "bytes",
        "cache-control": "no-cache",
      };
      const range = req.headers.range;
      if (range) {
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        let start = m && m[1] ? Number(m[1]) : 0;
        let end = m && m[2] ? Number(m[2]) : st.size - 1;
        if (m && !m[1] && m[2]) {
          start = Math.max(0, st.size - Number(m[2]));
          end = st.size - 1;
        }
        end = Math.min(end, st.size - 1);
        if (start > end || start >= st.size) {
          res.writeHead(416, { "content-range": `bytes */${st.size}` }).end();
          return;
        }
        headers["content-range"] = `bytes ${start}-${end}/${st.size}`;
        headers["content-length"] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === "HEAD") return res.end();
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      headers["content-length"] = st.size;
      res.writeHead(200, headers);
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    });
  })
  .listen(PORT, () => {
    console.log(`heyclicky clone → http://localhost:${PORT}`);
  });
