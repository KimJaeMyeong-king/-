# 말씀 성경

개역한글(여호와·세례 표기) 본문을 기본으로, 절마다 **관주 · 원어(히브리어/헬라어) · 한글 원어사전 · 개혁주의 주석 · 배경 · 역본 대조**를 무료로 볼 수 있는 웹 성경 앱입니다.

- 본문에 **소제목**(한글), **예수님 말씀 붉은 글씨**, **관주 표시(ㄱ·ㄴ·ㄷ)** 가 나옵니다. 설정에서 각각 끌 수 있습니다.
- 주석은 개혁주의·장로교 전통의 칼빈 주석, 매튜 헨리 주석 전집, JFB 주석, 제네바 성경(1560) 난외주입니다 (영어 원문).
- 배경 탭: 각 권 개관(저자·연대·배경·핵심 메시지)과 본문에 나오는 성경 지명 해설을 한글로 보여 줍니다.

- 원어 단어를 누르면 스트롱 번호, 사전 뜻과 함께 **품사, 성(남성/여성/중성), 수(단수/복수/쌍수), 격, 인칭, 시제, 어간(칼·피엘·히필…)** 등 문법을 한글로 보여줍니다.
- 역본: 개역한글, BSB(베리안 표준역, 현대 영어), KJV, ASV(1901, ESV와 다른 역본) 기본 탑재. 개역개정·새번역·NASB·ESV는 저작권 때문에 포함하지 않으며, 정식으로 갖고 있는 파일을 **설정 › 역본 가져오기**로 불러오거나 ESV 공식 API 키를 넣어 사용할 수 있습니다.
- 검색(단어 / `요 3:16` 같은 장절), 형광펜, 글자 크기, 원어 행간 표시.

## 실행

정적 파일이므로 아무 웹서버로 열면 됩니다.

```
python3 -m http.server 8000   # http://localhost:8000
```

## 데이터 다시 만들기

`tools/build_data.py`가 아래 공개 자료에서 `data/`를 생성합니다 (스크립트 상단 주석 참고). 데이터 파일은 `base64(gzip(JSON))` 문자열로 저장되고 앱이 풀어서 씁니다. `--skip=calvin,mhc`처럼 주석을 뺄 수 있습니다.

- `tools/extract_bsb.py` — BSB USX에서 본문·소제목·예수님 말씀 위치 추출
- `tools/extract_sword.py` — CrossWire SWORD 주석 모듈(칼빈·매튜 헨리·JFB)을 JSON으로 변환 (pysword 필요)
- `tools/ko_glosses.tsv` — 원어사전 뜻 한글 번역, `tools/ko_headings.tsv` — 소제목 한글 번역, `tools/ko_background.json` — 각 권 개관과 지명 해설

| 자료 | 출처 | 라이선스 |
|---|---|---|
| 개역한글, KJV, ASV | thiagobodruk/bible | 퍼블릭 도메인 (개역한글은 1961년판, 보호기간 만료) |
| 원어 본문·형태 분석 | STEPBible TAHOT / TAGNT | CC BY 4.0 (STEPBible.org, Tyndale House) |
| 원어사전 | STEPBible TBESH / TBESG | CC BY 4.0 |
| 관주 | OpenBible.info (scrollmapper/bible_databases) | CC BY |
| BSB 본문, 소제목, 예수님 말씀 | LetsChurch/bsb-enriched | 퍼블릭 도메인 |
| 주석 | 칼빈·매튜 헨리·JFB (CrossWire SWORD, SOTW-Historical-Commentaries 보관본) | 퍼블릭 도메인 |
| 제네바 성경 난외주 | Tyborgz/geneva-bible-1560-modern-spelling | CC0 |
| 원어 뜻·소제목 한글 번역, 각 권 개관, 지명 해설 | 이 저장소에서 작성 | — |
