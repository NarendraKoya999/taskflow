import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Match the application's @/* -> ./src/* mapping in tsconfig.json.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
