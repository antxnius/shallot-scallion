// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { noticesText, npmPackages, rustCrates } from "../scripts/notices.mjs";

/**
 * The built page forbids everything that does not come from its own folder. While developing, Vite
 * injects styles and talks to its own server, so only there the policy is loosened a little.
 */
function developmentPolicy(): Plugin {
  return {
    name: "scallion-development-policy",
    apply: "serve",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => html.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'").replace("connect-src 'self'", "connect-src 'self' ws://localhost:* ws://127.0.0.1:*"),
    },
  };
}

/** In the desktop program the page talks to its casing through an address of its own. */
function desktopPolicy(mode: string): Plugin {
  return {
    name: "scallion-desktop-policy",
    transformIndexHtml: {
      order: "pre",
      handler: (html) => (mode === "desktop" ? html.replace("connect-src 'self'", "connect-src 'self' ipc: http://ipc.localhost") : html),
    },
  };
}

/** Every copy carries the licence of the project, and those of everything that was built in. */
function licences(mode: string): Plugin {
  return {
    name: "scallion-licences",
    apply: "build",
    generateBundle(_, bundle) {
      this.emitFile({ type: "asset", fileName: "LICENSE", source: readFileSync(new URL("../LICENSE", import.meta.url)) });
      const folders = new Set<string>();
      for (const file of Object.values(bundle)) {
        if (file.type !== "chunk") continue;
        for (const id of Object.keys(file.modules)) {
          const folder = /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id)?.[1];
          if (folder) folders.add(folder);
        }
      }
      const packages = [...npmPackages([...folders]), ...(mode === "desktop" ? rustCrates() : [])];
      this.emitFile({ type: "asset", fileName: "THIRD-PARTY-LICENSES.txt", source: noticesText(packages) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [developmentPolicy(), desktopPolicy(mode), licences(mode)],
  server: { host: "127.0.0.1", fs: { allow: [fileURLToPath(new URL("..", import.meta.url))] } },
  preview: { host: "127.0.0.1" },
  build: {
    outDir: fileURLToPath(new URL("../dist/editor", import.meta.url)),
    emptyOutDir: true,
    target: "es2023",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three/ }] } } },
  },
}));
