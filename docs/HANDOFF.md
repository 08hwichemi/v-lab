# 이어서 작업하기 (2026-12-21 기준)

다음 세션이 바로 이어받을 수 있게 남긴 메모입니다. 규칙·전체 상태는 저장소 루트의 `CLAUDE.md`(자동으로 읽힘), 실험별 자세한 내역은 `docs/WORKLOG.md` 맨 위 항목에 있습니다. 이 파일은 **지금 걸려 있는 일**만 적습니다. 일이 끝나면 해당 줄을 지우거나 날짜를 고칩니다.

## 시작할 때

1. 저장소 `08hwichemi/v-lab`, 브랜치 `claude/awesome-johnson-vp7823`(배포 브랜치)로 세션을 연다.
2. 세션 브랜치가 따로 잡히면 커밋마다 세션 브랜치 + `git push origin HEAD:claude/awesome-johnson-vp7823` 둘 다 올린다.
3. 푸시 뒤 배포 확인: `gh api "repos/08hwichemi/v-lab/actions/runs?per_page=1" --jq '.workflow_runs[0] | "\(.head_sha[0:7]) \(.status) \(.conclusion)"'` — 새 커밋 해시로 `completed success` 가 나올 때까지(1~2분, 처음엔 앞 커밋이 보일 수 있음).
4. 로컬 확인: 저장소 루트에서 `python3 -m http.server 8765`.

## 지금 상태

- 하다 만 작업 없음. 마지막 커밋 `766a163` 까지 세션 브랜치·배포 브랜치 모두 올라갔고 배포 success.
- 실험 34개. 가장 최근은 휘쌤 **기체 실험실** `labs/chemistry/gas-lab.html` (12-28 등록). 그 앞은 송다혜 선생님 환경 게임:
  - **보이지 않는 길** `labs/environment/invisible-path.html` (12-08 등록)
  - **pH 5.6 · 비가 기억하는 도시** `labs/environment/rain-city.html` (12-21 등록)
  - **최후의 저장고** `labs/environment/last-vault.html` (12-11 등록)
- 두 게임 모두 원본 화풍 그대로(흰색 테마 안 입힘), 검토 결과만 반영. 저장 칸·난이도·버전 표시는 넣지 않았다(휘쌤이 "○○처럼"이라고 하지 않았음).

## 휘쌤 답이 오면 할 일 (먼저 묻지 말 것)

### 최후의 저장고

| 휘쌤이 말하면 | 할 일 | 볼 곳 |
|---|---|---|
| 스토리 5·6장이 너무 빨리 끝난다 / 7장에 재난이 몰린다 → 고쳐 줘 | `beginChapter` 첫머리에서 `S.evq=[]`(필요하면 `S.act` 정리). 봉인 목표를 "이번 장에 새로 N종"으로: `S.base` 에 장 시작 때 봉인 수를 넣고 `goalState` 의 backup 을 그 차이로 계산. 고친 뒤 `lv-play.js … story fast` 로 7장까지 완주 확인 | `grep -n "^function beginChapter\|^function goalState\|function backups" labs/environment/last-vault.html` |
| 작은 화면에서 저장고·시설이 안 눌린다 | 재난 칩(`#ev`)은 이미 터치 통과, 380px 이하는 칩 한 줄. 그래도 안 되면 할 일 칩(`#todo`)을 바깥 띠 아래로 내리거나 `drawOutside` 의 시설 위치를 내린다. 화면 폭(휴대폰 기종)을 먼저 묻는다 | CSS `#hud`·`.chip.todo`, `hud()` 안 `td`/`ev` |
| 명칭을 '국제종자저장고'로 | `국제씨앗저장고` 를 전부 치환(카드 `vault`, 스토리 1장 대사) | `grep -n "국제씨앗저장고"` |
| 이어하기 하면 장 시작 대화·선택이 건너뛰어진다 | `startRun` 에서 스토리이고 장 도입을 아직 안 봤으면(`META.seen` 키) `storyIntro` 를 다시 띄우게 | `playLines`, `storyIntro`, `beginChapter` |
| 난이도가 쉽다/어렵다 | `SCN[i].par`·`limit`, `STORY[i].limit`·`goal` 수치. 수업 흐름에 영향을 주니 값은 물어서 정한다 | `const SCN=`, `const STORY=` |

안 고치고 남긴 내용 문제(선생님 확인 필요): 해충 내성을 병 저항성 수치로 표시(`EVTR.pests:'dis'`), 테오신트를 식량용 씨앗으로 보내는 장면·원산지, 지열 발전은 게임 속 설정, 캔버스를 누른 뒤 0.5초 동안 버튼이 안 먹는 원작 장치, 캔버스의 작은 글자.

### 보이지 않는 길

