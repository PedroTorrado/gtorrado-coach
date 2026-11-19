import type { NextConfig } from "next";

const config: NextConfig = {
  // The knowledge docs are read from disk at runtime as a fallback when the DB copy is missing.
  outputFileTracingIncludes: { "/**": ["./knowledge/**/*.md"] },
  serverExternalPackages: ["web-push"],
};

export default config;
