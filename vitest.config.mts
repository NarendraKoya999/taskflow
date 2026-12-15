import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

// Match the application's @/* -> ./src/* mapping in tsconfig.json.
export default defineConfig({
  test: {
    // Native node:test suite runs separately with node --test.
    exclude: [...configDefaults.exclude, "scripts/test-diagnostic-hosted.test.mjs"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
