/** @type {import('next').NextConfig} */
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const nextConfig = {
  // MISSION: GROUNDED_EXECUTION (v1.0_PROD)
  // MISSION: GROUNDED_EXECUTION (v1.0_PROD)
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  turbopack: {},
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        dns: false,
        path: false,
        os: false,
        crypto: false,
        stream: false,
        "better-sqlite3": false,
        bindings: false,
        "node-gyp": false,
      };
    }
    return config;
  },
};

export default nextConfig;
