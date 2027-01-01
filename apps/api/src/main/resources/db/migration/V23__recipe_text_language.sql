-- 번역하지 않고 원문 그대로 넣은 공개 레시피의 본문 언어(null = 한국어)
alter table recipes add column text_language varchar(8);
create index ix_recipes_text_language on recipes(text_language);
