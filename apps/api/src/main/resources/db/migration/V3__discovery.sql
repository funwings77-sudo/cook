-- v3 B1: 재료 사전 · 레시피 자동 계산 필드 · 가이드 · 상품 정보(100g당 가격 비교)

create table ingredients (
  slug varchar(80) primary key,
  name varchar(80) not null,
  group_code varchar(30) not null,
  alias_text text not null default '',
  data_json text not null,
  updated_at timestamp with time zone not null
);

-- 재료 사전으로 자동 계산('|EGG|MILK|' 형식 — LIKE 필터용)
alter table recipes add column allergens varchar(300) not null default '';
alter table recipes add column diets varchar(200) not null default '';
alter table recipes add column cost_per_serving_krw integer;
alter table recipes add column course varchar(20);
alter table recipes add column nutrition_auto boolean not null default false;
alter table recipes add column ingredient_slugs text not null default '';

create table guides (
  slug varchar(120) primary key,
  guide_type varchar(30) not null,
  title varchar(200) not null,
  summary varchar(1000) not null,
  cover_url varchar(500),
  region varchar(80),
  minutes integer not null default 5,
  tags_json text not null default '[]',
  sections_json text not null default '[]',
  related_recipe_ids_json text not null default '[]',
  sources_json text not null default '[]',
  status varchar(20) not null default 'PUBLISHED',
  updated_at timestamp with time zone not null
);
create index idx_guides_type on guides(guide_type);

-- 판매자 상품 정보 도구(내용량·재료 연결·영양·알레르기·원재료)
alter table products add column net_grams integer;
alter table products add column ingredient_slug varchar(80);
alter table products add column nutrition_json text;
alter table products add column allergens varchar(300) not null default '';
alter table products add column ingredients_text varchar(2000);
create index idx_products_ingredient on products(ingredient_slug);
