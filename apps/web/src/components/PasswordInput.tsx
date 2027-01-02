"use client";

import { useState, type InputHTMLAttributes } from "react";
import { t } from "@sotdam/shared";
import { EyeIcon } from "./Icons";
import { inputCls } from "./ui";

/** 비밀번호 칸 + 오른쪽 눈 아이콘(보기 · 숨기기) */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input {...props} type={show ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${inputCls} !pr-14`} />
      <button type="button" aria-label={show ? t("비밀번호 숨기기") : t("비밀번호 보기")} aria-pressed={show} onClick={() => setShow((v) => !v)}
        className="absolute right-1.5 top-1 flex h-12 w-12 items-center justify-center rounded-[14px] text-muted hover:text-fg">
        <EyeIcon size={22} off={!show} />
      </button>
    </span>
  );
}
