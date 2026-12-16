import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.TASKFLOW_EXPORT === "1"
    ? { output: "export" as const, trailingSlash: true }
    : { cacheComponents: true, partialPrefetching: true }),
  turbopack: {
    ...(process.env.TASKFLOW_EXPORT === "1"
      ? { root: process.cwd() + "/../.." }
      : {}),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
