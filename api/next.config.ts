import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These load files at runtime and must not be bundled.
  serverExternalPackages: ["firebase-admin", "mammoth", "unpdf"],
  poweredByHeader: false,
  // The app for browsers, made by `npm run web:release` in mobile. Its screens have addresses of their own, and all of them are one page.
  rewrites: async () => [
    { source: "/app", destination: "/app/index.html" },
    { source: "/app/:path((?!_expo/|assets/).*)", destination: "/app/index.html" },
  ],
  headers: async () => [
    { source: "/app/:kind(_expo|assets)/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
  ],
};

export default nextConfig;
