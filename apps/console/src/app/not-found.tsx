import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <p className="font-serif text-[28px] font-bold">페이지를 찾을 수 없어요</p>
      <p className="mt-2 text-muted">주소를 다시 확인해 주세요.</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">콘솔 처음으로</Link>
    </div>
  );
}