| 휘쌤이 말하면 | 할 일 | 볼 곳 |
|---|---|---|
| 자리를 바꾸면 통로를 다시 짓는 게 싫다 | 지금은 연구소에서 후보지를 바꾸면 미션 3 설계를 비우고 미션 3을 다시 연다(`choose()` 의 `moved`). "지은 뒤에는 변경 불가"로 바꾸려면 `choose` 첫머리에서 `S.m[2].st===2` 이면 안내만 하고 return | `grep -n "function choose" labs/environment/invisible-path.html` |
| 통계 수치 확인 결과 | 카드 문구 고치기: 로드킬 6,078건·84 %(카드 `roadkill`), 생태통로 18곳·5년(카드 `monitor`) | `grep -n "6,078\|18곳"` |
| 수첩이 14/16장만 모인다 | 완공 때 육교·터널 카드를 함께 주거나 약속 시트에 "다시 설계하면 더 모을 수 있어요" 한 줄 | `unlockCard('overpass'`/`'tunnel'`, `showPromise` |
| 담비·가시박·후보 A 육교형·경로 비교 네 번째 경로 | `docs/WORKLOG.md` 맨 위 두 번째 항목의 '안 고친 것' 참고 | — |

### 그 밖에 기다리는 것

`CLAUDE.md` 의 '휘쌤 답을 기다리는 것' 1~8번(이미 사라진 세계·지구구조단 반응, 앱 설치, 단원 표기, 몰농도 용어, 학번 검증, 제작자 성함, 반응 속도 실험 3개).

## 새 실험 파일을 또 받으면 (이번 두 게임에서 쓴 순서)

1. `labs/<과목>/영문-이름.html` 로 복사 → `<title>` 을 `제목 · V-Lab`, `<body>` 바로 뒤에 임베드 표시 스크립트. 원본 머리가 깨져 있으면(`<body>` 안에 `<title>`·`<style>`) `<head>` 로 정리.
2. 화면 캡처 도구(`scripts/dev/*-tour.js`)와 무작위 조작 도구(`*-monkey.js`)를 그 게임용으로 만들어 pageerror 확인. 캡처는 `sheet.js` 로 모아 본다.
3. 검토 에이전트 1개(읽기 전용): (A) 코드·막힘 (B) 교과 내용 (C) 조작성 — 줄 번호와 치환할 원문 조각을 받는다.
4. `patchlib.py` 로 반영(바꿀 문자열이 정확히 N번일 때만 바뀜). 수치·난이도·교과 판단이 필요한 것은 고치지 않고 휘쌤 확인 목록으로.
5. 완주 에이전트 1개: 실제 조작 자동 플레이 스크립트(`*-play.js`)를 만들어 끝까지 가는지, 새로고침 재현 시험. HTML 은 못 고치게 한다.
6. 나온 문제 반영 → 작은 화면(360×640)으로 한 번 더 완주 → `data/labs.js` 항목·썸네일(`scripts/thumbs.js` 의 `PREP`)·뷰어 캡처.
7. `docs/WORKLOG.md` 맨 위, `docs/SITE-NOTES.md` 표, `CLAUDE.md` '지금 상태'·실험 수 갱신 → 두 브랜치 푸시 → 배포 success 확인 뒤 보고.

주의: 배포 브랜치에는 **완주 확인이 끝난 뒤** 올린다(그 전까지는 세션 브랜치에만 커밋). `python3` 은 `-B` 를 붙여 돌린다(`scripts/dev/__pycache__` 가 저장소에 들어 있어 안 붙이면 변경으로 잡힘).

## 도구 빠른 참고

```bash
# 보이지 않는 길
node scripts/dev/ip-tour.js <폴더>            # 장면 캡처
node scripts/dev/ip-monkey.js 15              # 무작위 조작(장면당 15초)
node scripts/dev/ip-play.js <폴더> 412 780 full   # 완주 약 4분 (repro: 새로고침 재현)

# 최후의 저장고
node scripts/dev/lv-tour.js <폴더>            # 화면 캡처 + 위쪽 막대 넘침
node scripts/dev/lv-monkey.js 12              # 무작위 조작(모드당 12초)
node scripts/dev/lv-play.js <폴더> 360 640 tut fast     # 튜토리얼 5단계(시간만 앞당김)
node scripts/dev/lv-play.js <폴더> 360 640 story fast   # 스토리 7장(앞의 tut 이 남긴 state-tut.json 필요)
node scripts/dev/lv-play.js <폴더> 412 780 repro        # 재현 시험 (가)(나)(다)

node scripts/dev/sheet.js <폴더> <결과.png> 6 300   # 캡처 모아 보기
node scripts/thumbs.js environment/last-vault       # 썸네일 다시 찍기
```

긴 실행(2분 이상)은 백그라운드로 돌린다.
