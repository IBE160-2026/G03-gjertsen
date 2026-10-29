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
  },
};

export default nextConfig;
