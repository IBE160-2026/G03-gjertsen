import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components / Partial Prefetching (Next 16-standarden for
  // statisk/cachbart innhold) er bevisst slått av: denne appen leser og
  // skriver mutable data (timeføringer, planer) på nær sagt hver side og
  // hver request, og har ingen innhold som egner seg for prerendering.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    // store.ts leser datafiler fra en katalog som kan overstyres med
    // DATA_SEED_DIR / DATA_RUNTIME_DIR (brukes av testene). Turbopack kan da
    // ikke vite hvilke filer som leses og advarer om "tracing of the whole
    // project" — det har bare betydning for standalone-deploy, ikke for
    // denne lokale appen.
    ignoreIssue: [{ path: "**/src/lib/store.ts", title: /Dynamic filesystem access/ }],
  },
};

export default nextConfig;
