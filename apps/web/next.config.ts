import path from "node:path";
import type { NextConfig } from "next";

// 모노레포 루트: packages/shared(file: 링크)를 Turbopack이 따라갈 수 있게 한다.
const monorepoRoot = path.join(__dirname, "..", "..");

const nextConfig: NextConfig = {
  transpilePackages: ["@sotdam/shared"],
  turbopack: { root: monorepoRoot },
  outputFileTracingRoot: monorepoRoot,
  poweredByHeader: false,
  // 개발 서버(.next)와 겹치지 않게 빌드 확인용 폴더를 따로 줄 수 있다: NEXT_DIST_DIR=build/next-check next build
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
