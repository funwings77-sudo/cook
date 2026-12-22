-- 2026-12-22: 출처 표기 줄에 단계 사진 저작자·라이선스(CC BY · CC BY-SA)를 더하면서 400자로는 모자라 늘린다
alter table recipes alter column source_attribution varchar(4000);
