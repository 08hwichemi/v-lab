# V-Lab · 가상 실험실

물리·화학·생명과학·지구과학 가상 실험(HTML 시뮬레이션)을 한곳에 모아 브라우저에서 바로 실행하는 정적 사이트입니다.
빌드 도구나 서버 없이 HTML·CSS·JS 파일만으로 동작하며 GitHub Pages에 그대로 올립니다.

- 사이트: `https://08hwichemi.github.io/v-lab/`
- 운영: 휘쌤

## 폴더 구조

```
V-Lab/
├─ index.html              홈 · 과목별 목록 · 검색 (해시 라우팅: #/ , #/s/chemistry , #/recent)
├─ lab.html                실험 뷰어 (lab.html?id=실험ID&exp=번호)
├─ data/labs.js            ★ 실험 등록부 — 실험을 추가할 때 고치는 유일한 파일
├─ data/reference/         부록 자료 (chemistry.js · physics.js · biology.js · earth.js)
├─ labs/
│   ├─ physics/            과목별 실험 HTML
│   ├─ chemistry/chem-smart-lab.html
│   ├─ biology/
│   └─ earth/
├─ assets/
│   ├─ css/site.css        사이트 스타일
│   ├─ css/lab-theme.css   ★ 실험 HTML 공용 테마 (글꼴·색·버튼·패널)
│   ├─ js/site.js          공통 스크립트 (등록부 읽기·아이콘·테마·최근 본 실험)
│   ├─ js/tools.js         계산기와 부록 패널 (계산기·단위 환산·부록)
│   ├─ img/thumbs/         실험 썸네일
│   └─ vendor/             외부 라이브러리 (openchemlib: 분자 편집기·화학 엔진)
├─ templates/lab-template.html   새 실험을 만들 때 복사해서 쓰는 뼈대
├─ scripts/thumbs.js       썸네일 자동 캡처 (Playwright)
├─ docs/DESIGN.md          디자인 가이드
└─ CLAUDE.md               작업 인수인계 메모 (현재 상태 · 외부 실험 올리는 절차)
```

## 실험 추가하기 (3단계)

1. **파일 넣기** — 받은 HTML을 `labs/<과목>/` 에 넣습니다. 파일명은 영문 소문자와 하이픈만 씁니다. (예: `labs/physics/pendulum.html`)
2. **등록부에 추가** — `data/labs.js` 의 `labs: [ ... ]` 배열 안에 아래 예시 같은 항목을 하나 추가합니다.
3. **커밋·푸시** — GitHub에 올리면 1~2분 뒤 사이트에 반영됩니다.

등록 항목 예시:

```js
{
  id: "phys-pendulum",                 // 주소에 쓰이는 고유 ID
  subject: "physics",                  // physics | chemistry | biology | earth
  title: "단진자와 역학적 에너지",
  summary: "진자의 길이와 각도를 바꾸며 주기와 에너지 전환을 관찰합니다.",
  file: "labs/physics/pendulum.html",
  author: "김물리",                                 // 제작하신 선생님 성함 (뷰어 정보·탭 설명에 표시)
  grade: ["고1"],
  unit: "통합과학 · 역학적 에너지",
  tags: ["단진자", "에너지 보존"],
  thumbnail: "assets/img/thumbs/phys-pendulum.png",   // 선택
  added: "2026-11-01"
},
```

한 파일에 실험이 여러 개면 `experiments` 배열을 추가합니다. 각 실험이 카드 하나로 표시되고, 뷰어에서 탭으로 전환됩니다.
파일 쪽에서는 주소 해시(`#exp=2`)를 읽어 해당 실험을 열어 주면 됩니다. (`templates/lab-template.html` 의 ⑧ 참고)

```js
experiments: [
  { title: "증기압력 내림", hash: "exp=1", thumb: "assets/img/thumbs/chem-smart-lab/1.png" },
  ...
]
```

## 실험 HTML 작성 규칙

- **한 파일로** 완결되게 만듭니다. 외부 라이브러리는 CDN 링크로 불러와도 됩니다.
- `<head>` 에 공용 테마를 넣으면 사이트와 디자인이 통일됩니다.
  `<link rel="stylesheet" href="../../assets/css/lab-theme.css">`
- 새로 만들 때는 `templates/lab-template.html` 을 복사해서 시작하세요. 헤더·탭·상태줄·캔버스·조작부·V-Lab 연동 코드가 들어 있습니다.
- V-Lab 뷰어 안에서 열리면 주소 해시에 `embed` 가 붙습니다. 이때 자체 헤더를 숨기려면 `body.vlab-embed` 클래스를 쓰면 됩니다. (테마 CSS가 `.lab-header` 는 자동으로 숨깁니다.)
- **다른 선생님이 자체 디자인으로 만든 파일**은 `lab-theme.css` 를 통째로 링크하지 않습니다. 공용 클래스(`.note` `.seg` `.btn` `.panel` `.row`)가 파일 안의 클래스와 겹쳐 레이아웃이 깨질 수 있기 때문입니다. 대신 글꼴·색 토큰 블록만 `<head>` 에 넣고, 파일 끝의 `</style>` 앞에 V-Lab 색·모서리에 맞춘 덮어쓰기 CSS를 붙입니다. 예: `labs/earth/constellation.html`, `labs/chemistry/chemical-cell.html`. 자세한 절차는 `CLAUDE.md` 에 있습니다.
- 애니메이션 루프는 하나만 돌리고 `requestAnimationFrame` 을 이벤트 핸들러 안에서 호출하지 않습니다. (루프가 늘어나 점점 빨라지는 문제가 생깁니다.)
- `alert()` 대신 화면 안의 `.note` 요소에 메시지를 씁니다.
- 마우스 전용 이벤트(`mousedown`)보다 `pointerdown` 을 쓰면 태블릿에서도 동작합니다.

