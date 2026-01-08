import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "@swc/core";
import pkg from "./package.json" with { type: "json" };
const { dependencies } = pkg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, "app");
const pgliteDir = path.join(__dirname, "pglite/dist");

const mimeTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".ts": "text/javascript",
  ".tsx": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
};

const importMap = {
  imports: {
    "~/": "/",
    ...Object.fromEntries(
      Object.entries(dependencies).flatMap(([name, version]) => {
        return [
          [name, `https://esm.sh/${name}@${version}?bundle=false`],
          [`${name}/`, `https://esm.sh/${name}@${version}&bundle=false/`],
        ];
      })
    ),
  },
};

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
  <script type="importmap">
${JSON.stringify(importMap, null, 2)}
  </script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/client.entry.tsx"></script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // Serve index.html for root
  if (pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(html);
    return;
  }

  // Serve pglite files from pglite/dist folder
  if (pathname.startsWith("/pglite/")) {
    const pglitePath = pathname.replace("/pglite/", "");
    const filePath = path.join(pgliteDir, pglitePath);

    // Prevent directory traversal
    if (!filePath.startsWith(pgliteDir)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    try {
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath);
      const contentType = mimeTypes[ext] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not Found");
    }
    return;
  }

  // Serve static files from app folder
  let filePath = path.join(appDir, pathname);

  // Prevent directory traversal
  if (!filePath.startsWith(appDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  // Try to resolve file with extensions if not found
  const extensionsToTry = [".ts", ".tsx", ".js", ".jsx"];

  async function resolveFilePath(basePath) {
    // Check if path exists and is a file
    try {
      const stat = await fs.stat(basePath);
      if (stat.isFile()) {
        return basePath;
      }
    } catch {
      // File doesn't exist, continue to try extensions
    }

    // If no extension, try adding extensions
    if (!path.extname(basePath)) {
      for (const ext of extensionsToTry) {
        try {
          const stat = await fs.stat(basePath + ext);
          if (stat.isFile()) {
            return basePath + ext;
          }
        } catch {
          continue;
        }
      }
    }
    return null;
  }

  try {
    const resolvedPath = await resolveFilePath(filePath);
    if (!resolvedPath) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    filePath = resolvedPath;

    const data = await fs.readFile(filePath, "utf-8");
    const ext = path.extname(filePath);
    const contentType = mimeTypes[ext] || "application/octet-stream";

    // Transpile TypeScript/TSX files
    if (ext === ".ts" || ext === ".tsx") {
      const result = await transform(data, {
        filename: filePath,
        jsc: {
          parser: {
            syntax: "typescript",
            tsx: ext === ".tsx",
          },
          transform: {
            react: {
              runtime: "automatic",
            },
          },
          target: "esnext",
        },
        module: {
          type: "es6",
        },
      });
      res.writeHead(200, { "Content-Type": contentType });
      res.end(result.code);
    } else {
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    }
  } catch (err) {
    res.writeHead(404);
    res.end("Not Found");
  }
});

const PORT = 3000;

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
});
