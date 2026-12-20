-- 회원 탈퇴: 사용자 줄은 남기고(결제 · 정산 기록이 가리킴) 개인정보를 지운 뒤 탈퇴 시각을 적는다
alter table users add column deleted_at timestamp;
