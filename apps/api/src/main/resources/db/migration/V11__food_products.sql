-- 가공식품(시판 제품) 정보 — Open Food Facts(ODbL 1.0) 한국 판매 제품. 레시피·판매 상품(products)과 섞지 않고 따로 둔다.
-- ODbL: 이 표를 데이터베이스째 내보내거나 공개하면 ODbL로 공개해야 한다. 화면에는 출처(Open Food Facts, ODbL)를 표시한다.
create table food_products (
  barcode varchar(20) primary key,
  name varchar(200) not null,
  name_en varchar(200),
  brand varchar(120),
  quantity varchar(60),
  net_grams double precision,
  categories varchar(1000) not null default '',
  ingredients_text text,
  allergens varchar(300) not null default '',
  traces varchar(300) not null default '',
  allergen_tags varchar(500) not null default '',
  per100g_json text,
  nutriscore varchar(1),
  nova integer,
  ingredient_slug varchar(80),
  linked_by varchar(20),
  source_modified varchar(10),
  source_hash varchar(64) not null,
  updated_at timestamp with time zone not null
);
create index ix_food_products_ingredient on food_products(ingredient_slug);
create index ix_food_products_name on food_products(name);
