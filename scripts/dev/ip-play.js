// 보이지 않는 길(labs/environment/invisible-path.html) 자동 완주 — 처음부터 엔딩까지 실제 조작으로 플레이
//
// 쓰는 법: node scripts/dev/ip-play.js <결과 폴더> [너비=412] [높이=780] [방식=full] [포트=8765]
//   방식  full   깨끗한 저장 상태에서 제목 → 프롤로그 → 미션 1~5 → 엔딩 → 약속 시트 → 지도 (3~4분)
//         ga     재현 시험 (가): 열화상 다섯 마리째 직후(마무리 대화 도중) 새로고침 → '이어하기' → 열화상이 완료로 남는지
//         na     재현 시험 (나): 깃발 세 개째 직후 새로고침 → 미션 2가 열려 있는지
//         repro  (가)(나) 둘 다
//         m3     <결과 폴더>/state-m2.json(앞선 실행이 남긴 저장 상태)을 불러 미션 3만 플레이 (m2~m5, end)
//         m3+    미션 3부터 끝까지
//   예) node scripts/dev/ip-play.js /tmp/ip          # 완주
//       node scripts/dev/ip-play.js /tmp/ip 412 780 repro
//       node scripts/dev/ip-play.js /tmp/ip 360 640 m4   # 작은 화면에서 미션 4만(먼저 full/m3 로 state-m3.json 을 만들어 둘 것)
// 서버: 저장소 루트에서 python3 -m http.server 8765
//
// 하는 일
// - 조작은 모두 실제 입력이다: 캔버스는 page.mouse 의 move/down/up(→ pointer 이벤트), DOM 버튼·대화 카드는 click.
//   상태(S)를 써넣어 건너뛰지 않는다. 좌표·정답만 window._dbg(S, scene()._st() 등)와 전역 상수(W, H, ROUTES, HOT …)에서 읽는다.
//   함수 안에 갇힌 값(열화상 표적, 미션 5 사진 정답 등)은 HTML 에서 옮겨 적었다 → 게임 수치를 바꾸면 아래 TG·M5_FIX 도 고친다.
// - 미션이 끝날 때마다(완료 카드가 떴을 때) S.m 의 상태·별과 걸린 시간을 출력하고 <결과 폴더>/ip-m1.png … 를 찍는다(배율 1).
//   미션을 마친 뒤의 저장 상태는 state-m1.json … 으로 남긴다(m3 같은 부분 실행용).
// - 캔버스를 누르려는 자리를 다른 요소가 덮고 있으면 '덮임' 경고를, 정해진 시간 안에 진행이 안 되면 '막힘'을 출력하고 ip-fail.png 를 찍는다.
// - pageerror·console.error 를 모아 마지막에 출력한다. 끝까지 가면 종료 코드 0, 막히면 1.
const { chromium } = require('playwright');
const fs = require('fs');
const out = process.argv[2];
if (!out) { console.log('쓰는 법: node scripts/dev/ip-play.js <결과 폴더> [너비=412] [높이=780] [full|ga|na|repro|mN|mN+] [포트=8765]'); process.exit(2); }
const VW = +process.argv[3] || 412, VH = +process.argv[4] || 780, MODE = process.argv[5] || 'full', PORT = process.argv[6] || 8765;
const URL = `http://localhost:${PORT}/labs/environment/invisible-path.html#embed`;
fs.mkdirSync(out, { recursive: true });

/* HTML 에서 옮겨 적은 값 */
const TG = [ // Thermal() 의 표적 중 꼭 찾아야 하는 다섯 마리
  { id: 'g1', x: .30, y: .60, s: .17 }, { id: 'g2', x: .72, y: .52, s: .14 }, { id: 'r1', x: .2, y: .86, s: .12 },
  { id: 'l1', x: .58, y: .28, s: .07 }, { id: 'm1', x: .84, y: .82, s: .12 }];
const M5_FIX = [[2, '고양이'], [1, '다람쥐'], [1, '빈 사진'], [2, '너구리'], [2, '담비']]; // M5Center PHOTOS: 계절별 AI 가 틀린 사진 [번호, 정답]

