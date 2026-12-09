-- 공개 레시피를 화면 언어 전부로 미리 번역해 둔 글(tools/i18n/batch_translate.py → import/i18n/recipes.<언어>.json.gz).
-- source_hash: 번역한 원문(공개 레시피 파일의 hash). 레시피의 source_hash 와 같을 때만 쓴다(원문이 바뀌면 다시 AI 번역).
-- title: 목록 카드에 쓰는 번역 제목(본문 JSON 을 열지 않고 읽게).
alter table recipe_texts add column source_hash varchar(64);
alter table recipe_texts add column title varchar(300);
create index ix_recipe_texts_lang on recipe_texts (lang);