## 썸네일

카드에 실제 실험 화면을 보여주는 것이 가장 알아보기 쉽습니다. 실험 화면을 캡처해 `assets/img/thumbs/<실험ID>/0.png` 에 넣고 등록부의 `thumbnail`(또는 `experiments[].thumb`) 에 경로를 적습니다. 권장 비율 16:10, 폭 800px 내외. 없으면 회색 자리표시가 나옵니다.
Playwright가 있으면 `node scripts/thumbs.js earth/elnino` 처럼 자동으로 캡처할 수 있습니다 (먼저 `python3 -m http.server 8765` 실행).

## 배포 (GitHub Pages)

1. GitHub 저장소 → **Settings → Pages**
2. **Source: Deploy from a branch**, Branch: `main` (또는 사용하는 브랜치), 폴더 `/ (root)` → Save
3. 1~2분 뒤 `https://08hwichemi.github.io/v-lab/` 에서 확인

`.nojekyll` 파일이 있어 Jekyll 처리 없이 그대로 서비스됩니다.

## 로컬에서 확인

파일을 더블클릭해 `index.html` 을 열어도 동작합니다. (등록부를 `<script>` 로 읽기 때문)
간단한 서버로 보려면 `python3 -m http.server 8000` 후 `http://localhost:8000/` 을 엽니다.

## 계산기와 부록

**계산기와 부록** 버튼을 누르면 패널이 열립니다. 실험 화면(컴퓨터)에서는 실험 위에 떠 있는 창으로 열리고(위쪽을 잡고 끌어 옮길 수 있음), 휴대폰에서는 아래에서 올라옵니다.

- **계산기** — 공학용 계산기(log, ln, 지수, 삼각함수, 상수 버튼).
- **단위 환산** — 압력·온도·에너지·부피·질량·길이·시간·속력·힘·농도·진동수/파장. 값과 단위를 고르면 바뀐 값과 다른 단위 값이 함께 나옵니다.
- **부록** — 과목 칩으로 고르는 과목별 자료. 주기율표(원소를 누르면 상세), Ka/Kb/Ksp, 표준 환원 전위, 물 증기압, 지시약, 물리 상수, 유전 암호표, 아미노산, 지질 시대, 행성 자료 등. 화학에는 화학 계산기(몰질량, pH ↔ [H⁺], 몰 수, PV = nRT, 희석, 농도 환산)가 있고, 검색창으로 표 안을 찾을 수 있습니다.

자료는 `data/reference/<과목>.js` 에 있습니다. 표를 추가하려면 해당 파일의 `sections` 배열에 `{ id, title, type: "table", cols: [...], rows: [[...], ...] }` 항목을 넣으면 됩니다. `type: "list"` 는 글머리 목록입니다.

## 외부 라이브러리

- **OpenChemLib JS** (`assets/vendor/openchemlib/`, BSD-3-Clause, https://github.com/cheminfo/openchemlib-js)
  탄소 화합물 구조 실험실의 분자 편집기와 분자식·이성질체 판정·작용기 검출에 씁니다. `openchemlib.js`(엔진+편집기)와 `resources.json`(편집기 아이콘)을 저장소에 직접 넣어 두어 CDN 없이 동작합니다.
  실험 HTML 에서는 `<script type="module">` 안에서 `import OCL from '../../assets/vendor/openchemlib/openchemlib.js'` 로 불러오고, 편집기를 만들기 전에 `await OCL.Resources.registerFromUrl('../../assets/vendor/openchemlib/resources.json')` 을 한 번 호출합니다.

## 화면 구성

- **홈 / 과목** — 상단 바에서 전체·물리학·화학·생명과학·지구과학 전환. 홈은 과목별 묶음, 과목 페이지는 학년·단원·정렬 필터, 검색(⌘K / Ctrl+K).
- 사이트에는 등록·관리 화면이 없습니다. 실험 추가와 수정은 저장소(파일과 `data/labs.js`)에서만 합니다.
- **뷰어** — 상단 바 아래 보조 바: 과목 / 실험 이름, 개별 실험 탭, 정보(ⓘ)·전체화면·새 창. 전체화면은 상단 바를 숨깁니다(Esc 로 복귀).
- **최근 본 실험** — `index.html#/recent`. 학생 브라우저에만 저장됩니다.
- **다크 모드** — 상단 바의 달/해 아이콘. 기본은 화이트.
