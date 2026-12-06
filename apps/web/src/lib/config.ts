export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";
export const CONSOLE_URL = process.env.NEXT_PUBLIC_CONSOLE_URL ?? "http://localhost:3001";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
/**
 * 서버 컴포넌트(SSR · sitemap)가 부르는 API 주소. 운영에서는 systemd(sotdam-web.service)가 SOTDAM_INTERNAL_API_URL=http://127.0.0.1:4100/api/v1 을 주어
 * 공개 도메인 → nginx 를 한 바퀴 돌지 않고 같은 서버 안에서 바로 부른다. 브라우저 번들에서는 이 값이 비어 API_URL 과 같다.
 */
export const SERVER_API_URL = process.env.SOTDAM_INTERNAL_API_URL || API_URL;