let p, errs = [], warns = [], T0 = Date.now(), stage = '시작';
const sleep = ms => p.waitForTimeout(ms);
const ev = (f, a) => p.evaluate(f, a);
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1).padStart(5)}s]`, ...a);
const warn = s => { warns.push(`${stage}: ${s}`); log('⚠', s); };
const st = () => ev(() => window._dbg.scene()._st());
const dims = () => ev(() => ({ W, H }));
const title = () => ev(() => { const e = document.querySelector('#bar .ttl'); return e && !document.querySelector('#bar').hidden ? e.textContent : ''; });
const mstr = () => ev(() => window._dbg.S.m.map((m, i) => `M${i + 1}:${['잠김', '열림', '완료'][m.st]}★${m.stars}`).join(' '));

async function org() { return ev(() => { const r = document.querySelector('#cv').getBoundingClientRect(); return { x: r.left, y: r.top }; }); }
async function covered(X, Y) { return ev(([X, Y]) => { const e = document.elementFromPoint(X, Y); return e && e.id === 'cv' ? '' : (e ? '#' + (e.id || e.className || e.tagName) : '화면 밖'); }, [X, Y]); }
/* 캔버스 좌표 (x,y) 를 한 번 누른다 */
async function tap(x, y, what = '') {
  const o = await org(), X = o.x + x, Y = o.y + y, c = await covered(X, Y);
  if (c) warn(`덮임: ${what || '캔버스'} (${x | 0},${y | 0}) 자리를 ${c} 가 덮고 있음`);
  await p.mouse.move(X, Y); await p.mouse.down(); await sleep(40); await p.mouse.up(); await sleep(70);
}
/* 캔버스 좌표 점들을 따라 끈다. hold = 처음 누른 채 기다릴 시간, step = 한 번에 움직일 픽셀 */
async function drag(pts, { step = 8, hold = 0, what = '' } = {}) {
  const o = await org(); const c = await covered(o.x + pts[0][0], o.y + pts[0][1]);
  if (c) warn(`덮임: ${what || '끌기 시작점'} (${pts[0][0] | 0},${pts[0][1] | 0}) 자리를 ${c} 가 덮고 있음`);
  await p.mouse.move(o.x + pts[0][0], o.y + pts[0][1]); await p.mouse.down(); if (hold) await sleep(hold);
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) { await p.mouse.move(o.x + ax + (bx - ax) * k / n, o.y + ay + (by - ay) * k / n); await sleep(12); } }
  await sleep(40); await p.mouse.up(); await sleep(70);
}
/* 조건이 참이 될 때까지 기다린다. 안 되면 '막힘' 으로 던진다 */
async function until(f, ms, what, arg) { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(f, arg)) return true; await sleep(80); } throw new Error(`막힘: ${what} (${ms}ms 안에 진행되지 않음)`); }
/* 대화 카드: waitMs 안에 뜨면 #talk 을 눌러 끝까지 넘기고 350ms 넘게 기다린다. 넘긴 줄 수를 돌려준다 */
async function talks(waitMs = 1500) {
  const t = Date.now(); let n = 0;
  while (Date.now() - t < waitMs && !(await ev(() => !!TALK))) await sleep(60);
  while (await ev(() => !!TALK)) { await p.click('#ttext', { timeout: 5000 }); n++; await sleep(90); if (n > 80) throw new Error('막힘: 대화가 끝나지 않음'); }
  if (n) await sleep(420); return n;
}
async function shot(name) { await p.screenshot({ path: `${out}/${name}.png` }); }
/* 완료 카드: 뜨면 찍고, 상태를 출력하고, 450ms 넘게 기다렸다가 '지도로 가기' */
async function doneCard(i, t0) {
  await until(() => !document.querySelector('#done').hidden, 6000, `미션 ${i} 완료 카드`);
  await sleep(600); await shot(`ip-m${i}`);
  log(`■ 미션 ${i} 끝 (${((Date.now() - t0) / 1000).toFixed(0)}초) — ${await mstr()} · 카드: ${await ev(() => document.querySelector('#dT').textContent + ' ' + document.querySelector('#dS').textContent)}`);
  await p.click('#dB'); await sleep(500);
  if (await ev(() => !document.querySelector('#done').hidden)) throw new Error(`막힘: 미션 ${i} 완료 카드가 닫히지 않음`);
  fs.writeFileSync(`${out}/state-m${i}.json`, await ev(() => localStorage.getItem('solbaram.v1')));
}
async function closeSheet() { if (await ev(() => !document.querySelector('#sheet').hidden)) { await p.click('#shX'); await sleep(200); } }
/* 지도에서 미션 i(0..4) 건물을 누른다 */
async function enterFromMap(i, want) {
  stage = `지도→미션 ${i + 1}`;
  await until(() => window._dbg.S.at === 'map' && /솔바람섬/.test(document.querySelector('#bar').textContent), 4000, '지도 화면');
  await sleep(450);
  const b = await ev(i => { const b = MAPB[i], s = Math.min(W, H) * .13; return { x: bx(b) * W, y: b.y * H - s * .3 }; }, i);
  await tap(b.x, b.y, `지도의 미션 ${i + 1} 건물`); await sleep(300);
  const t = await title(); if (!t.includes(want)) throw new Error(`막힘: 지도에서 미션 ${i + 1} 건물을 눌렀는데 '${t}' 화면 (기대: ${want}) · 토스트: ${await ev(() => document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent)}`);
}

/* ---------------- 제목 · 프롤로그 ---------------- */
async function boot(state) {
  await p.goto(URL); await sleep(600);
  await ev(s => { localStorage.clear(); if (s) localStorage.setItem('solbaram.v1', s); }, state || null);
  await p.reload(); await sleep(1000);
}
async function titleGo(want) { const t = await ev(() => document.querySelector('#tGo').textContent); if (want && t !== want) warn(`제목 단추가 '${t}' (기대: ${want})`); await p.click('#tGo'); await sleep(300); return t; }
async function prologue() {
  stage = '프롤로그'; await titleGo('시작하기');
  const a = await talks(2000), b = await talks(3500); log(`프롤로그 대화 ${a}+${b}줄`);
  await until(() => window._dbg.S.seen.prologue && window._dbg.S.at === 'map', 3000, '프롤로그 뒤 지도');
}

/* ---------------- 미션 1 ---------------- */
async function hubTap(i, want) {
  const { W, H } = await dims(), ty = H * .7, sw = (W - 24) / 4;
  await tap(12 + sw * i + sw / 2, ty + (H - ty) * .4, `탁자 장비 ${i + 1}`); await sleep(250);
  const t = await title(); if (!t.includes(want)) throw new Error(`막힘: 장비 ${i + 1} 을 눌렀는데 '${t}' 화면 (기대: ${want})`);
  await talks(1200);
}
/* 열화상: n 마리까지 찾는다(렌즈 끌기와 '바깥을 눌러 렌즈 옮기기'를 번갈아 씀) */
async function thermal(n = 5) {
  stage = '미션 1 열화상'; const { W, H } = await dims(); let L = [W * .5, H * .5];
  for (let i = 0; i < n; i++) { const t = TG[i], s = Math.min(W, H) * t.s, x = t.x * W, y = t.y * H - s * .4;
    if (i % 2 === 0) await drag([L, [x, y]], { what: '열화상 렌즈' }); else await tap(x, y, '열화상 표적(렌즈 옮기기)');
    L = [x, y]; await sleep(150);
    await tap(x, y, `열화상 표적 ${t.id}`);
    await until(id => window._dbg.S.m1.found.includes(id), 1500, `열화상 표적 ${t.id} 기록`, t.id); }
}
async function aicam() {
  stage = '미션 1 AI 카메라'; const { W, H } = await dims();
  const fw = Math.min(W - 32, H * .52), F = { w: fw, h: fw * .66, x: (W - fw) / 2, y: H * .1 }, bh = Math.min(H * .22, 170), by = Math.min(H - bh / 2 - 14, F.y + F.h + 70 + bh / 2), bw = (W - 20) / 4;
  const ans = await ev(() => PHOTOS.map(ph => BASK.findIndex(b => b.a === ph.a)));
  for (let i = await ev(() => window._dbg.S.m1.photos.length); i < 8; i++) {
    await drag([[F.x + F.w / 2, F.y + F.h / 2], [10 + bw * ans[i] + bw / 2, by]], { step: 14, what: 'AI 카메라 사진' });
    await until(n => window._dbg.S.m1.photos.length >= n, 1500, `사진 ${i + 1} 분류`, i + 1); await sleep(120); }
  await talks(2000);
}
async function gps() {
  stage = '미션 1 GPS'; const { W, H } = await dims(), R = { x: 8, y: 44, w: W - 16, h: H * .79 - 44 }, tr = { x1: 40, x2: W - 40, y: H * .875 };
  const routes = await ev(() => ROUTES.map(r => r.pts));
  for (let k = await ev(() => window._dbg.S.m1.routes); k < 3; k++) {
    await drag([[tr.x1, tr.y], [tr.x2 + 6, tr.y]], { step: 16, what: 'GPS 시간 막대' });
    await drag(routes[k].map(([nx, ny]) => [R.x + nx * R.w, R.y + ny * R.h]), { step: 9, what: 'GPS 1번 점' });
    await until(n => window._dbg.S.m1.routes >= n, 4000, `GPS 경로 ${k + 1} 완성`, k + 1); await sleep(250); }
  await talks(1500);
}
/* 깃발: n 개까지 꽂는다 */
async function flags(n = 3) {
  stage = '미션 1 깃발'; const { W, H } = await dims(), R = { x: 8, y: 46, w: W - 16, h: H - 54 };
  const pts = await ev(() => HOT.map(s => [(s + .5) / 8, roadN((s + .5) / 8)]));
  for (let i = await ev(() => window._dbg.S.m1.flags.length); i < n; i++) {
    await tap(R.x + pts[i][0] * R.w, R.y + pts[i][1] * R.h, `도로 구간 ${i + 1}`);
    await until(k => window._dbg.S.m1.flags.length >= k, 1500, `깃발 ${i + 1}`, i + 1); await sleep(120); }
}
async function hubBack(k) { await until(k => /미션 1/.test(document.querySelector('#bar .ttl').textContent) && window._dbg.S.m1.done[k], 3000, `조사 텐트로 돌아오기(${k})`, k); await sleep(450); }
async function mission1() {
  const t0 = Date.now(); await enterFromMap(0, '미션 1'); await talks(1200);
  await hubTap(0, '열화상'); await thermal(); await talks(2500); await hubBack('thermal');
  await hubTap(1, 'AI'); await aicam(); await hubBack('ai');
  await hubTap(2, 'GPS'); await gps(); await hubBack('gps');
  await hubTap(3, '위험'); await flags(); await talks(2500);
  await doneCard(1, t0);
}

/* ---------------- 미션 2 ---------------- */
async function mission2() {
  const t0 = Date.now(); await enterFromMap(1, '미션 2'); stage = '미션 2'; await talks(1200);
  const { W, H } = await dims();
  const g = await ev(() => { const s = window._dbg.scene(); return { orb: s._orb(), mid: s._pt(.5, .5), sites: Object.fromEntries(Object.keys(SITES).map(id => [id, s._pt(SITES[id].nx, roadN(SITES[id].nx))])) }; });
  const ch = Math.min(H * .2, 120), cy = Math.min(H - ch / 2 - 12, (g.orb.y + g.orb.r * 2 + H) / 2), cw = (W - 20) / 4;
  for (let i = 0; i < 4; i++) { await drag([[10 + cw * i + cw / 2, cy], g.mid], { step: 14, what: `자료 카드 ${i + 1}` });
    await until(n => window._dbg.S.m2.layers.length >= n, 1500, `자료 카드 ${i + 1} 겹치기`, i + 1); await sleep(150); }
  await talks(2500);
  await tap(g.orb.x, g.orb.y, 'AI 분석기'); await until(() => window._dbg.S.m2.analyzed, 5000, 'AI 분석'); await talks(1500);
  for (const id of ['B', 'C', 'A']) { await tap(g.sites[id][0], g.sites[id][1] - 38, `후보 ${id}`);
    await until(id => !document.querySelector('#sheet').hidden && document.querySelector('#shT').textContent.includes('후보 ' + id), 1500, `후보 ${id} 비교 시트`, id);
    await sleep(500); if (id !== 'A') await closeSheet(); }
  await p.click('#pick'); await talks(1500);
  await doneCard(2, t0);
}

/* ---------------- 미션 3 ---------------- */
async function mission3() {
  const t0 = Date.now(); await enterFromMap(2, '미션 3'); stage = '미션 3 설계'; await talks(1200);
  let s = await st(); const cx = c => s.G.x + s.G.cw * (c + .5), cy = r => s.G.y + s.G.ch * (r + .5);
  const tool = async k => { s = await st(); const t = s.tools.find(t => t.k === k); await tap(t.x, t.y, `도구 ${k}`); await sleep(80); };
  const site = await ev(() => window._dbg.S.m2.site), plan = await ev(() => { const st = SITE3[window._dbg.S.m2.site || 'A']; return { type: st.ov ? 'ov' : 'tu', slot: st.best }; });
  const pc = plan.slot;
  if (await ev(() => window._dbg.S.m3.phase) === 'plan') {
    await tool(plan.type); await tap(cx(pc), cy(3), '통로 자리'); await until(() => window._dbg.S.m3.type != null, 1500, '통로 놓기'); s = await st();
    await tool('fence');
    for (const r of [3, 4]) { const y = s.G.y + s.G.ch * r; await drag([[cx(pc - 3), y], [cx(pc + 3), y]], { step: 7, what: '울타리' }); }
    const put = async (k, cells) => { await tool(k); for (const [c, r] of cells) await tap(cx(c), cy(r), `${k} 칸 ${c},${r}`); };
    await put('tree', [[pc - 1, 1], [pc - 1, 2], [pc + 1, 1], [pc + 1, 2], [pc, 1]]);
    await put('cover', [[pc - 1, 5], [pc + 1, 5]]); await put('pond', [[pc, 5]]); await put('sign', [[pc, 6]]);
    if (plan.type === 'ov') await tool('screen'); else await tool('soil');
    const d = await ev(() => ({ fn: window._dbg.S.m3.fn.join(''), fs: window._dbg.S.m3.fs.join(''), items: Object.keys(window._dbg.S.m3.items).length, addon: window._dbg.S.m3.addon, score: window._dbg.m3Model().score, budget: 100 - spent() }));
    log(`설계: 후보 ${site} ${plan.type} 칸 ${pc} · 울타리 북 ${d.fn} 남 ${d.fs} · 시설 ${d.items}개 · 예상 연결 ${d.score} · 남은 예산 ${d.budget}`);
    if (d.items !== 9 || d.fn.split('1').length - 1 !== 6 || d.fs.split('1').length - 1 !== 6) warn(`설계 입력이 일부 먹지 않음: ${JSON.stringify(d)}`);
    await tap(s.eq.x, s.eq.y, '굴착기'); await talks(1200);
    await until(() => window._dbg.S.m3.phase === 'build', 1500, '공사 시작');
  }
  stage = '미션 3 공사'; await sleep(200);
  for (let guard = 0; guard < 12 && await ev(() => window._dbg.S.m3.phase === 'build'); guard++) {
    s = await st(); const b = await ev(() => window._dbg.S.m3.bstep);
    if (b === 0) { for (let i = 0; i < 12; i++) { s = await st(); const q = (s.bst.deb || []).find(q => !q.gone); if (!q) break; await tap(q.x, q.y, '돌·그루터기'); } }
    if (b === 1) { const o = await org(); await p.mouse.move(o.x + cx(pc), o.y + cy(3)); await p.mouse.down(); await until(() => window._dbg.S.m3.bstep >= 2, 5000, '콘크리트 붓기(꾹 누르기)'); await p.mouse.up(); }
    if (b === 2) { for (let i = 0; i < 3; i++) await drag([[s.tray[i].x, s.tray[i].y], [s.bst.tg[i].x, s.bst.tg[i].y]], { step: 12, what: `구조물 조각 ${i + 1}` }); }
    if (b === 3) { await drag(s.bst.cov.map(q => [q.x, q.y]), { step: 7, what: '흙·식생 문지르기' }); }
    if (b === 4) { await tap(cx(pc), cy(3), '리본'); }
    await until(b => window._dbg.S.m3.bstep > b || window._dbg.S.m3.phase !== 'build', 3000, `공사 ${b + 1}단계`, b); await sleep(250);
  }
  stage = '미션 3 운영'; await talks(1500);
  await until(() => window._dbg.S.m3.phase === 'result' && !!document.querySelector('#rDone'), 70000, '사흘 밤 운영');
  log(`운영 결과: ${await ev(() => document.querySelector('#shB .box').textContent.replace(/\s+/g, ' '))}`);
  await sleep(400); await p.click('#rDone'); await talks(1500);
  await doneCard(3, t0);
}

/* ---------------- 미션 4 ---------------- */
async function mission4() {
  const t0 = Date.now(); await enterFromMap(3, '미션 4'); stage = '미션 4 설치'; await talks(1200);
  const { W, H } = await dims(); const K = await ev(() => ({ CAMX, SIGNX }));
  await closeSheet();
  if (await ev(() => window._dbg.S.m4.phase) === 'setup') {
    for (const ci of [1, 4, 0]) { const s = await st(), t = s.tray.find(t => t.k === 'cam' && !t.used); if (!t) break; await drag([[t.x, t.y], [K.CAMX[ci] * W, H * .6 - H * .08]], { step: 14, what: '카메라' }); await sleep(120); }
    for (const si of [1, 3]) { const s = await st(), t = s.tray.find(t => t.k === 'sign' && !t.used); if (!t) break; await drag([[t.x, t.y], [K.SIGNX[si] * W, H * .79 - 30]], { step: 14, what: '전광판' }); await sleep(120); }
    const d = await ev(() => ({ cams: window._dbg.S.m4.cams, signs: window._dbg.S.m4.signs })); log(`설치: 카메라 ${d.cams} · 전광판 ${d.signs}`);
    const s = await st(); await tap(s.btn.x, s.btn.y, '설치 끝'); await until(() => window._dbg.S.m4.phase === 'dial', 1500, '설치 끝 → 기준'); await talks(1200);
  }
  stage = '미션 4 기준';
  const R = Math.min(W * .26, H * .13); await tap(W * .5, H * .97 - R * .6, "다이얼 '보통'"); await until(() => window._dbg.S.m4.sens === 1, 1500, '경고 기준 고르기');
  await tap(W * .82, H * .86, '근무 시작'); await talks(1200);
  await until(() => window._dbg.S.m4.phase === 'shift', 2000, '근무 시작');
  stage = '미션 4 근무'; let answered = 0; const ts = Date.now();
  while (await ev(() => window._dbg.S.m4.phase === 'shift')) {
    if (Date.now() - ts > 90000) throw new Error('막힘: 근무 60초가 끝나지 않음');
    const a = await ev(() => { const sim = window._dbg.scene()._sim(); const a = sim && sim.ents.find(a => a.ask && a.seen && !a.dism && a.bx != null); return a ? { kind: a.kind, bx: a.bx, by: a.by } : null; });
    if (a) { await tap(a.kind === 'bag' ? a.bx + 26 : a.bx - 26, a.by, a.kind === 'bag' ? '❌' : '✅'); answered++; } else await sleep(120);
  }
  const r = await ev(() => window._dbg.S.m4.res);
  log(`근무 결과: 안전 비율 ${r.rate}% ★${r.stars} · 통로 ${r.used} 안전 ${r.safe} 아찔 ${r.danger} · 경고 ${r.alerts} · 내 판단 맞음 ${r.opGood} 틀림 ${r.opBad} (누른 횟수 ${answered})`);
  stage = '미션 4 위험 예측'; await sleep(400);
  if (await ev(() => !window._dbg.S.m4.riskOk)) {
    await p.click('#r4Risk'); await talks(1200);
    const L = { sx0: W * .1, sx1: W * .9, sy: H * .56, my: H * .66, by: H * .86 }, hx = h => L.sx0 + (L.sx1 - L.sx0) * h / 23;
    await drag([[hx(13), L.sy], [hx(4), L.sy]], { step: 10, what: '시간 막대' });
    await tap(L.sx0 + (L.sx1 - L.sx0) * 4 / 5, L.my + 8, '5월');
    const rk = (await st()).risk; if (rk.h !== 4 || rk.m !== 4) warn(`위험 예측 입력이 ${rk.h}시 ${rk.m + 1}월 (기대 4시 5월)`);
    await tap(W / 2, L.by, '📌 단추'); await talks(1200);
    await until(() => window._dbg.S.m4.riskOk && !!document.querySelector('#r4Done'), 2000, '위험 예측 정답');
  }
  await sleep(300); await p.click('#r4Done'); await talks(1500);
  await doneCard(4, t0);
}

/* ---------------- 미션 5 ---------------- */
async function cvTap(sel, fx, fy, what) { // 시트 안 캔버스의 (비율) 자리를 누른다
  const l = p.locator(sel); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(), X = b.x + b.width * fx, Y = b.y + b.height * fy;
  const top = await ev(([X, Y, sel]) => { const e = document.elementFromPoint(X, Y); return e && e.matches(sel) ? '' : (e ? '#' + (e.id || e.className || e.tagName) : '화면 밖'); }, [X, Y, sel]);
  if (top) warn(`덮임: ${what} 자리를 ${top} 가 덮고 있음`);
  await p.mouse.move(X, Y); await p.mouse.down(); await sleep(40); await p.mouse.up(); await sleep(150);
}
async function m5Task(k) {
  const season = await ev(() => window._dbg.S.m5.season), key = (k === 'use' || k === 'hab') ? k + season : k;
  if (await ev(key => !!window._dbg.S.m5.task[key], key)) return;
  await closeSheet(); const s = await st(), sc = s.scr.find(x => x.k === k);
  await tap(sc.x + sc.w / 2, sc.y + sc.h / 2, `벽 화면 ${k}`);
  await until(() => !document.querySelector('#sheet').hidden, 1500, `화면 ${k} 시트`); await sleep(200);
  if (k === 'det') for (let i = 0; i < 3; i++) { await p.click(`#shB [data-b="${i}"]`); await sleep(150); }
  if (k === 'use') { const [i, n] = M5_FIX[season]; await p.click(`#shB .card[data-i="${i}"]`); await sleep(150); await p.click(`#pick [data-n="${n}"]`); await sleep(150); }
  if (k === 'route') { const l = p.locator('#rcv'); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(), y = b.y + b.height * .5;
    await p.mouse.move(b.x + b.width * .5, y); await p.mouse.down(); for (let f = .5; f >= .04; f -= .03) { await p.mouse.move(b.x + b.width * f, y); await sleep(12); } await p.mouse.up(); await sleep(150);
    await cvTap('#rcv', .2, .5, '경로 비교의 ✕'); }
  if (k === 'risk') { await p.click('#rkS [data-g="6"]'); await sleep(150); }
  if (k === 'hab') for (const [a, b] of [[.4, .3], [.6, .55], [.45, .8]]) await cvTap('#hcv', a, b, '가시박');
  await until(key => !!window._dbg.S.m5.task[key], 1500, `모니터링 할 일 ${key}`, key);
  await sleep(250); await closeSheet();
}
async function m5Fix() {
  const k = await ev(() => window._dbg.S.m5.pending); if (!k) return; stage = `미션 5 수리(${k})`;
  await until(() => !!window._dbg.scene()._st().fix, 2500, '수리 화면'); await sleep(400);
  let s = await st(); const P = s.P, f = s.fix;
  if (k === 'drought') for (let i = 0; i < 3; i++) { const t = f.trees[i], o = await org(); await p.mouse.move(o.x + t.x, o.y + t.y - P.h * .15); await p.mouse.down();
    await until(i => { const f = window._dbg.scene()._st().fix; return !f || f.trees[i].w >= 1; }, 5000, `나무 ${i + 1} 물 주기`, i); await p.mouse.up(); await sleep(100); }
  if (k === 'trash') for (let i = 0; i < 12; i++) { s = await st(); const it = s.fix && s.fix.items.find(q => q.on); if (!it) break; await tap(it.x, it.y, '쓰레기'); }
  if (k === 'fallen') { const L = f.log; await drag([[L.x, L.y], [L.x + 20, L.y + 110]], { step: 10, what: '통나무' });
    if (!(await st()).fix.log.moved) throw new Error('막힘: 통나무를 끌어도 치워지지 않음');
    await tap(P.x + P.w * .5, P.y + P.h * .58, '끊긴 울타리'); }
  if (k === 'lens') await drag(f.mud.map(m => [m.x, m.y]), { step: 6, what: '렌즈 닦기' });
  await until(() => !window._dbg.S.m5.pending, 3000, `수리 ${k} 완료`); await talks(1500);
}
async function mission5() {
  const t0 = Date.now(); await enterFromMap(4, '미션 5'); stage = '미션 5'; await talks(1200);
  for (let guard = 0; guard < 8; guard++) {
    await m5Fix();
    const season = await ev(() => window._dbg.S.m5.season); stage = `미션 5 ${['봄', '여름', '가을', '겨울', '다음 해 봄'][season]}`;
    for (const k of season === 0 ? ['det', 'use', 'route', 'risk', 'hab'] : ['use', 'hab']) await m5Task(k);
    log(`${stage} 할 일 끝 · ${await ev(() => document.querySelector('#hud').textContent.slice(0, 40))}`);
    if (season >= 4) break;
    await sleep(300); const s = await st(); await tap(s.wheel.x, s.wheel.y, '계절 바퀴');
    await until(n => window._dbg.S.m5.season > n, 1500, '계절 넘기기', season); await talks(2500);
  }
  stage = '미션 5 마무리'; await sleep(400); const s = await st(); await tap(s.endBtn.x, s.endBtn.y, '엔딩 보러 가기'); await talks(1500);
  log(`실수 횟수 miss=${await ev(() => window._dbg.S.m5.miss)}`);
  await doneCard(5, t0);
}

