import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These load files at runtime and must not be bundled.
  serverExternalPackages: ["firebase-admin", "mammoth", "unpdf"],
  poweredByHeader: false,
};

export default nextConfig;
