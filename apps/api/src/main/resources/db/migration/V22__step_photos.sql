-- 단계 사진이 있는 레시피만 찾기: 사람이 찍은 단계 사진이 한 장이라도 있으면 true (AI 그림은 주소 끝이 #ai 라 세지 않는다)
alter table recipes add column step_photos boolean not null default false;
update recipes set step_photos = true where regexp_like(steps_json, '"imageUrl" *: *"[^"#]+"');
create index ix_recipes_step_photos on recipes(step_photos);