/* ---------------- 엔딩 ---------------- */
async function ending() {
  stage = '엔딩'; const t0 = Date.now(); let shotDone = false;
  await until(() => window._dbg.S.at === 'end' && document.querySelector('#bar').hidden, 3000, '엔딩 시작');
  const { W, H } = await dims();
  while (await ev(() => document.querySelector('#sheet').hidden)) {
    if (Date.now() - t0 > 100000) throw new Error('막힘: 엔딩이 약속 시트까지 가지 않음');
    if (await ev(() => !!TALK)) { await talks(100); continue; }
    if (!shotDone && Date.now() - t0 > 5000) { await shot('ip-ending'); shotDone = true; }
    await tap(W * .4, H * .5, '엔딩 화면'); await sleep(700);
  }
  await sleep(400); await shot('ip-promise');
  log(`■ 엔딩 끝 (${((Date.now() - t0) / 1000).toFixed(0)}초) — 시트 '${await ev(() => document.querySelector('#shT').textContent)}' · ${await ev(() => document.querySelector('#shB p').textContent)}`);
  await p.click('#eMap'); await sleep(900);
  await until(() => window._dbg.S.ended === 1 && window._dbg.S.at === 'map' && document.querySelector('#sheet').hidden && /솔바람섬/.test(document.querySelector('#bar').textContent), 3000, '엔딩 뒤 지도');
  await sleep(2800); await shot('ip-map-end');
  log(`■ 지도 도착 — ${await mstr()} · ${await ev(() => document.querySelector('#bar').textContent)}`);
}

