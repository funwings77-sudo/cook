import type { Metadata } from "next";
import { Screen } from "@/components/ui";
import { PageHead } from "@/components/v3ui";
import { OPERATOR } from "@/lib/legal";

// 개인정보처리방침 — 법적 문서라 한국어 원문만 둔다(번역은 참고용이 될 수 있어 넣지 않음).
// 코드에서 실제로 모으고 보내는 정보 기준으로 썼다(2026-12-20). 기능을 바꾸면 이 문서도 함께 고친다.
const EFFECTIVE = "2026년 12월 20일";

export const metadata: Metadata = { title: "개인정보처리방침 · 솥담" };

type Row = [string, string, string];

const collect: Row[] = [
  ["회원 가입 · 로그인", "이메일, 비밀번호(복원할 수 없게 암호화해 저장), 닉네임", "회원 식별, 로그인, 공지"],
  ["소셜 로그인(카카오 · 네이버 · 구글)", "해당 서비스가 주는 회원 식별값, 이메일, 닉네임", "간편 가입 · 로그인"],
  ["성인 인증(담금주 · 술 기능)", "생년월일", "만 19세 이상인지 확인"],
  ["이용하면서 직접 입력", "피하는 재료, 냉장고 재료, 단위 설정, 직접 쓴 레시피 · 글 · 댓글", "맞춤 추천, 냉장고 털기, 내 레시피 보관"],
  ["사진 · 영상 올리기", "올린 사진 · 영상(사진에 담긴 내용 포함)", "레시피 사진, 사진 · 영상으로 레시피 만들기"],
  ["체험단 당첨 시", "받는 분 이름, 연락처, 주소", "체험 상품 배송"],
  ["유료 이용 시", "결제 수단 정보는 결제사가 직접 받고, 솥담은 결제 결과(주문번호 · 금액 · 상태)만 받음", "결제 확인, 환불"],
  ["자동으로 생기는 정보", "접속 기록, 기기 · 브라우저 정보, 이용 횟수(AI 기능 월 사용량 등)", "보안, 오류 확인, 사용 한도 관리"],
  ["오늘의 한 솥(게임)", "푼 날짜, 점수, 고른 답. 로그인하지 않으면 기기가 만든 임의 번호로만 구분하고 90일 뒤 지워요", "이어 풀기, 연속 기록, 문제 개선"],
];

const extract: string[] = [
  "사진 · 촬영: 올린 사진(최대 4장)을 AI 서비스로 보내 재료와 순서를 읽어요. 사진은 레시피 사진으로 쓰기 위해 솥담 서버에 보관되며, 내 계정에서 지울 수 있어요.",
  "영상 업로드: 올린 영상은 서버 임시 폴더에 잠깐 두고, 장면 사진(최대 24장)과 소리만 뽑은 뒤 바로 지워요. 장면 사진은 AI 서비스로, 소리는 말을 글로 받아 적는 서비스로 보내요. 영상 · 장면 사진 · 소리는 남기지 않아요.",
  "영상 링크: 공개된 영상의 제목 · 설명란(캡션) · 대표 이미지만 각 플랫폼의 공식 공개 기능(YouTube Data API · oEmbed, TikTok oEmbed, Instagram oEmbed)으로 읽고, AI 서비스로 보내 레시피 초안을 만들어요. 영상은 내려받지 않고, 캡션과 대표 이미지는 저장하지 않으며, 원본 링크만 레시피와 함께 저장해요. 설명란에 레시피 웹페이지 링크가 있으면 그 페이지의 재료 목록도 읽어요.",
  "이렇게 만든 레시피는 개인용으로만 저장되고 공개 · 판매할 수 없어요. 보낸 내용은 광고나 개인 성향 분석에 쓰지 않아요.",
];

