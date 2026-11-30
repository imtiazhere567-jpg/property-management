import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen reads live data (demo clock, payments, messages), so the classic
  // dynamic rendering model is used instead of Cache Components.
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    // Keep visited / prefetched screens in the browser so switching tabs is instant.
    // Any server action (revalidatePath) or live update (router.refresh) clears this cache.
    staleTimes: { dynamic: 30, static: 300 },
    // Condition photos are sent to server actions one at a time (resized in the browser first).
    serverActions: { bodySizeLimit: "6mb" },
  },
  // The AI comparison reads the demo room photos from /public on the server.
  outputFileTracingIncludes: { "/**": ["./public/demo/rooms/**/*"] },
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
