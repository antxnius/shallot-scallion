// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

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

/** Every copy carries the licence of the project, and the notice that three.js asks for. */
function licences(): Plugin {
  return {
    name: "scallion-licences",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "LICENSE", source: readFileSync(new URL("../LICENSE", import.meta.url)) });
      const text = readFileSync(new URL("../node_modules/three/LICENSE", import.meta.url), "utf8");
      this.emitFile({ type: "asset", fileName: "THIRD-PARTY-LICENSES.txt", source: `three.js (https://threejs.org)\n\n${text}` });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [developmentPolicy(), licences()],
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
});
