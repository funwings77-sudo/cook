-- 알림을 화면 언어로 보이게(2026-12-08). 지금처럼 한국어 문장(title·body)도 남기고,
-- 한국어 원문 틀(예: '{who}님이 팔로우해요')과 채울 값(JSON)을 함께 둔다 → 웹·앱이 t(틀, 값)으로 바꿔 보여 준다.
-- 틀이 없는 옛 알림·자유 문장 알림은 null(저장된 글 그대로 보여 줌).
alter table notifications add column title_key varchar(300);
alter table notifications add column title_params text;
alter table notifications add column body_key varchar(1000);
alter table notifications add column body_params text;
-- 푸시를 받는 기기의 화면 언어(ko가 아니면 푸시는 그 말의 짧은 안내 문장으로 보낸다)
alter table device_tokens add column locale varchar(10);
