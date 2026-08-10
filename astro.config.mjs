import { defineConfig } from "astro/config";

// Repo is named YOUR_USERNAME.github.io, so no `base` path is needed —
// the site is served from the domain root.
export default defineConfig({
  site: "https://YOUR_USERNAME.github.io",
});