/* ---------------- 재현 시험 ---------------- */
async function reproGa() {
  log('── 재현 (가): 열화상 다섯 마리째 직후 새로고침');
  await boot(); await prologue(); await enterFromMap(0, '미션 1'); await talks(1200); await hubTap(0, '열화상'); await thermal(5);
  await until(() => !!TALK, 2000, '열화상 마무리 대화'); await sleep(200);
  const before = await ev(() => ({ line: document.querySelector('#ttext').textContent.slice(0, 24), saved: JSON.parse(localStorage.getItem('solbaram.v1')).m1.done.thermal }));
  await p.reload(); await sleep(1000); stage = '재현 (가) 새로고침 뒤';
  const btn = await titleGo('이어하기'); await talks(800);
  const r = await ev(() => ({ at: window._dbg.S.at, thermal: window._dbg.S.m1.done.thermal, found: window._dbg.S.m1.found.length, next: m1Next(), card: !!window._dbg.S.cards.thermal, bar: document.querySelector('#bar').textContent }));
  await hubTap(1, 'AI'); const t = await title(); await shot('ip-repro-ga');
  const ok = r.thermal === 1 && r.next === 1 && t.includes('AI');
  log(`(가) ${ok ? '통과' : '실패'} — 새로고침 때 대화 "${before.line}…", 저장된 done.thermal=${before.saved} · 단추 '${btn}' → at=${r.at}, done.thermal=${r.thermal}, 찾은 수 ${r.found}, 다음 장비 번호 ${r.next}, 수첩 카드 ${r.card}, 막대 "${r.bar}" · AI 카메라 열림: ${t.includes('AI')}`);
  return ok;
}
async function reproNa() {
  log('── 재현 (나): 깃발 세 개째 직후 새로고침');
  await boot(); await prologue(); await enterFromMap(0, '미션 1'); await talks(1200);
  await hubTap(0, '열화상'); await thermal(); await talks(2500); await hubBack('thermal');
  await hubTap(1, 'AI'); await aicam(); await hubBack('ai');
  await hubTap(2, 'GPS'); await gps(); await hubBack('gps');
  await hubTap(3, '위험'); await flags(3);
  const before = await ev(() => { const d = JSON.parse(localStorage.getItem('solbaram.v1')); return { talk: !!TALK, m0: d.m[0], m1: d.m[1], at: d.at }; });
  await p.reload(); await sleep(1000); stage = '재현 (나) 새로고침 뒤';
  const btn = await titleGo('이어하기'); await sleep(400);
  const r = await ev(() => ({ at: window._dbg.S.at, m: window._dbg.S.m.map(m => m.st + '★' + m.stars).join(' '), flag: window._dbg.S.m1.done.flag, bar: document.querySelector('#bar').textContent, hud: document.querySelector('#hud').textContent }));
  let opened = false; try { await enterFromMap(1, '미션 2'); opened = true; } catch (e) { log(String(e.message)); }
  await shot('ip-repro-na');
  const ok = before.m1.st === 1 && opened;
  log(`(나) ${ok ? '통과' : '실패'} — 새로고침 때 대화 중=${before.talk}, 저장: 미션1 ${JSON.stringify(before.m0)} 미션2 ${JSON.stringify(before.m1)} at=${before.at} · 단추 '${btn}' → at=${r.at}, S.m=${r.m}, done.flag=${r.flag}, 막대 "${r.bar}", 안내 "${r.hud}" · 지도에서 미션 2 열림: ${opened}`);
  return ok;
}

