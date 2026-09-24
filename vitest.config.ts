import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test files share one on-disk SQLite file (server/data/app.db), matching how the app runs
    // for real. Running files in parallel opens multiple connections to it at once and can hit
    // "database is locked"; running them one at a time avoids that without adding DB-path
    // configuration that the app doesn't otherwise need.
    fileParallelism: false,
  },
});