const vendors: Row[] = [
  ["Anthropic, PBC (미국)", "사진 · 영상 장면 · 링크 정보로 레시피 초안 만들기, AI 요리 도우미", "요청을 처리하는 동안(각 회사 정책에 따름)"],
  ["OpenAI, L.L.C. (미국)", "영상 속 말을 글로 받아 적기(영상에서 뽑은 소리만)", "요청을 처리하는 동안(각 회사 정책에 따름)"],
  ["Google LLC (미국)", "레시피 단계 그림 · 영상 만들기(레시피 글만 보냄), 구글 로그인, YouTube 공개 정보 읽기", "요청을 처리하는 동안(각 회사 정책에 따름)"],
  ["Meta Platforms, Inc. (미국)", "릴스 링크의 공개 캡션 · 대표 이미지 읽기(링크 주소만 보냄)", "요청을 처리하는 동안"],
  ["TikTok (싱가포르 등)", "틱톡 링크의 공개 캡션 · 대표 이미지 읽기(링크 주소만 보냄)", "요청을 처리하는 동안"],
  ["Vercel Inc. (미국)", "웹 화면 호스팅", "서비스 이용 기간"],
  ["Google Cloud (서울 리전)", "API 서버 · 데이터베이스 · 파일 보관", "서비스 이용 기간"],
  ["토스페이먼츠(주) (한국)", "결제 처리", "관계 법령에 따른 기간"],
  ["RevenueCat, Inc. (미국)", "앱 구독 결제 확인", "구독 기간"],
  ["Expo (650 Industries, Inc., 미국)", "앱 알림 보내기(기기 알림 토큰)", "알림을 끌 때까지"],
  ["(주)카카오 · 네이버(주) (한국)", "카카오 · 네이버 로그인, 카카오톡 공유", "회원 탈퇴 시까지"],
];

