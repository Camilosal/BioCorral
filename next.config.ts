import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  deploymentId: process.env.NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION || undefined,
  experimental: {
    // Keep the browser interactive in previews that do not forward the dev WebSocket.
    reactDebugChannel: false,
  },
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [{
      source: "/sw.js",
      headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
    }];
  },
  async redirects() {
    return ["semilla", "ciclo-60d", "semestral-ponedora", "mediano-mensual"].map((slug) => ({
      source: `/planes/${slug}`,
      destination: "/planes#calculadora",
      permanent: true,
    }));
  },
};

export default nextConfig;
