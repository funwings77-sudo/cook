/** 김이 나는 검은 가마솥(오늘의 한 솥) — 이 프로젝트를 위해 그린 그림 */
export function Pot({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 138" aria-hidden className={className}>
      <path d="M60 122q-8-18 8-30 0 14 12 16 0-16 16-22-2 18 12 20 4-14 18-18-2 16 12 18 6-14 20-18 0 16 14 20 4-14 18-18 0 16 14 18 8-8 10-18 18 14 12 32z" fill="#ffb02e" />
      <path d="M38 40h224c0 46-34 78-112 78S38 86 38 40z" fill="#403532" />
      <path d="M38 40h60c-4 34 10 62 34 77C66 113 38 82 38 40z" fill="#6d605b" opacity=".55" />
      <path d="M14 58h30v12H14zM256 58h30v12h-30z" fill="#554843" />
      <ellipse cx="150" cy="38" rx="116" ry="25" fill="#7d6e68" /><ellipse cx="150" cy="38" rx="104" ry="19" fill="#d9532f" />
      <ellipse cx="112" cy="36" rx="17" ry="6" fill="#ffd23f" /><ellipse cx="180" cy="42" rx="14" ry="5" fill="#fff" />
      <path d="M140 31q14-6 24 1-10 6-24-1zM204 33q12-5 20 1-9 5-20-1z" fill="#5f9e3b" />
      <circle cx="86" cy="42" r="4" fill="#ffc2a8" /><circle cx="151" cy="46" r="3" fill="#ffc2a8" />
    </svg>
  );
}