function Table({ head, rows }: { head: Row; rows: Row[] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
        <thead><tr>{head.map((h) => <th key={h} className="border-b border-line py-2 pr-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="align-top">{r.map((c, i) => <td key={i} className="border-b border-line py-2 pr-3">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function H({ n, children }: { n: number; children: React.ReactNode }) {
  return <h2 className="mt-8 text-[19px] font-semibold leading-[27px] tracking-[-0.6px]">{n}. {children}</h2>;
}

export default function PrivacyPage() {
  const op = OPERATOR;
  return (
    <Screen className="max-w-2xl">
      <PageHead title="개인정보처리방침" soft="솥담은" strong="필요한 정보만 받아요" sub={`시행일 ${EFFECTIVE}`} />
      <div className="mt-6 space-y-3 text-[15px] leading-relaxed">
        <p>{op.name || "운영자"}(이하 &lsquo;솥담&rsquo;)는 「개인정보 보호법」에 따라 이용자의 개인정보를 보호하고, 관련 고충을 빨리 처리할 수 있도록 이 방침을 둡니다.</p>

        <H n={1}>받는 정보와 쓰는 곳</H>
        <Table head={["언제", "무엇을", "어디에 쓰나"]} rows={collect} />
        <p className="text-[14px] text-muted">광고 · 분석용 추적 도구는 쓰지 않아요. 브라우저에는 화면 언어(쿠키)와 화면 설정 · 게임 기록 같은 이용 상태(로컬 저장소)만 저장해요.</p>

        <H n={2}>사진 · 영상 · 영상 링크로 레시피 가져오기</H>
        <ul className="list-disc space-y-2 pl-5">{extract.map((x) => <li key={x}>{x}</li>)}</ul>

        <H n={3}>보관 기간과 파기</H>
        <ul className="list-disc space-y-2 pl-5">
          <li>회원 정보는 탈퇴할 때까지 보관해요. 탈퇴하면 이메일 · 닉네임 · 생년월일 · 소셜 로그인 연결과 냉장고 · 장보기 · 식단 · 저장한 레시피 · 내 레시피 · 알림 · 비공개 기록과 비공개 사진을 바로 지워요. 서버 백업에는 최대 14일 동안 남았다가 자동으로 지워져요.</li>
          <li>탈퇴한 뒤에도 공개한 레시피 · 글 · 후기는 남고, 작성자는 &lsquo;탈퇴한 회원&rsquo;으로 바뀌어요. 지우고 싶으면 탈퇴 전에 직접 지우거나 문의 이메일로 요청해 주세요.</li>
          <li>체험단 배송 정보는 배송이 끝나고 체험 기간이 끝나면 지워요.</li>
          <li>결제 기록은 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 5년(대금 결제 · 재화 공급 기록), 3년(소비자 불만 · 분쟁 처리 기록) 동안 보관해요. 접속 기록은 「통신비밀보호법」에 따라 3개월 보관해요.</li>
          <li>올린 영상은 장면과 소리를 뽑자마자 지우고, 사진 · 영상 처리 작업 기록은 1시간 안에 지워요.</li>
          <li>전자 파일은 되살릴 수 없는 방법으로 지워요.</li>
        </ul>

        <H n={4}>다른 회사에 맡기는 일 · 나라 밖으로 옮기는 정보</H>
        <p>솥담은 이용자의 개인정보를 팔거나 다른 회사에 제공하지 않아요. 서비스를 운영하려고 아래 회사에 일을 맡기며, 그중 일부는 나라 밖에서 처리돼요. 해당 기능을 쓸 때 필요한 정보만, 암호화된 통신(HTTPS)으로 보내요.</p>
        <Table head={["받는 곳(나라)", "맡기는 일 · 보내는 정보", "보관 기간"]} rows={vendors} />
        <p className="text-[14px] text-muted">나라 밖으로 옮기는 것을 원하지 않으면 해당 기능(사진 · 영상 · 링크로 가져오기, AI 도우미, 소셜 로그인 등)을 쓰지 않으면 돼요. 다만 웹 화면 호스팅은 서비스 이용에 꼭 필요해요.</p>

        <H n={5}>이용자의 권리</H>
        <ul className="list-disc space-y-2 pl-5">
          <li>언제든 내 개인정보를 보거나 고치거나 지우도록, 처리를 멈추도록 요구할 수 있어요. 내 정보 화면에서 직접 고칠 수 있고, 내 정보 화면 맨 아래 &lsquo;회원 탈퇴&rsquo;로 언제든 직접 탈퇴할 수 있어요. 아래 문의 이메일로 요청해도 지체 없이 처리해요.</li>
          <li>만 14세 미만은 가입할 수 없어요.</li>
        </ul>

        <H n={6}>안전하게 지키는 방법</H>
        <ul className="list-disc space-y-2 pl-5">
          <li>비밀번호는 복원할 수 없게 암호화하고, 모든 통신은 HTTPS로 암호화해요.</li>
          <li>관리자 권한을 최소한으로 두고, 서버 접속은 키로만 허용해요.</li>
          <li>데이터는 매일 백업하고, 백업은 14일이 지나면 지워요.</li>
        </ul>

        <H n={7}>개인정보 보호책임자 · 문의</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>운영자: {op.name || "—"}</li>
          <li>개인정보 보호책임자: {op.officer || "—"}</li>
          <li>문의: {op.email ? <a className="underline" href={`mailto:${op.email}`}>{op.email}</a> : "—"}</li>
        </ul>
        <p className="text-[14px] text-muted">개인정보 침해 신고 · 상담: 개인정보침해신고센터(privacy.kisa.or.kr, 국번 없이 118), 개인정보분쟁조정위원회(kopico.go.kr, 1833-6972), 대검찰청(spo.go.kr, 1301), 경찰청(ecrm.police.go.kr, 182)</p>

        <H n={8}>방침이 바뀌면</H>
        <p>내용이 바뀌면 시행 7일 전(이용자에게 불리하게 바뀌면 30일 전)부터 이 페이지와 공지로 알려요.</p>
      </div>
    </Screen>
  );
}
