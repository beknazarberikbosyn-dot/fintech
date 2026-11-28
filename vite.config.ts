import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// BASE_PATH is set by the GitHub Pages workflow (e.g. "/socialtech/").
// Vercel and local dev serve from the root.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [react()],
});
