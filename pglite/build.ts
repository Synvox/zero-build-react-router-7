import { build } from "vite";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const outdir = path.join(__dirname, "dist");

async function buildDb() {
  // Ensure dist directory exists
  fs.mkdirSync(outdir, { recursive: true });

  // Copy PGlite WASM and data files
  const pgliteDistDir = path.join(
    __dirname,
    "..",
    "node_modules/@electric-sql/pglite/dist"
  );
  const filesToCopy = ["pglite.wasm", "pglite.data"];

  for (const file of filesToCopy) {
    const src = path.join(pgliteDistDir, file);
    const dest = path.join(outdir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      console.log(`Copied ${file}`);
    } else {
      console.warn(`Warning: ${file} not found at ${src}`);
    }
  }

  // Bundle the worker file
  await build({
    configFile: false,
    build: {
      lib: {
        entry: path.join(__dirname, "worker.ts"),
        formats: ["es"],
        fileName: () => "worker.js",
      },
      outDir: outdir,
      emptyOutDir: false,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    resolve: {
      conditions: ["browser"],
    },
    logLevel: "warn",
  });

  // Bundle the db file
  await build({
    configFile: false,
    build: {
      lib: {
        entry: path.join(__dirname, "db.ts"),
        formats: ["es"],
        fileName: () => "db.js",
      },
      outDir: outdir,
      emptyOutDir: false,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    resolve: {
      conditions: ["browser"],
    },
    worker: {
      format: "es",
    },
    logLevel: "warn",
  });

  // Generate declaration files with tsc
  const globalDts = path.join(__dirname, "..", "global.d.ts");
  execSync(
    `tsc --declaration --emitDeclarationOnly --outDir ${outdir} --moduleResolution bundler --module esnext --target esnext --skipLibCheck ${globalDts} ${path.join(__dirname, "worker.ts")} ${path.join(__dirname, "db.ts")}`,
    { stdio: "inherit" }
  );

  console.log("Build complete!");
}

buildDb().catch((err) => {
  console.error(err);
  process.exit(1);
});
