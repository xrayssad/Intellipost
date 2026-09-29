import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep /api/v1/letters/ intact. Stripping the slash makes FastAPI
  // redirect the browser to the private API host and drop the login token.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    const api = process.env.API_PROXY_TARGET || "http://127.0.0.1:8000";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${api}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
