# 세이프티툴즈 (SafetyTools)

산업안전보건 실무 담당자를 위한 무료 웹 도구 모음입니다.

- **재해율 계산기** — 도수율·강도율·종합재해지수(FSI)·연천인율·사망만인율
- **관리자 선임 진단** — 사업장 규모·업종별 안전보건관리자·보건관리자·안전보건관리담당자 선임 기준
- **특별안전교육 작업검색** — 산업안전보건법 시행규칙상 특별안전보건교육 대상 작업
- **과태료·법정기준** — 주요 산업안전보건법 위반 시 과태료·벌칙 기준

모든 계산은 브라우저 안에서만 처리되며 어떤 입력값도 서버로 전송되지 않습니다.

- 사이트: https://safetytools-kr.github.io/
- 개인정보처리방침: https://safetytools-kr.github.io/privacy.html
- 블로그: https://safety-rookie.tistory.com

## 구조

| 파일 | 설명 |
| --- | --- |
| `index.html` | 단일 페이지 앱 (계산기·진단·검색·기준표) |
| `privacy.html` | 개인정보처리방침 (AdSense 쿠키 고지 포함) |
| `robots.txt` | 검색 로봇 허용 + sitemap 안내 |
| `sitemap.xml` | 색인용 사이트맵 |

## 배포

GitHub Pages (`main` 브랜치 루트) 로 자동 배포됩니다. `index.html` 수정 후 `main` 에 푸시하면 1~2분 내 반영됩니다.
