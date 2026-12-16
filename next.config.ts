import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The 3D manga reader is read from disk by app/manga/reader at request time.
  outputFileTracingIncludes: { "/manga/reader/[[...path]]": ["./manga-reader/**/*"] },
  experimental: {
    // Server actions only carry form fields; video files go straight from the browser to Supabase Storage.
    serverActions: { bodySizeLimit: "1mb" },
  },
};

export default nextConfig;
