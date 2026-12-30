// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

import { shallot } from "@dylanebert/shallot/vite";
import { defineConfig } from "vite";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [shallot(import.meta.dirname)],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 4096 },
  // The library is used from its source two folders up.
  server: { host: "127.0.0.1", fs: { allow: ["../.."] } },
});
