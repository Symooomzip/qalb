import { defineConfig } from "vite";
// link previews need a full address; Vercel gives it when it builds
const site = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "qalb-ecg.vercel.app"}`;
export default defineConfig({ plugins: [{ name: "site-address", transformIndexHtml: (html) => html.replaceAll("SITE_ADDRESS", site) }], build: { target: "es2022" }, server: { watch: { ignored: ["**/.cache/**", "**/data/**", "**/.venv/**", "**/models/**"] } } });
