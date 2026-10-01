import type { NextConfig } from "next";

// PLAT-03: the browser calls the API on this site's own origin; Next forwards
// /api/v1/* to the API server. One public URL then serves both, and the
// session cookie stays first-party wherever the site is opened from.
const apiInternalUrl = (process.env.API_INTERNAL_URL || "http://localhost:3001").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiInternalUrl}/api/v1/:path*` }];
  },
  // Lets `next dev` serve its assets when opened through a temporary public
  // demo tunnel (Cloudflare quick tunnels use *.trycloudflare.com).
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
