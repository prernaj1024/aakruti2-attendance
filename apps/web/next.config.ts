import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// One .env at the monorepo root is shared by the web app, the worker and Prisma.
const rootEnv = path.resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the dev badge away from the admin sidebar's sign-out button.
  devIndicators: { position: "bottom-right" },
  // Public HTTPS tunnels for testing on real phones (camera + location need HTTPS).
  allowedDevOrigins: ["*.lhr.life", "*.localhost.run", "*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok.app"],
  // Native Node addons and the DB driver stay outside the bundle.
  serverExternalPackages: ["@node-rs/argon2", "@prisma/client", "pg", "exceljs", "pdf-lib"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
