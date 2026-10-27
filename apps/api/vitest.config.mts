import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.e2e-spec.ts"],
    // The real-database suites boot the whole app and register accounts in
    // beforeAll; run side by side, that can take longer than the 10 s default.
    hookTimeout: 60_000,
  },
});
