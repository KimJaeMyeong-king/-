# 말씀 성경

개역한글(여호와·세례 표기) 본문을 기본으로, 절마다 **관주 · 원어(히브리어/헬라어) · 원어사전 · 주석 · 역본 대조**를 무료로 볼 수 있는 웹 성경 앱입니다.

- 원어 단어를 누르면 스트롱 번호, 사전 뜻과 함께 **품사, 성(남성/여성/중성), 수(단수/복수/쌍수), 격, 인칭, 시제, 어간(칼·피엘·히필…)** 등 문법을 한글로 보여줍니다.
- 역본: 개역한글, KJV, ASV(1901) 기본 탑재. 개역개정·새번역·NASB·ESV는 저작권 때문에 포함하지 않으며, 정식으로 갖고 있는 파일을 **설정 › 역본 가져오기**로 불러오거나 ESV 공식 API 키를 넣어 사용할 수 있습니다.
- 검색(단어 / `요 3:16` 같은 장절), 형광펜, 글자 크기, 원어 행간 표시.

## 실행

정적 파일이므로 아무 웹서버로 열면 됩니다.

```
python3 -m http.server 8000   # http://localhost:8000
```

## 데이터 다시 만들기

`tools/build_data.py`가 아래 공개 자료에서 `data/`를 생성합니다 (스크립트 상단 주석 참고). `--skip=calvin`을 주면 칼빈 주석을 빼고 만듭니다.

| 자료 | 출처 | 라이선스 |
|---|---|---|
| 개역한글, KJV, ASV | thiagobodruk/bible | 퍼블릭 도메인 (개역한글은 1961년판, 보호기간 만료) |
| 원어 본문·형태 분석 | STEPBible TAHOT / TAGNT | CC BY 4.0 (STEPBible.org, Tyndale House) |
| 원어사전 | STEPBible TBESH / TBESG | CC BY 4.0 |
| 관주 | OpenBible.info (scrollmapper/bible_databases) | CC BY |
| 주석 | 스코필드(1917)·개블라인·F.B. 마이어·칼빈 (pillar-commentary-data) | 퍼블릭 도메인 |
