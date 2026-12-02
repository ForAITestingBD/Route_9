import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      reporter: ["text", "lcov"],
      include: ["lib/eta.ts", "lib/geo.ts", "lib/tracking/**", "lib/validation/**"],
    },
  },
});
