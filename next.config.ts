import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Prefetched pages stay usable for a day in an open tab, so showcases and
    // saved stories still open after the network drops.
    staleTimes: { static: 86_400 },
  },
};

export default nextConfig;
