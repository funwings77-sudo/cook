-- 2026-12-23: fill/ 사진(사진 없던 레시피를 채운 위키미디어 공용 사진)의 저작자 표시를 가져오기 허용 목록에 늦게 넣었다.
-- 그 전에 들어간 레시피는 저작자 표시 없이 저장됐으니, 해시를 비워 다음 시작 때 한 번 다시 가져오게 한다(가져오면 같은 해시로 돌아간다).
update recipes set source_hash = null
 where cover_url like '%/seed/public/fill/%' and cover_credit_json is null and source_original_id is not null;
