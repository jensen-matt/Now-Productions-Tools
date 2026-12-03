import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	root: __dirname,
	// Served by Express under /opening-title (see app/server.mjs) so it can
	// sit alongside the landing page and the other tools on the same port.
	base: "/opening-title/",
	plugins: [react()],
	build: {
		outDir: path.join(__dirname, "dist"),
		emptyOutDir: true,
	},
});
