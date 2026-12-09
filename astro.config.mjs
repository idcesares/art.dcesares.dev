import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  site: "https://art.dcesares.dev",
  image: {
    service: {
      entrypoint: "astro/assets/services/sharp",
    },
  },
});
