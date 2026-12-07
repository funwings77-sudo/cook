-- 공개 레시피의 '참고 사진'(위키미디어 공용의 같은 요리 사진) 저작자·라이선스·원본 주소.
-- 레시피 자체 사진이 아니라서 화면에 '참고 사진'과 함께 보여 준다. 출처 사진(식약처 등)·크리에이터 사진은 null.
alter table recipes add column cover_credit_json text;
