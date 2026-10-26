import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Server actions only carry form fields; video files go straight from the browser to Supabase Storage.
    serverActions: { bodySizeLimit: "1mb" },
  },
};

export default nextConfig;