/* ---------------- 실행 ---------------- */
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: VW, height: VH }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  p = await c.newPage();
  p.on('pageerror', e => errs.push('pageerror: ' + String(e))); p.on('console', x => { if (x.type() === 'error') errs.push('console.error: ' + x.text()); });
  const M = [mission1, mission2, mission3, mission4, mission5, ending];
  let fail = null;
  try {
    if (MODE === 'full') { await boot(); await shot('ip-title'); await prologue(); for (const f of M) await f(); log(`완주 성공 · 전체 ${((Date.now() - T0) / 1000).toFixed(0)}초`); }
    else if (MODE === 'ga') { if (!await reproGa()) fail = '(가) 실패'; }
    else if (MODE === 'na') { if (!await reproNa()) fail = '(나) 실패'; }
    else if (MODE === 'repro') { const a = await reproGa(), n = await reproNa(); if (!a || !n) fail = '재현 시험 실패'; }
    else { const m = /^(m([2-5])|end)(\+?)$/.exec(MODE); if (!m) throw new Error('방식을 알 수 없음: ' + MODE);
      const i = m[1] === 'end' ? 5 : +m[2] - 1, file = `${out}/state-m${i}.json`;
      if (!fs.existsSync(file)) throw new Error(`${file} 이 없음 — 먼저 앞 미션까지 실행해 저장 상태를 만들 것`);
      await boot(fs.readFileSync(file, 'utf8')); await titleGo('이어하기'); await sleep(400);
      if (i === 5) { if (await ev(() => window._dbg.S.at !== 'end')) throw new Error('state-m5.json 이 엔딩 직전 상태가 아님'); await ending(); }
      else for (let k = i; k < (m[3] ? M.length : i + 1); k++) await M[k]();
    }
  } catch (e) {
    fail = String(e.message || e); log('✖', `[${stage}]`, fail);
    try { await shot('ip-fail'); log('상태:', await mstr(), '· 막대:', JSON.stringify(await ev(() => document.querySelector('#bar').textContent)), '· 안내:', JSON.stringify(await ev(() => document.querySelector('#hud').textContent)),
      '· 토스트:', JSON.stringify(await ev(() => document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent)), '· 대화:', await ev(() => !!TALK), '· 시트:', await ev(() => document.querySelector('#sheet').hidden ? '' : document.querySelector('#shT').textContent)); } catch (_) {}
  }
  console.log(`화면 ${VW}×${VH} · 방식 ${MODE}`);
  console.log('경고', warns.length ? '\n  ' + warns.join('\n  ') : '없음');
  console.log('오류', errs.length ? '\n  ' + errs.join('\n  ') : '없음');
  await b.close(); process.exit(fail ? 1 : 0);
})();
