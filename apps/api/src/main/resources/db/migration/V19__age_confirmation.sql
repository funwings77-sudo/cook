-- 만 14세 이상 확인(가입할 때 스스로 확인한 시각). 이 칸이 생기기 전에 가입한 계정은 비어 있다.
alter table users add column age_confirmed_at timestamp;
