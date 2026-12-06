-- 테마(향토요리·정밀 레시피·명절 음식·한 그릇·저장 발효·김치·급식 메뉴·건강) — |LOCAL|ONE_BOWL|
alter table recipes add column themes varchar(300) not null default '';
