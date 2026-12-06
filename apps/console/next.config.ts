import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(__dirname, "../..");

const nextConfig: NextConfig = {
  // 개발 서버가 .next를 쓰는 중에도 빌드 확인을 할 수 있게(예: NEXT_DIST_DIR=.next-build npx next build)
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  transpilePackages: ["@sotdam/shared"],
  poweredByHeader: false,
  // 운영 배포(deploy/gcp): node .next/standalone/apps/console/server.js 하나로 돈다. next dev 에는 영향 없음
  output: "standalone",
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default nextConfig;
