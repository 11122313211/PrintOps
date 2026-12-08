import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(ROOT_DIR, "frontend");
const DEV_API_ORIGIN = process.env.PRINTOPS_DEV_API || "http://127.0.0.1:4174";

/**
 * In `vite dev`, fetch the per-process token from the local Python server's
 * `/` HTML so API calls with `X-PrintOps-Token` work seamlessly under HMR.
 */
function printopsDevTokenPlugin(): Plugin {
  return {
    name: "printops-dev-token",
    apply: "serve",
    async transformIndexHtml(html) {
      try {
        const res = await fetch(`${DEV_API_ORIGIN}/`, { cache: "no-store" });
        if (res.ok) {
          const text = await res.text();
          const match = text.match(
            /window\.__PRINTOPS_TOKEN__\s*=\s*("(?:\\.|[^"\\])*")\s*;/,
          );
          if (match?.[1]) {
            const script = `<script>window.__PRINTOPS_TOKEN__=${match[1]};</script>`;
            return html.replace("</head>", `${script}</head>`);
          }
        }
      } catch {
        // Local Python server may not be started yet; UI handles offline recovery cleanly.
      }
      return html;
    },
  };
}

export default defineConfig(({ mode }) => {
  const isStage = mode === "stage";
  const outDir = isStage
    ? path.resolve(FRONTEND_DIR, ".dist-stage")
    : path.resolve(ROOT_DIR, "web");

  return {
    root: FRONTEND_DIR,
    base: "/",
    plugins: [react(), tailwindcss(), printopsDevTokenPlugin()],
    resolve: {
      alias: {
        "@": path.resolve(FRONTEND_DIR, "src"),
      },
    },
    server: {
      host: "127.0.0.1",
      port: 5174,
      strictPort: false,
      proxy: {
        "/api": {
          target: DEV_API_ORIGIN,
          changeOrigin: false,
        },
      },
    },
    build: {
      outDir,
      emptyOutDir: true,
      target: "es2022",
      sourcemap: false,
      cssCodeSplit: false,
      rollupOptions: {
        input: {
          main: path.resolve(FRONTEND_DIR, "index.html"),
          "engines/markdown": path.resolve(FRONTEND_DIR, "src/engines/markdown.ts"),
          "engines/pdf_parser": path.resolve(FRONTEND_DIR, "src/engines/pdfParser.ts"),
          "engines/blueprint": path.resolve(FRONTEND_DIR, "src/engines/blueprint.ts"),
          "engines/workcard": path.resolve(FRONTEND_DIR, "src/engines/workcard.ts"),
        },
        preserveEntrySignatures: "exports-only",
        output: {
          manualChunks(id) {
            const norm = id.replaceAll("\\", "/");
            if (norm.includes("/src/engines/markdown.ts")) return "engines/markdown";
            if (norm.includes("/src/engines/pdfParser.ts") || norm.includes("/src/engines/core/pdfParserCore.mjs")) {
              return "engines/pdf_parser";
            }
            if (norm.includes("/src/engines/blueprint.ts") || norm.includes("/src/engines/core/blueprintCore.mjs")) {
              return "engines/blueprint";
            }
            if (norm.includes("/src/engines/workcard.ts") || norm.includes("/src/engines/core/workcardCore.mjs")) {
              return "engines/workcard";
            }
            if (norm.includes("node_modules/react-dom") || norm.includes("node_modules/react/")) {
              return "vendor-react";
            }
            if (norm.includes("node_modules/lucide-react")) {
              return "vendor-icons";
            }
            if (norm.includes("node_modules/@radix-ui") || norm.includes("node_modules/zustand")) {
              return "vendor-ui";
            }
            if (norm.includes("/src/components/dialogs/")) {
              return "chunk-dialogs";
            }
            if (norm.includes("/src/components/compare/") || norm.includes("/src/components/review/")) {
              return "chunk-views";
            }
            return undefined;
          },
          entryFileNames: (chunk) =>
            chunk.name.startsWith("engines/")
              ? `assets/${chunk.name}.js`
              : "assets/[name]-[hash].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  };
});
