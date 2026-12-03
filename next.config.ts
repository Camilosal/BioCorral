import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Keep the browser interactive in previews that do not forward the dev WebSocket.
    reactDebugChannel: false,
  },
  turbopack: {
    root: process.cwd(),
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
