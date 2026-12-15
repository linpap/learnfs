import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The old address redirects, except /api so pending payment webhooks still work
  async redirects() {
    return [
      {
        source: '/:path((?!api/).*)',
        has: [{ type: 'host', value: 'learnfs-sigma.vercel.app' }],
        destination: 'https://learnfs.greensolz.com/:path',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
