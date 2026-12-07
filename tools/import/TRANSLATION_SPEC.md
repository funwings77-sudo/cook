# 영어 레시피 → 한국어 번역 규칙 (솥담 공개 레시피)

입력: 영어 레시피 배열(JSON). 출력: 같은 순서의 번역 배열(JSON). 레시피 사실(재료·분량·순서·온도·시간)을 바꾸지 않는다.
원문 문장을 그대로 옮기는 직역보다, 한국 가정에서 따라 하기 쉬운 자연스러운 한국어로 쓴다. 없는 내용을 지어내지 않는다.

## 출력 한 개의 모양
```json
{
  "id": "입력 id 그대로",
  "skip": false,
  "skipReason": null,
  "title_ko": "한국어 요리 이름",
  "summary_ko": "한두 문장 소개(원문 소개가 있으면 그 사실만, 없으면 어떤 요리인지 짧게)",
  "ingredients": [
    {"name_ko": "재료 이름", "amount_ko": "200g", "note_ko": "깍둑썰기", "grams": 200, "optional": false}
  ],
  "steps": ["단계 1 문장", "단계 2 문장"],
  "tips_ko": ["팁·응용(원문 notes에서)"],
  "servings": 4,
  "minutes": 45,
  "country": "IT",
  "level": "EASY",
  "category": "COOKING",
  "course": "MAIN",
  "adultOnly": false
}
```

## 필드 규칙
- **title_ko**: 한국에서 쓰는 이름이 있으면 그것(예: Pancakes → 팬케이크, Shepherd's Pie → 셰퍼드 파이). 고유 요리명은 소리 나는 대로 적고 필요하면 괄호에 짧은 설명(예: "졸로프 라이스(서아프리카 토마토 볶음밥)").
- **ingredients**: 원문 한 줄 = 한 항목. 묶음 제목 줄(예: "For the sauce:")은 항목으로 만들지 말고 버린다.
  - **name_ko**: 재료 이름만(손질·상태는 note_ko로). 한국에서 흔한 이름을 쓴다(all-purpose flour → 중력분, heavy cream → 생크림, scallion → 대파 아님 → 쪽파/실파, cilantro → 고수, bell pepper → 파프리카).
  - **amount_ko**: 미터법으로. cup=240ml, tbsp=큰술(15ml), tsp=작은술(5ml), oz=28g, lb=454g, fl oz=30ml, stick butter=113g, °F→°C(반올림, 5 단위). 부피 재료는 "1컵(240ml)", 숫자 무게는 "200g". 원문에 양이 없으면 "약간"·"적당량" 또는 null.
  - **grams**: 그 재료의 무게(g) 추정값. 확실하지 않으면 null(소금 약간 등). 물·우유 같은 액체는 ml≈g.
  - **optional**: 원문에 optional/to taste·garnish(선택)라고 되어 있으면 true.
- **steps**: 원문 순서대로. 한 단계가 너무 길면 두세 개로 나눠도 되지만 순서·내용은 그대로. 말투는 "~해요"체("양파를 잘게 썰어요.", "180°C 오븐에서 25분 구워요."). 온도는 °C로, 시간은 "25분"처럼 숫자로(타이머가 숫자를 읽는다).
- **tips_ko**: 원문 notes·variations에서 쓸모 있는 것만 최대 5개. 원문 소개의 개인 이야기는 넣지 않는다.
- **servings**: 정수(모르면 원문 servings에서, 그래도 없으면 null). **minutes**: 전체 조리 시간 정수(원문 time에서, 없으면 null).
- **country**: 요리의 나라 ISO 2글자(IT, FR, US, GB, IN, NG, MX, CN, JP, TH, ET 등). 정할 수 없으면 null.
- **level**: EASY / MEDIUM / CHALLENGE (원문 difficulty 1~2 → EASY, 3 → MEDIUM, 4~5 → CHALLENGE, 없으면 판단).
- **category**: COOKING / BAKING(빵·케이크·쿠키·파이 등 오븐 반죽) / FERMENTATION(김치·피클·요거트 등 발효).
- **course**: RICE, NOODLE, MAIN, SIDE, SOUP, SALAD, BREAD, DESSERT, DRINK, SAUCE, PRESERVE 중 하나.
- **adultOnly**: 술이 주재료로 많이 들어가 익혀도 남는 경우만 true(예: 럼 케이크 시럽). 조리용 와인 조금은 false.

## 건너뛰기(skip=true, 나머지 필드는 비워도 됨)
- 술을 만드는 법(양조·담금주·증류)이나 술 음료, 증류에 관한 내용
- 독성 위험 재료(독버섯, 생 엘더베리 대량, 날 콩 등)를 안전 조치 없이 쓰는 것
- 재료나 순서가 빠져 따라 할 수 없는 것, 레시피가 아닌 문서(목록·설명 페이지)
- 다른 레시피를 참조하기만 하고 내용이 없는 것
skipReason에 한국어로 짧게(예: "술 만들기", "재료 없음").

## 파일 쓰기
- 번역한 결과를 20개씩 끊어 지정된 폴더에 `out-<묶음번호>-<순번 두 자리>.json`(예: out-03-00.json, out-03-01.json)으로 저장한다. 각 파일은 JSON 배열 하나.
- 파일마다 쓰고 나서 `python -I -c "import json,sys;json.load(open(sys.argv[1],encoding='utf-8'))" <파일>`로 JSON이 맞는지 확인한다.
- 입력의 모든 id가 정확히 한 번씩 나와야 한다(건너뛴 것도 skip=true로).
- 저장은 UTF-8.
