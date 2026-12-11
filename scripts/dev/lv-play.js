// 최후의 저장고(labs/environment/last-vault.html) 자동 플레이 — 튜토리얼 5단계 → 스토리 7장·엔딩 → 자유 모드를 실제 조작으로 진행
//
// 쓰는 법: node scripts/dev/lv-play.js <결과 폴더> [너비=412] [높이=780] [방식=full] [fast] [포트=8765]
//   방식  tut     깨끗한 저장 상태에서 제목 → 튜토리얼 1~5단계 (⏩ 실제 시간으로 6~8분, fast 면 2~3분)
//         tutN    <결과 폴더>/state-tut(N-1).json 을 불러 N단계만 (tut3 등; tut1 은 깨끗한 상태)
//         story   state-tut.json(튜토리얼을 마친 저장)을 불러 스토리 1~7장 → 엔딩 → 엔딩 창 → 엔딩 도감 (선택지 A)
//         story2  같은 일을 선택지 B(저장고에 남김·회사 계약·계약 유지·냉각 우선·지역 모임·린 먼저)로 → 다른 엔딩
//         chN     state-chN.json(스토리 N장 시작 때 저장)을 불러 '이어하기'로 N장부터 끝까지 (ch5 등, 선택지 A; chNb 는 선택지 B)
//         sand    자유 모드 30일(심기·수확·저절로 오는 재난 + 하늘을 눌러 재난 한 번 일으키기)
//         ga      재현 (가): 스토리 'N장 완료!' 창이 뜬 채 4초 → 새로고침 → '이어하기' → 완료 창이 다시 뜨는지·속도가 ⏸ 로 굳지 않는지
//         na      재현 (나): 씨앗·작물이 모두 0 → 도움 상자가 오고 열면 씨앗이 들어오는지 (튜토리얼 1단계는 실제 조작, 스토리 5·7장·자유 모드는 S.seeds/plots 를 비움)
//         da      재현 (다): 저장된 게임이 있을 때 '스토리'·'자유 모드'·튜토리얼 '시작' → 확인 창 → 취소면 저장 유지 / 새로 시작이면 새 게임
//         repro   (가)(나)(다) 모두
//         full    tut → story → story2 → sand → repro
//   verbose 를 붙이면 조작 하나하나를 출력한다.
//   fast  이 낱말을 붙이면 기다리는 동안 _dbg.sim(0.02) 을 되풀이해 시간만 앞당긴다(조작은 그대로 실제 입력). 출력에 [앞당김 N일] 로 표시된다.
//   예) node scripts/dev/lv-play.js /tmp/lv                     # 전부(실제 시간, 20분 남짓 → 백그라운드로)
//       node scripts/dev/lv-play.js /tmp/lv 412 780 tut fast    # 튜토리얼만 빠르게
//       node scripts/dev/lv-play.js /tmp/lv 360 640 ch6 fast    # 작은 화면에서 6장부터
// 서버: 저장소 루트에서 python3 -m http.server 8765
//
// 하는 일
// - 조작은 모두 실제 입력이다: 캔버스(밭·제어판·저장고·실험실·설비·상자·벌레·물방울·꽃가루 끌기)는 page.mouse 의 move/down/up,
//   DOM 버튼은 click, 환경 슬라이더는 fill(input 이벤트). 목표 수치·별·자금·씨앗·장 번호는 써넣지 않는다.
//   어디를 누를지와 무엇을 심을지만 페이지의 전역(S, HIT, UI, TUT, tol() …)을 읽어 정한다(아래 '두뇌' 부분).
// - 단계·장이 끝날 때마다 걸린 게임 일수·별·자금·식량 등을 출력하고 <결과 폴더>/lv-*.png 를 찍는다(배율 1).
//   끝난 뒤의 저장 상태는 state-tutN.json / state-tut.json / state-chN.json / state-story.json 으로 남긴다(부분 실행용).
// - 누르려는 자리를 다른 요소가 덮고 있으면 '덮임', 눌러도 반응이 없으면 '반응 없음', 정해진 시간 안에 못 가면 '막힘'을 출력하고 lv-fail-*.png 를 찍는다.
// - pageerror·console.error 를 모아 마지막에 출력한다. 모두 통과하면 종료 코드 0, 아니면 1.
// - 게임 수치를 바꿔도 대부분 따라가지만, 선택지 문구(PLAN)·창 제목('장 완료!' 등)·버튼 id 를 바꾸면 여기도 고친다.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const A = process.argv.slice(2);
const out = A[0];
if (!out) { console.log('쓰는 법: node scripts/dev/lv-play.js <결과 폴더> [너비=412] [높이=780] [tut|tutN|story|story2|chN|sand|ga|na|da|repro|full] [fast] [포트=8765]'); process.exit(2); }
const FAST = A.includes('fast'), VERB = A.includes('verbose');
const rest = A.slice(1).filter(x => x !== 'fast' && x !== 'verbose');
const VW = +rest[0] || 412, VH = +rest[1] || 780, MODE = rest[2] || 'full', PORT = rest[3] || 8765;
const URL = `http://localhost:${PORT}/labs/environment/last-vault.html#embed`;
fs.mkdirSync(out, { recursive: true });

let browser, p, errs = [], warns = [], fails = [], T0 = Date.now(), stage = '시작', lastCv = 0, ffDays = 0, PM = 'rich';
const sleep = ms => p.waitForTimeout(ms);
const ev = (f, a) => p.evaluate(f, a);
const log = (...a) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const blockedNow = () => ev(() => !document.querySelector('#modal').hidden || !!(TUT && TUT.block) || !!document.querySelector('#cine')).catch(() => false);
const warn = m => { const k = `${stage}: ${m}`; const w = warns.find(x => x.k === k); if (w) { if (++w.n === 4) shot(`warn-${warns.indexOf(w) + 1}`).then(() => log(`  ⚠ (같은 경고 4번째, lv-warn-${warns.indexOf(w) + 1}.png) ${m}`)); } else { warns.push({ k, n: 1 }); log('  ⚠', m); } };
const shot = async n => { try { await p.screenshot({ path: path.join(out, `lv-${n}.png`) }); } catch (e) { } };
const fail = async m => { fails.push(`${stage}: ${m}`); log('  ✖ 막힘:', m); await shot('fail-' + stage.replace(/[^\w가-힣]+/g, '_')); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ym = y => 0.35 + 0.33 * y;

/* ---------- 페이지 상태 읽기 ---------- */
function snapFn() {
  const q = s => document.querySelector(s), cr = cv.getBoundingClientRect();
  const R = o => o ? { x: o.x + cr.left, y: o.y + cr.top, w: o.w, h: o.h, k: o.k, locked: o.locked } : null;
  const modal = !q('#modal').hidden, mc = q('#mc');
  const o = { title: UI.title, modal, cine: !!q('#cine'), cineLast: q('#cineNx') ? q('#cineNx').textContent : '',
    mIds: modal ? [...mc.querySelectorAll('[id]')].map(e => e.id) : [], mH2: modal && mc.querySelector('h2') ? mc.querySelector('h2').textContent : '',
    mOpts: modal ? [...mc.querySelectorAll('[data-o]')].map(b => ({ l: b.querySelector('.nm').textContent, dis: b.disabled })) : [],
    mQ: modal && mc.querySelector('p') ? mc.querySelector('p').textContent : '',
    sheet: UI.sheet, zone: UI.zone, plot: UI.plot, fac: UI.fac, lab: { ...UI.lab },
    tut: TUT ? { i: TUT.i, n: TUT.steps.length, block: !!TUT.block, lv: TUT.lv } : null, toast: q('#toast').hidden ? '' : q('#toast').textContent };
  if (S && !UI.title) {
    const en = t => S.act.some(e => e.t === t);
    o.g = { mode: S.mode, si: S.si, ch: S.ch, chDone: S.chDone, end: S.end, day: S.day, base: S.base ? S.base.day || 0 : 0,
      limit: S.mode === 'story' && S.ch >= 0 ? STORY[S.ch].limit : 0, speed: S.speed, fund: S.fund, food: S.food, harvests: S.harvests, crosses: S.crosses, deaths: S.deaths, mixH: S.mixH || 0,
      seeds: { ...S.seeds }, unl: [...S.unl], crates: [...S.crates], crateLanded: !!(typeof CRD !== 'undefined' && CRD && TT - CRD.t0 > 2.3),
      zones: S.zones.map(z => ({ ...z })), act: S.act.map(e => ({ t: e.t, end: e.end, sp: e.sp })), evq: S.evq.map(e => ({ t: e.t, at: e.at, dur: e.dur })),
      vault: { temp: S.vault.temp, bk: { ...S.vault.bk }, leaks: S.vault.leaks.map(l => ({ x: l.x, y: l.y })) },
      en: { ...S.en }, up: { ...S.up }, rob: { ...S.rob }, flags: { ...(S.flags || {}) }, fg: S.fg || 0, lockPk: S.lockPk || 0, hint: Object.keys(S.hint || {}),
      plots: S.plots.map(p => p ? { v: p.v, g: p.g, hp: p.hp, inf: p.inf, bug: p.bug, dead: p.dead, bugs: (p._bug || []).slice(0, p.bug).filter(Boolean).map(b => [b[0] + cr.left, b[1] + cr.top]) } : null),
      vars: Object.fromEntries(S.unl.map(V).filter(Boolean).map(v => [v.id, { id: v.id, sp: v.sp, n: v.n, k: v.k, y: v.y, heat: v.heat, dry: v.dry, salt: v.salt, dis: v.dis, root: v.root || v.id, tol: tol(v), food: SP[v.sp].food }])),
      goal: goalState(), cap: waterCap(), EF, VP, sup: SUP ? SUP.total : 0, heat: en('heat'), heatOff: en('heat') ? Math.max(0, 8 - S.up.cool * 3) : 0, night: polarNight(),
      vn: vaultNeed(), running: running(),
      feat: { T: FEAT('T'), W: FEAT('W'), H: FEAT('H'), L: FEAT('L'), R: FEAT('R'), C: FEAT('C'), flush: FEAT('flush'), vault: FEAT('vault'), lab: FEAT('lab'), robot: FEAT('robot'), energy: FEAT('energy'),
        fac: Object.fromEntries(['solar', 'wind', 'geo', 'cool', 'tank'].map(k => [k, facOpen(k)])), floors: [0, 1, 2].map(floorOpen) } };
    o.hit = { plots: HIT.plots.map(R), panels: HIT.panels.map(R), objs: HIT.objs.map(R), view: HIT.view + cr.top };
  }
  return o;
}
const snap = async () => { await ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); return ev(snapFn); }; // 화면(HIT 좌표)이 새로 그려진 뒤에 읽는다
const lsDump = () => ev(() => { const d = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); d[k] = localStorage.getItem(k); } return d; });
const saveState = async n => fs.writeFileSync(path.join(out, n), JSON.stringify(await lsDump()));
const savedRun = () => ev(() => { try { const d = JSON.parse(localStorage.getItem('lastvault.v1') || 'null'); return d && d.run ? { mode: d.run.mode, si: d.run.si, ch: d.run.ch, day: d.run.day, chDone: d.run.chDone, speed: d.run.speed, harvests: d.run.harvests } : null; } catch (e) { return 'ERR'; } });
async function loadState(n) { // n 이 없으면 깨끗한 상태
  let d = {}; if (n) { const f = path.join(out, n); if (!fs.existsSync(f)) throw new Error(`${f} 가 없어요. 먼저 앞 단계(tut / story)를 돌려 주세요.`); d = JSON.parse(fs.readFileSync(f, 'utf8')); }
  await p.goto('about:blank'); // 하던 게임이 있으면 페이지를 떠날 때(visibilitychange) 저장하므로, 먼저 떠난 뒤에 저장을 바꾼다
  await p.goto(URL); await sleep(200); await ev(d => { localStorage.clear(); for (const k in d) localStorage.setItem(k, d[k]); }, d); await p.reload(); await sleep(500);
}

/* ---------- 실제 입력 ---------- */
async function clickSel(sel, what, quiet, opt = {}) { // DOM 버튼 누르기 (캔버스를 누른 직후 0.5초는 게임이 click 을 막으므로 기다린다)
  const w = 560 - (Date.now() - lastCv); if (w > 0) await sleep(w);
  try { await p.locator(sel).first().click({ timeout: opt.fastFail ? 400 : 2500 }); return true; }
  catch (e) { // 깜빡이는(애니메이션) 버튼은 Playwright 가 '안정되지 않음'으로 못 누른다 → 가운데가 가려지지 않았으면 마우스로 누른다
    const c = await ev(sel => { const el = document.querySelector(sel); if (!el || el.disabled) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); if (!r.width) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t)) ? [x, y] : null; }, sel).catch(() => null);
    if (c) { await p.mouse.move(c[0], c[1]); await p.mouse.down(); await sleep(30); await p.mouse.up(); return true; } if (!quiet && !(await blockedNow() && !/^#mc|^#tut|^#cine/.test(sel))) warn(`누를 수 없음: ${what || sel} (${String(e.message).split('\n')[0].slice(0, 80)})`); return false; }
}
async function topAt(x, y) { return ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.className || e.tagName) : null; }, [x, y]); }
async function tapXY(x, y, what, want = 'cv') { // 캔버스 한 점 누르기 — 다른 요소가 덮고 있으면 누르지 않고 false
  const t = await topAt(x, y); if (t !== want) return t || 'none';
  await p.mouse.move(x, y); await p.mouse.down(); await sleep(30); await p.mouse.up(); if (want === 'cv') lastCv = Date.now(); return true;
}
async function tapRect(r, what) { // 사각형 안에서 덮이지 않은 점을 찾아 누른다
  if (!r) { warn(`누를 곳이 없음: ${what}`); return false; }
  const pts = [[.5, .55], [.5, .3], [.3, .5], [.7, .5], [.5, .8], [.25, .25], [.75, .75], [.75, .25], [.25, .75]]; let cover = '';
  for (const [fx, fy] of pts) { const r1 = await tapXY(r.x + r.w * fx, r.y + r.h * fy, what); if (r1 === true) { if (cover) warn(`덮임(일부): ${what} 가운데를 ${cover} 가 가려 옆을 눌렀어요`); return true; } cover = cover || r1; }
  warn(`덮임: ${what} (${r.x | 0},${r.y | 0} ${r.w | 0}×${r.h | 0}) 를 ${cover} 가 가려 누를 수 없어요`); return false;
}
async function waitFor(fn, ms = 1500, arg) { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(fn, arg)) return true; await sleep(60); } return false; }
async function setSlider(k, v) { try { await p.locator('#sl' + k).fill(String(v), { timeout: 2000 }); return true; } catch (e) { warn(`슬라이더 ${k} 를 못 옮김: ${String(e.message).split('\n')[0].slice(0, 80)}`); return false; } }
async function closeSheet() {
  if (!await ev(() => !!UI.sheet)) return;
  // 안내 말풍선(#tutCard)이 시트의 ✕ 를 가리면 닫을 수 없다 → 경고를 남기고 '안내 끄기'로 빠져나온다
  const cover = await ev(() => { const b = document.querySelector('#shX').getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return TUT && !TUT.block && t && t.closest && t.closest('#tutCard') ? `${TUT.lv + 1}단계 안내 ${TUT.i + 1}/${TUT.steps.length} '${TUT.steps[TUT.i].t.slice(0, 24)}…'` : ''; });
  if (cover) { warn(`덮임: 시트의 ✕(닫기)를 안내 말풍선이 가려 닫을 수 없어요 — ${cover} → '안내 끄기'로 빠져나옴`); await shot(`cover-shX-${VW}`); await clickSel('#tutSkip', '안내 끄기'); await sleep(150); }
  await clickSel('#shX', '시트 닫기'); await waitFor(() => !UI.sheet, 800);
}

/* ---------- 두뇌: 무엇을 할지 정한다 (상태는 읽기만) ---------- */
const liveOn = (g, f) => [0, 1, 2, 3].map(c => g.plots[f * 4 + c]).filter(q => q && !q.dead);
const alive = (g, v) => g.plots.filter(q => q && !q.dead && q.v === v).length;
const soon = (g, t, d) => g.act.some(e => e.t === t) || g.evq.some(e => e.t === t && e.at - g.day < d);
const unmet = (g, lb) => { const x = (g.goal || []).find(x => x.lb === lb); return x && x.v < x.n ? x.n - x.v : 0; };
function range(g, f, extra) {
  const ts = liveOn(g, f).map(q => g.vars[q.v].tol); if (extra) ts.push(extra); if (!ts.length) return null;
  const mx = k => Math.max(...ts.map(t => t[k])), mn = k => Math.min(...ts.map(t => t[k]));
  return { tLo: mx('tLo'), tHi: mn('tHi'), wLo: mx('wLo'), wHi: Math.min(100, mn('wHi')), hLo: mx('hLo'), hHi: mn('hHi'), L: mx('L'), salt: mn('salt') };
}
function desired(g, f, mode) { // f층에 지금 심긴 작물이 모두 좋아하는 값
  const r = range(g, f); if (!r) return null; const ef = clamp(g.EF, .4, 1), fz = g.feat;
  const d = {};
  d.T = Math.round(clamp(12 + ((r.tLo + r.tHi) / 2 - g.heatOff - 12) / ef, 5, 40));
  d.W = Math.round(clamp((r.wLo + r.wHi) / 2, 0, 100));
  if (fz.H) d.H = Math.round(soon(g, 'fungus', 3) ? clamp((r.hLo + r.hHi) / 2, r.hLo, 74) : (r.hLo + r.hHi) / 2);
  if (fz.L) d.L = Math.round(clamp(mode === 'lean' ? Math.ceil(r.L / ef) : Math.ceil(r.L * 1.15), 0, 100));
  if (fz.R) { const ls = liveOn(g, f), ag = ls.reduce((a, q) => a + q.g, 0) / ls.length; d.R = ag < 50 ? 0 : 100; }
  if (fz.C) d.C = mode === 'rich' ? 1000 : 400;
  return d;
}
const zcost = (g, d) => Math.max(0, d.T - 10) * .07 + (d.L == null ? 60 : d.L) * .035 + ((d.C || 420) - 400) / 1100 * 1.6 + (g.heat ? 1.5 : 0);
function pickMode(g) { // 전기가 넉넉하면 빛·CO₂ 를 올리고, 모자라면 내린다(오락가락하지 않게 여유를 둔다)
  const need = m => [0, 1, 2].reduce((a, f) => { const d = desired(g, f, m); return a + (d ? zcost(g, d) : 0); }, 0), free = g.sup - g.vn;
  const order = ['rich', 'mid', 'lean']; let i = order.indexOf(PM);
  if (g.EF < .97 && i < 2) i++; else if (i > 0 && free >= need(order[i - 1]) * 1.18) i--;
  if (i === 0 && free < need('rich')) i = 1; if (i === 1 && free < need('mid')) i = 2;
  PM = order[i]; return PM;
}
function needTune(g, f) {
  const d = desired(g, f, PM); if (!d) return null; const z = g.zones[f], th = { T: 1, W: 3, H: 4, L: 3, R: 1, C: 1 }, ch = {};
  for (const k in d) if (Math.abs(z[k] - d[k]) >= th[k]) ch[k] = d[k];
  const r = range(g, f); let flush = false;
  if (g.feat.flush && z.salt > Math.max(1.2, r.salt - .4) && z.salt > .7 && g.fund >= 3 && (!g.act.some(e => e.t === 'drought') || g.up.tank > 0)) flush = true;
  return Object.keys(ch).length || flush ? { ch, flush, all: d } : null;
}
function choosePlant(g, only = -1) { // 빈 화분과 심을 씨앗 고르기 (only: 이미 열어 둔 화분)
  const empties = f => [0, 1, 2, 3].map(c => f * 4 + c).filter(i => !g.plots[i] && (only < 0 || i === only));
  const drought = soon(g, 'drought', 2.5), cap = drought ? 32 + g.up.tank * 10 : 100, fung = soon(g, 'fungus', 6), saltS = soon(g, 'salt', 4);
  const needDiv = unmet(g, '다양성'), needMix = unmet(g, '다른 품종 수확'), needBk = unmet(g, '봉인'), needFood = unmet(g, '식량') || unmet(g, '수확');
  const spCount = {}; g.plots.forEach(q => { if (q && !q.dead) { const s = g.vars[q.v].sp; spCount[s] = (spCount[s] || 0) + 1; } });
  let best = null;
  for (const id in g.seeds) { const v = g.vars[id]; if (!v || !(g.seeds[id] > 0)) continue; const t = v.tol, al = alive(g, id);
    // 봉인할 씨앗 2개는 남겨 둔다(이미 자라는 품종일 때)
    if (needBk && g.feat.vault && g.vault.bk[id] == null && al > 0 && g.seeds[id] <= 2) continue;
    let base = v.food * ym(v.y);
    if (t.wLo > cap) base *= Math.max(0, 1 - (t.wLo - cap) / 22 * 1.6);
    if (fung) base *= (.55 + .15 * v.dis) * (1 - .08 * (spCount[v.sp] || 0));
    if (needMix && v.root === 'wheat_gr') base *= .25;
    if (needDiv && !al) base += 30;
    if (needBk && g.vault.bk[id] == null && !al) base += needFood ? 8 : 25;
    base -= 1.5 * al;
    for (let f = 0; f < 3; f++) { if (!g.feat.floors[f]) continue; const em = empties(f); if (!em.length) continue;
      const r = range(g, f, t), n = liveOn(g, f).length; let sc = base;
      if (r.tHi - r.tLo < 1.5 || r.wHi - r.wLo < 1.5 || r.hHi - r.hLo < 1.5) continue;
      if (n) sc += .5 + Math.min(3, (r.tHi - r.tLo) / 4);
      const z = g.zones[f], es = z.salt + (saltS ? [0.55, 1, 1.6][f] * 3 : 0); if (es > t.salt) sc *= clamp(1 - (es - t.salt) / 6, .35, 1);
      if (sc <= 0.5) continue;
      if (!best || sc > best.sc) best = { sc, i: em[0], v: id, f };
    } }
  return best;
}
function choosePull(g) { // 빈 화분이 없는데 다른 품종을 심어야 할 때(튜토리얼 2단계 등) 뽑을 화분
  const open = [0, 1, 2].filter(f => g.feat.floors[f]); if (open.some(f => [0, 1, 2, 3].some(c => !g.plots[f * 4 + c]))) return -1;
  const needMix = unmet(g, '다른 품종 수확'), needDiv = unmet(g, '다양성'); let want = 0;
  if (needMix) want = needMix - g.plots.filter(q => q && !q.dead && g.vars[q.v].root !== 'wheat_gr').length; else if (needDiv) want = needDiv;
  if (want <= 0) return -1;
  if (!Object.keys(g.seeds).some(id => g.seeds[id] > 0 && g.vars[id] && (!needMix || g.vars[id].root !== 'wheat_gr') && (!needDiv || !alive(g, id)))) return -1;
  const cnt = {}; g.plots.forEach(q => { if (q && !q.dead) cnt[q.v] = (cnt[q.v] || 0) + 1; });
  let bi = -1, bs = -1; g.plots.forEach((q, i) => { if (!q || q.dead || !open.includes(i / 4 | 0) || q.g >= 85) return; if (needMix && g.vars[q.v].root !== 'wheat_gr') return; if (cnt[q.v] < 2) return;
    const s = cnt[q.v] * 10 + (q.inf ? 50 : 0) + (100 - q.g) / 20 + ((i % 4 === 1 || i % 4 === 2) ? 2 : 0); if (s > bs) { bs = s; bi = i; } });
  return bi;
}
function sealList(g) { // 지금 봉인할 품종
  if (!g.feat.vault) return []; const needBk = unmet(g, '봉인'), others = (g.goal || []).some(x => x.lb !== '봉인' && x.v < x.n);
  const left = g.limit ? g.limit - (g.day - g.base) : 99, urgent = needBk && (!others || left < 7);
  if (!needBk && g.mode === 'scn') return [];
  return Object.keys(g.seeds).filter(id => { const v = g.vars[id], n = g.seeds[id]; if (!v || g.vault.bk[id] != null || !(n >= 2)) return false;
    return n >= 3 || alive(g, id) > 0 || (needBk && v.k === '교배') || urgent; });
}
function wantCross(g) { // 교배할 두 씨앗
  if (!g.feat.lab) return null; const needC = unmet(g, '교배'), needBk = unmet(g, '봉인');
  const bySp = {}; for (const id in g.seeds) { const v = g.vars[id]; if (v && g.seeds[id] > 0) (bySp[v.sp] = bySp[v.sp] || []).push(id); }
  let best = null;
  for (const sp in bySp) { const ids = bySp[sp].sort((a, b) => g.seeds[b] - g.seeds[a]); if (ids.length < 2) continue; const m = Math.min(g.seeds[ids[0]], g.seeds[ids[1]]); if (!best || m > best.m) best = { sp, a: ids[0], b: ids[1], m }; }
  if (!best) return null;
  if (needC) return best;
  // 봉인 종류가 모자라고 달리 봉인할 것이 없으면 교배로 새 품종을 만든다(부모 씨앗이 넉넉할 때만)
  if (needBk && !sealList(g).length && best.m >= 3 && g.mode !== 'scn') return best;
  return null;
}
function wantBuy(g) { // 살 설비·로봇
  const fz = g.feat, L = [], fc = { tank: 20 + 10 * g.up.tank, cool: 30 + 10 * g.up.cool, solar: 30 + 15 * g.en.solar, wind: 40 + 15 * g.en.wind, geo: 50 + 20 * g.en.geo };
  const live = g.plots.filter(q => q && !q.dead);
  if (fz.robot && !g.rob.fixer && soon(g, 'thaw', 1.5) && Object.keys(g.vault.bk).length) L.push({ t: 'rob', k: 'fixer', c: 40 });
  if (fz.fac.tank && g.up.tank < 3 && soon(g, 'drought', 1) && live.length && live.filter(q => g.vars[q.v].tol.wLo > 32 + g.up.tank * 10 + 4).length >= 2) L.push({ t: 'fac', k: 'tank', c: fc.tank });
  if (fz.energy && fz.fac.geo) {
    if (g.en.geo < 2 && (soon(g, 'storm', 3) || (g.EF < .9 && PM === 'lean'))) L.push({ t: 'fac', k: 'geo', c: fc.geo });
    else if (g.EF < .9 && PM === 'lean' && g.en.wind < 3) L.push({ t: 'fac', k: 'wind', c: fc.wind });
  }
  if (fz.fac.cool && g.up.cool < 2 && g.heat && g.fund >= fc.cool + 40) L.push({ t: 'fac', k: 'cool', c: fc.cool });
  if (fz.robot && !g.rob.drone && soon(g, 'pests', 2) && g.fund >= 50 + 40) L.push({ t: 'rob', k: 'drone', c: 50 });
  if (fz.robot && !g.rob.rover && g.fund >= 60 + 90) L.push({ t: 'rob', k: 'rover', c: 60 });
  return L.find(b => g.fund >= b.c + 6) || null;
}

/* ---------- 손: 정한 일을 실제 입력으로 한다 ---------- */
async function doTune(s, f, nt) {
  if (!(s.sheet === 'zone' && s.zone === f)) { await closeSheet(); if (!await tapRect(s.hit.panels[f], `${f + 1}층 제어판`)) return false; if (!await waitFor(f => UI.sheet === 'zone' && UI.zone === f, 1200, f)) { if (!await blockedNow()) warn(`반응 없음: ${f + 1}층 제어판을 눌러도 시트가 안 열려요`); return false; } }
  for (const k in nt.ch) { const t = await ev(k => { const e = document.querySelector('#sl' + k); if (!e) return 'none'; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return o === e ? '' : (o && (o.id || o.className || o.tagName)); }, k);
    if (t) { if (!await blockedNow()) warn(`덮임: 슬라이더 ${k} 를 ${t} 가 가려요`); return false; } await setSlider(k, nt.ch[k]); }
  if (nt.flush) { const sel = await ev(() => document.querySelector('#bFlush2') ? '#bFlush2' : '#bFlush'); await clickSel(sel + ':not([disabled])', '담수 세척', true, { fastFail: true }); await sleep(120); }
  await closeSheet(); return true;
}
async function doPlant(s, pl) {
  await closeSheet();
  if (!await tapRect(s.hit.plots[pl.i], `${pl.i + 1}번 화분`)) return false;
  if (!await waitFor(i => UI.sheet === 'zone' && UI.plot === i, 1200, pl.i)) { if (!await blockedNow()) warn(`반응 없음: 빈 화분 ${pl.i + 1} 을 눌러도 씨앗 고르기가 안 열려요`); await closeSheet(); return false; }
  return true; // 씨앗 고르기는 다음 차례에(안내 말풍선이 끼어들 수 있다)
}
async function doSeed(s, pl) {
  if (!await clickSel(`#shB [data-seed="${pl.v}"]`, `씨앗 ${pl.v}`)) { await closeSheet(); return false; }
  if (!await waitFor(i => !!S.plots[i], 1000, pl.i)) { if (!await blockedNow()) warn(`반응 없음: 씨앗 ${pl.v} 을 눌러도 안 심겨요`); await closeSheet(); return false; }
  return true;
}
async function doPull(s, i) {
  await closeSheet(); const q = s.g.plots[i];
  if (q.inf || q.g >= 100) return false; // 누르면 치료·수확이 먼저 된다
  if (!await tapRect(s.hit.plots[i], `${i + 1}번 화분`)) return false;
  if (!await waitFor(i => UI.sheet === 'zone' && UI.plot === i, 1200, i)) { if (!await blockedNow()) warn(`반응 없음: 작물 ${i + 1} 을 눌러도 시트가 안 열려요`); return false; }
  await clickSel('#bPull', '뽑기'); await sleep(120); await clickSel('#bPull', '정말 뽑기');
  if (!await waitFor(i => !S.plots[i], 1000, i) && !await blockedNow()) warn(`반응 없음: 뽑기를 두 번 눌러도 안 뽑혀요 (${await ev(i => { const q = S.plots[i], b = document.querySelector('#bPull'); return `화분 ${i + 1} 열린 화분 ${UI.plot + 1} 확인 ${UI.confirm} 버튼 '${b && b.textContent}' 자람 ${q && q.g | 0} 병 ${q && q.inf}`; }, i)})`);
  await closeSheet(); return true;
}
async function doVault(s, ids) {
  await closeSheet();
  if (!await tapRect(s.hit.objs.find(o => o.k === 'vault'), '저장고')) return false;
  if (!await waitFor(() => UI.sheet === 'vault', 1200)) { if (!await blockedNow()) warn('반응 없음: 저장고를 눌러도 시트가 안 열려요'); return false; }
  for (const id of ids) { if (await clickSel(`#shB [data-in="${id}"]:not([disabled])`, `봉인 ${id}`)) await sleep(150); }
  for (let k = 0; k < 8; k++) { // 새는 물방울 막기
    const l = await ev(() => { const c = document.querySelector('#vcv'); if (!c || !S.vault.leaks.length) return null; c.scrollIntoView({ block: 'nearest' }); const r = c.getBoundingClientRect(), a = S.vault.leaks[0]; return [r.left + a.x * r.width, r.top + a.y * r.height, S.vault.leaks.length]; });
    if (!l) break; const r1 = await tapXY(l[0], l[1], '물방울', 'vcv'); if (r1 !== true) { warn(`덮임: 저장고 물방울을 ${r1} 가 가려요`); break; }
    await sleep(80); if (!await waitFor(n => S.vault.leaks.length < n, 400, l[2])) { if (!await blockedNow()) warn('반응 없음: 물방울을 눌러도 안 막혀요'); break; }
  }
  await closeSheet(); return true;
}
async function doCross(s, c) {
  await closeSheet();
  if (!await tapRect(s.hit.objs.find(o => o.k === 'lab'), '교배 실험실')) return false;
  if (!await waitFor(() => UI.sheet === 'lab', 1200)) { if (!await blockedNow()) warn('반응 없음: 교배 실험실을 눌러도 시트가 안 열려요'); return false; }
  if (await ev(() => UI.lab.sp) !== c.sp) await clickSel(`#shB [data-sp="${c.sp}"]`, `작물 탭 ${c.sp}`);
  for (let k = 0; k < 4; k++) { const L = await ev(() => ({ a: UI.lab.a, b: UI.lab.b })), P = [c.a, c.b];
    if (!P.includes(L.a)) await clickSel(`#shB [data-a="${P.find(x => x !== L.b)}"]`, '꽃가루 줄 씨앗');
    else if (!P.includes(L.b)) await clickSel(`#shB [data-b="${P.find(x => x !== L.a)}"]`, '씨앗 맺을 씨앗'); else break; await sleep(100); }
  const r = await ev(() => { const c = document.querySelector('#lcv'); if (!c) return null; c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  if (!r) { warn('교배 캔버스(#lcv)가 없어요'); await closeSheet(); return false; }
  await sleep(150); const x0 = r.x + r.w * .22, y0 = r.y + r.h * .38, x1 = r.x + r.w * .78;
  const t = await topAt(x0, y0); if (t !== 'lcv') { warn(`덮임: 교배 꽃을 ${t} 가 가려요`); await closeSheet(); return false; }
  const n0 = s.g.crosses; await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, y0 - 20, { steps: 6 }); await p.mouse.move(x1, y0, { steps: 6 }); await p.mouse.up();
  if (!await waitFor(n => S.crosses > n, 1500, n0)) { if (!await blockedNow()) warn('반응 없음: 꽃가루를 끌어다 놓아도 교배가 안 돼요'); await closeSheet(); return false; }
  await sleep(150); await clickSel('#mc #mOk', '교배 결과 좋아요'); await sleep(100); await closeSheet(); return true;
}
async function doBuy(s, b) {
  await closeSheet(); const f0 = s.g.fund;
  if (b.t === 'rob') { if (!await tapRect(s.hit.objs.find(o => o.k === 'robot'), '로봇 차고')) return false; if (!await waitFor(() => UI.sheet === 'robot', 1200)) { if (!await blockedNow()) warn('반응 없음: 로봇 차고를 눌러도 시트가 안 열려요'); return false; } await clickSel(`#shB [data-r="${b.k}"]:not([disabled])`, `로봇 ${b.k} 사기`); }
  else { const o = s.hit.objs.find(o => o.k === 'fac_' + b.k) || s.hit.objs.find(o => o.k && o.k.startsWith('fac_')); if (!await tapRect(o, `설비 ${b.k}`)) return false;
    if (!await waitFor(() => UI.sheet === 'fac', 1200)) { if (!await blockedNow()) warn(`반응 없음: 설비 ${b.k} 를 눌러도 시트가 안 열려요`); return false; }
    if (await ev(() => UI.fac) !== b.k) await clickSel(`#shB [data-fk="${b.k}"]`, `설비 탭 ${b.k}`);
    await clickSel('#facUp:not([disabled])', `${b.k} 레벨업`); await sleep(150); if (await ev(() => !document.querySelector('#modal').hidden && /Lv\./.test((document.querySelector('#mc h2') || {}).textContent || ''))) await clickSel('#mc #mOk', '레벨업 좋아요'); }
  await sleep(100); const f1 = await ev(() => S.fund); if (!(f1 < f0)) { if (!await blockedNow()) warn(`반응 없음: ${b.k} 를 사려 했는데 기금이 그대로예요`); } else log(`    · ${b.k} 구입 (🪙${f0 | 0}→${f1 | 0}, ${s.g.day.toFixed(1)}일)`);
  await closeSheet(); return true;
}
const act = (g, m) => { if (VERB) log(`      ${g.day.toFixed(2)}일 ${m}`); };
async function botStep(s) { // 한 번에 한 가지 일. 한 일이 있으면 true
  const g = s.g, H = s.hit;
  if (s.sheet === 'zone') { // 열려 있는 층 시트에서 할 일: 씨앗 고르기 → 환경 맞추기 → 닫기
    if (s.plot >= 0 && !g.plots[s.plot]) { const pl = choosePlant(g, s.plot); if (pl) { act(g, `심기 ${pl.i + 1}번 ← ${pl.v}`); return doSeed(s, pl); } await closeSheet(); return true; }
    pickMode(g); const nt = needTune(g, s.zone); if (nt) { act(g, `환경 ${s.zone + 1}층 ${JSON.stringify(nt.ch)}${nt.flush ? ' 세척' : ''} [${PM}]`); return doTune(s, s.zone, nt); } await closeSheet(); return true; }
  if (s.sheet) { await closeSheet(); return true; }
  const crate = H.objs.find(o => o.k === 'crate');
  if (g.crates.length && crate && g.crateLanded) { if (await tapRect(crate, '씨앗 상자')) { act(g, '상자 열기'); await sleep(250); return true; } }
  for (let i = 0; i < 12; i++) { const q = g.plots[i]; if (q && !q.dead && q.bug && q.bugs.length && H.plots[i]) { const r = await tapXY(q.bugs[0][0], q.bugs[0][1], '벌레'); if (r === true) { act(g, `벌레 잡기 ${i + 1}`); return true; } } }
  for (let i = 0; i < 12; i++) { const q = g.plots[i]; if (q && !q.dead && q.g >= 100 && H.plots[i]) { if (await tapRect(H.plots[i], `익은 작물 ${i + 1}`)) { act(g, `수확 ${i + 1} ${q.v}`); return true; } } }
  if (g.fund >= 3) for (let i = 0; i < 12; i++) { const q = g.plots[i]; if (q && !q.dead && q.inf && H.plots[i]) { if (await tapRect(H.plots[i], `곰팡이 작물 ${i + 1}`)) { act(g, `치료 ${i + 1}`); return true; } } }
  for (let i = 0; i < 12; i++) { const q = g.plots[i]; if (q && q.dead && H.plots[i]) { if (await tapRect(H.plots[i], `시든 작물 ${i + 1}`)) { act(g, `시든 작물 치우기 ${i + 1} ${q.v}`); return true; } } }
  const seal = sealList(g), leaks = g.vault.leaks.length;
  if (g.feat.vault && (seal.length || (leaks && (!g.rob.fixer || leaks >= 3)))) { act(g, `저장고: 봉인 [${seal}] 물방울 ${leaks}`); return doVault(s, seal); }
  const cx = wantCross(g); if (cx) { act(g, `교배 ${cx.a} × ${cx.b}`); return doCross(s, cx); }
  pickMode(g);
  const b = wantBuy(g); if (b) return doBuy(s, b);
  const pu = choosePull(g); if (pu >= 0) { act(g, `뽑기 ${pu + 1}`); return doPull(s, pu); }
  const pl = choosePlant(g); if (pl) { act(g, `화분 열기 ${pl.i + 1} (${pl.v})`); return doPlant(s, pl); }
  for (let f = 0; f < 3; f++) { if (!g.feat.floors[f]) continue; const nt = needTune(g, f); if (nt) { act(g, `환경 ${f + 1}층 ${JSON.stringify(nt.ch)}${nt.flush ? ' 세척' : ''} [${PM}] EF ${g.EF.toFixed(2)}`); return doTune(s, f, nt); } }
  return false;
}

/* ---------- 진행 고리 ---------- */
const PLAN = { // 스토리 선택지: 질문 문구 → 고를 번호
  A: [[/이웃 마을에 더 보낼까요/, 0], [/모두와 나눌까요/, 0], [/전기를 어디에/, 2], [/다시 협상/, 0], [/새 품종을 누구와/, 0], [/누구를 먼저/, 0]],
  B: [[/이웃 마을에 더 보낼까요/, 1], [/모두와 나눌까요/, 1], [/전기를 어디에/, 0], [/다시 협상/, 1], [/새 품종을 누구와/, 1], [/누구를 먼저/, 1]] };
let choiceLog = [];
async function modalStep(s, plan) {
  if (s.mIds.includes('mNx')) return clickSel('#mc #mNx', '대화 다음');
  if (s.mOpts.length) { await sleep(750); const m = (PLAN[plan] || PLAN.A).find(([re]) => re.test(s.mQ)); let k = m ? m[1] : 0; if (!m) warn(`모르는 선택지: ${s.mQ}`);
    if (s.mOpts[k].dis) { const k2 = s.mOpts.findIndex(o => !o.dis); log(`    · 선택지 '${s.mOpts[k].l}' 는 잠겨 있어 '${s.mOpts[k2].l}' 로`); k = k2; }
    choiceLog.push(s.mOpts[k].l); log(`    · 선택: ${s.mQ} → ${s.mOpts[k].l}`); return clickSel(`#mc [data-o="${k}"]`, '선택지'); }
  for (const id of ['mGo', 'mOk', 'mX']) if (s.mIds.includes(id)) return clickSel('#mc #' + id, id);
  warn(`모르는 창: ${s.mH2} [${s.mIds.join(',')}]`); return false;
}
async function ensureSpeed(s) { if (s.g && s.g.speed !== 2 && !s.modal) { await clickSel('#spd [data-s="2"]', '⏩', true); } }
async function ff(n = 25) { const d = await ev(n => { let k = 0; for (; k < n && running(); k++) _dbg.sim(.02); return k * .02; }, n); ffDays += d; }
// until(s) 가 값을 돌려줄 때까지 게임을 한다. opt: plan, maxReal(초), idle(s) = 할 일이 없을 때 부르는 고리
async function play(until, opt = {}) {
  const t0 = Date.now(), maxReal = (opt.maxReal || 900) * 1000; let stuckModal = 0;
  while (true) {
    const s = await snap(); const r = await until(s); if (r) return { r, s };
    if (Date.now() - t0 > maxReal) { await fail(`실제 시간 ${maxReal / 1000}초 안에 끝나지 않음 (게임 ${s.g ? s.g.day.toFixed(1) : '?'}일)`); return { r: 'timeout', s }; }
    if (s.cine) { if (s.cineLast === '마치기' && opt.onCineLast) await opt.onCineLast(s); await clickSel('#cineNx', '엔딩 다음'); await sleep(120); continue; }
    if (s.modal) { if (!await modalStep(s, opt.plan)) { if (++stuckModal > 8) { await fail(`창을 넘기지 못함: ${s.mH2} [${s.mIds.join(',')}]`); return { r: 'stuck', s }; } await sleep(300); } else stuckModal = 0; await sleep(90); continue; }
    if (s.title || !s.g) { await fail('제목 화면으로 돌아와 있음'); return { r: 'title', s }; }
    if (s.tut && s.tut.block) { await clickSel('#tutNext', '안내 다음'); await sleep(120); continue; }
    await ensureSpeed(s);
    let acted = false; try { acted = await botStep(s); } catch (e) { warn('조작 중 오류: ' + String(e.message).split('\n')[0]); }
    if (!acted) { if (opt.idle) await opt.idle(s); if (FAST) await ff(); await sleep(FAST ? 60 : 250); }
  }
}
const ffNote = d0 => FAST ? ` [앞당김 ${(ffDays - d0).toFixed(1)}일]` : '';
const gsTxt = g => (g.goal || []).map(x => `${x.lb} ${Math.min(x.v, x.n) | 0}/${x.n}`).join(' · ');

/* ---------- (1) 튜토리얼 ---------- */
async function runTut(from = 1, to = 5) {
  await loadState(from > 1 ? `state-tut${from - 1}.json` : null);
  const res = [];
  for (let n = from; n <= to; n++) {
    stage = `튜토리얼${n}`; PM = 'rich';
    if (n === from) { await clickSel('#tScn', '튜토리얼'); if (!await clickSel(`#mc [data-i="${n - 1}"]:not([disabled])`, `${n}단계`)) { await fail(`${n}단계가 잠겨 있음`); break; } }
    await sleep(200); if (n === from) await shot(`tut${n}-intro`);
    if (!await clickSel('#mc #mGo', '시작')) { await fail('시작 버튼 없음'); break; }
    const t0 = Date.now(), d0 = ffDays; let shotMid = false;
    const { r, s } = await play(s => s.modal && (s.mIds.includes('mNext') || s.mIds.includes('mStory')) ? 'win' : s.modal && s.mIds.includes('mRe') && s.mIds.includes('mHome') ? 'lose' : s.g && s.g.day > 80 ? 'over' : null,
      { maxReal: 600, idle: async s => { if (!shotMid && s.g.day > 5) { shotMid = true; await shot(`tut${n}-mid`); } } });
    const g = s.g || {}, stars = await ev(i => META.done[i] || 0, n - 1);
    log(`${r === 'win' ? '✔' : '✖'} 튜토리얼 ${n}단계 ${r} — ${g.day != null ? g.day.toFixed(1) : '?'}일(★★★ 기준 ${await ev(i => Math.round(SCN[i].par * .7), n - 1)}일) · 별 ${stars} · 🪙${g.fund | 0} · 식량 ${g.food} · 수확 ${g.harvests} · 시듦 ${g.deaths} · 실제 ${((Date.now() - t0) / 1000).toFixed(0)}초${ffNote(d0)}`);
    await shot(`tut${n}-end`); res.push({ n, r, day: g.day, stars });
    if (r !== 'win') { if (r === 'over') await fail(`80일이 지나도 목표 미달: ${gsTxt(g)}`); break; }
    await saveState(`state-tut${n}.json`);
    if (n === 5) { await saveState('state-tut.json'); log('  스토리 열림:', await ev(() => storyOpen()), '· [📖 스토리 시작] 버튼:', s.mIds.includes('mStory')); }
    else if (n < to) await clickSel('#mc #mNext', '다음 단계');
  }
  return res;
}

/* ---------- (2) 스토리 ---------- */
async function runStory(plan, label, fromCh) {
  stage = `스토리${label}`; PM = 'rich'; choiceLog = [];
  if (fromCh) { await loadState(`state-ch${fromCh}.json`); if (!await clickSel('#tCont', '이어하기')) return null; }
  else { await loadState('state-tut.json'); if (!await ev(() => storyOpen())) { await fail('스토리가 잠겨 있음(튜토리얼 5단계를 마친 저장이 아님)'); return null; }
    await clickSel('#tStory', '스토리'); await sleep(200); if (await ev(() => !!document.querySelector('#mc #mYes') && !document.querySelector('#modal').hidden)) await clickSel('#mc #mYes', '새로 시작'); }
  let tCh = Date.now(), d0 = ffDays, retries = 0, savedCh = -1, lastCh = -1; const res = [];
  const until = async s => {
    if (s.modal && /장 완료!/.test(s.mH2)) return 'done';
    if (s.modal && /시간이 다 됐어요/.test(s.mH2)) return 'fail';
    if (s.modal && s.mIds.includes('mGal')) return 'end';
    if (s.modal && s.mIds.includes('mGo') && s.g && s.g.ch !== savedCh && /장\. /.test(s.mH2)) { savedCh = s.g.ch; if (!label.includes('재현')) await saveState(`state-ch${s.g.ch + 1}${plan === 'B' ? 'b' : ''}.json`); await shot(`story${label}-ch${s.g.ch + 1}-intro`); }
    if (s.g && s.g.ch !== lastCh && !s.modal) { lastCh = s.g.ch; stage = `스토리${label} ${s.g.ch + 1}장`; tCh = Date.now(); d0 = ffDays; PM = 'rich'; }
    return null;
  };
  let shotRep = false;
  while (true) {
    const { r, s } = await play(until, { plan, maxReal: 700, onCineLast: async () => { if (!shotRep) { shotRep = true; await sleep(400); await shot(`story${label}-report`); } } });
    const g = s.g || {};
    if (r === 'done' || r === 'fail') {
      const bk = Object.values(g.vault.bk).filter(x => x >= 50).length;
      log(`${r === 'done' ? '✔' : '✖'} 스토리${label} ${g.ch + 1}장 ${r === 'done' ? '완료' : '실패(시간 초과)'} — ${(g.day - g.base).toFixed(1)}일/제한 ${g.limit}일 · ${gsTxt(g)} · 🪙${g.fund | 0} · 식량 ${g.food} · 봉인 ${bk}종 · 품종 ${g.unl.length} · 교배 ${g.crosses} · 시듦 ${g.deaths} · 저장고 ${g.vault.temp.toFixed(1)}°C · 실제 ${((Date.now() - tCh) / 1000).toFixed(0)}초${ffNote(d0)}`);
      await shot(`story${label}-ch${g.ch + 1}-${r}`); res.push({ ch: g.ch + 1, r, days: g.day - g.base });
      if (r === 'done') { retries = 0; await clickSel('#mc #mOk', '이야기 계속'); }
      else { if (++retries > 2) { await fail(`${g.ch + 1}장을 세 번 해도 못 깸`); return { res, end: null }; } await clickSel('#mc #mRe', '이 장 다시 하기'); lastCh = -1; }
      continue;
    }
    if (r === 'end') {
      const m = await ev(() => ({ ends: Object.keys(META.ends || {}), rec: META.endRec, story: META.story }));
      const end = s.mH2, key = Object.keys(m.rec || {}).sort((a, b) => m.rec[b].t - m.rec[a].t)[0], st = m.rec[key].st;
      log(`✔ 스토리${label} 엔딩: ${end} (${key}) — 총 ${st.day}일 · 봉인 ${st.bk} · 품종 ${st.kinds} · 식량 ${st.food} · 교배 ${st.crosses} · 시듦 ${st.deaths} · 저장고 최고 ${st.vmax}°C · 안정 ${st.stab} 나눔 ${st.share} 협력 ${st.coop} 접근 ${st.access}`);
      log(`    선택: ${choiceLog.join(' / ')}`);
      await shot(`story${label}-endmenu`);
      await clickSel('#mc #mGal', '엔딩 도감'); await sleep(200); const gal = await ev(() => ({ h2: (document.querySelector('#mc h2') || {}).textContent, n: (document.querySelector('#mc .note') || {}).textContent, rv: document.querySelectorAll('#mc [data-rv]').length }));
      log(`    엔딩 도감: ${gal.h2} · ${gal.n} · 다시 보기 버튼 ${gal.rv}개`); await shot(`story${label}-gallery`);
      await clickSel('#mc #mX', '도감 닫기'); await sleep(150); const back = await ev(() => !!document.querySelector('#mc #mGal')); if (!back) warn('도감을 닫아도 엔딩 창으로 돌아오지 않음');
      await clickSel('#mc #mHome', '처음 화면'); await sleep(200); const tg = await ev(() => !!document.querySelector('#tGal') && !document.querySelector('#tCont')); log(`    제목: 엔딩 도감 버튼 있고 이어하기 없음 = ${tg}`);
      await shot(`story${label}-title`); await saveState(`state-story${plan === 'B' ? 'B' : ''}.json`);
      return { res, end: key, ends: m.ends };
    }
    return { res, end: null };
  }
}

/* ---------- (3) 자유 모드 ---------- */
async function runSand(days = 30) {
  stage = '자유 모드'; PM = 'rich'; await loadState(fs.existsSync(path.join(out, 'state-tut.json')) ? 'state-tut.json' : null);
  await clickSel('#tSand', '자유 모드'); await sleep(200); if (await ev(() => !document.querySelector('#modal').hidden && !!document.querySelector('#mc #mYes'))) await clickSel('#mc #mYes', '새로 시작');
  const t0 = Date.now(), d0 = ffDays, seen = new Set(); let didSky = false, mid = false;
  const { r, s } = await play(async s => {
    if (!s.g) return null; s.g.act.forEach(e => seen.add(e.t));
    if (!didSky && s.g.day > 4 && !s.modal && !s.sheet) { didSky = true; // 하늘을 눌러 재난 일으키기
      const sky = s.hit.objs.find(o => o.k === 'sky'); let ok = false;
      if (sky) for (const fx of [.5, .3, .7, .15, .85]) { const x = sky.x + sky.w * fx, y = sky.y + sky.h * .5; if (s.hit.objs.some(o => o.k !== 'sky' && x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)) continue; if (await tapXY(x, y, '하늘') === true) { ok = true; break; } }
      if (!ok || !await waitFor(() => UI.sheet === 'events', 1200)) warn('하늘을 눌러도 날씨 실험 시트가 안 열려요');
      else { await shot('sand-events'); await clickSel('#shB [data-e="pests"]', '해충 떼 일으키기'); await sleep(150); log(`    · 하늘 → 해충 떼 일으킴: 진행 중 = ${await ev(() => S.act.some(e => e.t === 'pests'))}`); await closeSheet(); } }
    if (!mid && s.g.day > 15) { mid = true; await shot('sand-mid'); }
    return s.g.day >= days ? 'ok' : null;
  }, { maxReal: 500 });
  const g = s.g || {};
  log(`${r === 'ok' ? '✔' : '✖'} 자유 모드 ${g.day ? g.day.toFixed(1) : '?'}일 — 수확 ${g.harvests} · 식량 ${g.food} · 🪙${g.fund | 0} · 품종 ${g.unl && g.unl.length} · 봉인 ${g.vault && Object.keys(g.vault.bk).length} · 교배 ${g.crosses} · 시듦 ${g.deaths} · 도전 ${g.fg}개 달성 · 겪은 재난: ${[...seen].join(',') || '없음'} · 실제 ${((Date.now() - t0) / 1000).toFixed(0)}초${ffNote(d0)}`);
  await shot('sand-end'); return { r, g, seen: [...seen] };
}

/* ---------- (4) 재현 시험 ---------- */
async function reproGa() {
  stage = '재현(가)'; PM = 'rich'; await loadState('state-tut.json');
  await clickSel('#tStory', '스토리'); await sleep(200); if (await ev(() => !document.querySelector('#modal').hidden && !!document.querySelector('#mc #mYes'))) await clickSel('#mc #mYes', '새로 시작');
  const a = await play(s => s.modal && /장 완료!/.test(s.mH2) ? 'done' : s.modal && /시간이 다 됐어요/.test(s.mH2) ? 'fail' : null, { plan: 'A', maxReal: 400 });
  if (a.r !== 'done') { await fail('1장 완료 창까지 가지 못함'); return false; }
  log(`  1장 완료 창이 뜸 (${a.s.g.day.toFixed(1)}일, 수확 ${a.s.g.harvests}). 4초 기다린 뒤 저장 확인`);
  await sleep(4200); const sv = await savedRun(); log('  저장된 run:', JSON.stringify(sv)); await shot('ga-1-done');
  await p.reload(); await sleep(600); const cont = await ev(() => (document.querySelector('#tCont') || {}).textContent || null); log('  새로고침 → 제목의 이어하기:', cont);
  if (!cont) { await fail('이어하기 버튼이 없음'); return false; }
  await clickSel('#tCont', '이어하기'); await sleep(400);
  const s1 = await snap(); log(`  이어하기 직후: ${s1.g.ch + 1}장 · ${s1.g.day.toFixed(1)}일 · 속도 ${s1.g.speed} · chDone ${s1.g.chDone} · 창 ${s1.modal ? s1.mH2 : '없음'} · 목표 ${gsTxt(s1.g)}`);
  let ok = true; if (s1.g.speed === 0 && !s1.modal) { warn('이어하기 뒤 속도가 ⏸(0)'); ok = false; }
  const d1 = s1.g.day; await sleep(2500); const s2 = await snap(); const runs = s2.modal || s2.g.day > d1 + .1;
  log(`  2.5초 뒤: ${s2.g.day.toFixed(1)}일(${runs ? '시간이 흐름' : '멈춰 있음'}) · 창 ${s2.modal ? s2.mH2 : '없음'}`); if (!runs) { warn('이어하기 뒤 시간이 흐르지 않음'); ok = false; }
  const b = await play(s => s.modal && /장 완료!/.test(s.mH2) ? 'done' : s.modal && /시간이 다 됐어요/.test(s.mH2) ? 'fail' : null, { plan: 'A', maxReal: 240 });
  log(`  다시 진행 → ${b.r === 'done' ? `'${b.s.mH2}' 창이 다시 뜸` : '완료 창이 안 뜸: ' + b.r} (${b.s.g.day.toFixed(1)}일)`); await shot('ga-2-again');
  if (b.r !== 'done') ok = false;
  else { await clickSel('#mc #mOk', '이야기 계속'); const c = await play(s => s.g && s.g.ch === 1 && s.modal && s.mIds.includes('mGo') ? 'ch2' : null, { plan: 'A', maxReal: 120 }); log(`  이야기 계속 → ${c.r === 'ch2' ? '2장 소개 창까지 감' : '2장으로 못 감'}`); if (c.r !== 'ch2') ok = false; }
  log(`${ok ? '✔' : '✖'} 재현 (가) ${ok ? '통과' : '문제 있음'}`); return ok;
}
async function waitRescue(tag, wipe) { // 씨앗·작물 0 → 도움 상자 → 열기 → 씨앗 확인
  if (wipe) { await closeSheet(); await ev(() => { const S = _dbg.S; for (const k in S.seeds) S.seeds[k] = 0; for (let i = 0; i < 12; i++) S.plots[i] = null; }); log(`  [${tag}] 시험용으로 S.seeds·plots 를 비움`); }
  const z = await ev(() => ({ seeds: Object.values(S.seeds).reduce((a, b) => a + b, 0), plots: S.plots.filter(p => p && !p.dead).length, crates: S.crates.length, crq: (S.crq || []).length }));
  log(`  [${tag}] 씨앗 ${z.seeds} · 작물 ${z.plots} · 대기 상자 ${z.crates} · 예정 상자 ${z.crq}`);
  let got = null, opened = 0, t0 = Date.now(), d0 = null;
  while (Date.now() - t0 < 40000) {
    const s = await snap(); if (d0 == null) d0 = s.g.day;
    if (s.modal) { if (s.mIds.includes('mOk') && /씨앗 4개/.test(await ev(() => document.querySelector('#mc').textContent))) { opened++; await shot(`na-${tag}-crate`); } await modalStep(s, 'A'); await sleep(120); continue; }
    if (s.tut) { await clickSel(s.tut.block ? '#tutNext' : '#tutSkip', '안내'); await sleep(100); continue; }
    if (s.sheet) { await closeSheet(); continue; }
    await ensureSpeed(s);
    const total = Object.values(s.g.seeds).reduce((a, b) => a + b, 0);
    if (total > 0 && opened) { got = { total, seeds: Object.fromEntries(Object.entries(s.g.seeds).filter(([k, v]) => v > 0)), day: s.g.day - d0, hint: s.g.hint.filter(h => h.startsWith('rescue')) }; break; }
    const crate = s.hit.objs.find(o => o.k === 'crate');
    if (s.g.crates.length && crate && s.g.crateLanded) { await tapRect(crate, '도움 상자'); await sleep(300); continue; }
    if (FAST) await ff(10); await sleep(200);
  }
  if (got) log(`  ✔ [${tag}] 도움 상자가 와서 열림 → 씨앗 ${JSON.stringify(got.seeds)} (기다린 게임 ${got.day.toFixed(2)}일, 안내 '${got.hint.join(',')}')`);
  else { const s = await snap(); warn(`[${tag}] 40초 안에 도움 상자로 씨앗을 얻지 못함 (대기 상자 ${s.g.crates.length}, 실행 중 ${s.g.running}, 속도 ${s.g.speed})`); await shot(`na-${tag}-fail`); }
  return !!got;
}
async function reproNa() {
  stage = '재현(나)'; let ok = true;
  // 1) 튜토리얼 1단계: 실제 조작으로 다 심고 뽑아 0 만들기
  await loadState(null); await clickSel('#tScn', '튜토리얼'); await clickSel('#mc [data-i="0"]', '1단계'); await clickSel('#mc #mGo', '시작'); await sleep(600);
  for (let k = 0; k < 30; k++) { const s = await snap(); if (!s.tut) break; if (s.tut.block) await clickSel('#tutNext', '안내 다음'); else { await clickSel('#tutSkip', '안내 끄기'); break; } await sleep(80); }
  await clickSel('#spd [data-s="0"]', '⏸'); // 심고 뽑는 동안 자라서 수확되지 않게 멈춤
  for (let k = 0; k < 14; k++) { const s = await snap(), ids = Object.keys(s.g.seeds).filter(id => s.g.seeds[id] > 0); if (!ids.length) break;
    const i = k % 4; await tapRect(s.hit.plots[i], `화분 ${i + 1}`); await waitFor(i => UI.sheet === 'zone' && UI.plot === i, 1200, i);
    await clickSel(`#shB [data-seed="${ids[0]}"]`, '씨앗'); await sleep(100); await clickSel('#bPull', '뽑기'); await sleep(100); await clickSel('#bPull', '정말 뽑기'); await sleep(100); await closeSheet(); }
  ok = await waitRescue('튜토리얼1·실제 조작', false) && ok;
  // 2) 스토리 5장·7장, 3) 자유 모드: 저장 상태를 불러 비움
  for (const n of [5, 7]) { const f = `state-ch${n}.json`; if (!fs.existsSync(path.join(out, f))) { warn(`${f} 가 없어 스토리 ${n}장 시험을 건너뜀(먼저 story 를 돌릴 것)`); ok = false; continue; }
    await loadState(f); await clickSel('#tCont', '이어하기'); await sleep(400);
    for (let k = 0; k < 60; k++) { const s = await snap(); if (!s.modal) break; await modalStep(s, 'A'); await sleep(90); }
    const s0 = await snap(); log(`  스토리 ${s0.g.ch + 1}장 시작 상태(선택 ${JSON.stringify(s0.g.flags)}, lockPk ${s0.g.lockPk})`);
    ok = await waitRescue(`스토리${n}장`, true) && ok; }
  await loadState(fs.existsSync(path.join(out, 'state-tut.json')) ? 'state-tut.json' : null); await clickSel('#tSand', '자유 모드'); await sleep(300);
  if (await ev(() => !document.querySelector('#modal').hidden && !!document.querySelector('#mc #mYes'))) { await clickSel('#mc #mYes', '새로 시작'); await sleep(300); }
  ok = await waitRescue('자유 모드', true) && ok;
  log(`${ok ? '✔' : '✖'} 재현 (나) ${ok ? '통과' : '문제 있음'}`); return ok;
}
async function reproDa() {
  stage = '재현(다)'; let ok = true; const chk = (c, m) => { log(`  ${c ? '✔' : '✖'} ${m}`); if (!c) { ok = false; warn(m); } };
  await loadState('state-tut.json'); await clickSel('#tSand', '자유 모드'); await sleep(300);
  await play(s => s.g && s.g.day > 1.2 ? 1 : null, { maxReal: 60 }); await sleep(3300); await closeSheet(); await clickSel('#bHome', '🏠'); await sleep(300);
  const sv0 = await savedRun(); log('  저장된 게임:', JSON.stringify(sv0), '· 이어하기:', await ev(() => (document.querySelector('#tCont') || {}).textContent)); await shot('da-title');
  const isAsk = () => ev(() => !document.querySelector('#modal').hidden && /하던 게임이 지워져요/.test((document.querySelector('#mc h2') || {}).textContent || ''));
  const same = async () => { const v = await savedRun(); return !!v && v.mode === sv0.mode && Math.abs(v.day - sv0.day) < .01; };
  // 취소
  await clickSel('#tStory', '스토리'); await sleep(200); chk(await isAsk(), "'스토리' → 확인 창이 뜸"); await shot('da-ask'); await clickSel('#mc #mNo', '취소'); await sleep(150);
  chk(await same() && await ev(() => UI.title && document.querySelector('#modal').hidden), "'스토리' 취소 → 저장 그대로, 제목 화면");
  await clickSel('#tSand', '자유 모드'); await sleep(200); chk(await isAsk(), "'자유 모드' → 확인 창이 뜸"); await clickSel('#mc #mNo', '취소'); await sleep(150);
  chk(await same() && await ev(() => UI.title), "'자유 모드' 취소 → 저장 그대로");
  await clickSel('#tScn', '튜토리얼'); await clickSel('#mc [data-i="0"]', '1단계'); await clickSel('#mc #mGo', '시작'); await sleep(200); chk(await isAsk(), "튜토리얼 '시작' → 확인 창이 뜸"); await clickSel('#mc #mNo', '취소'); await sleep(150);
  chk(await same() && await ev(() => UI.title && document.querySelector('#modal').hidden), "튜토리얼 '시작' 취소 → 저장 그대로, 제목 화면(창 닫힘)");
  // 새로 시작
  await clickSel('#tStory', '스토리'); await sleep(200); await clickSel('#mc #mYes', '새로 시작'); await sleep(400);
  let v = await savedRun(), s = await snap(); chk(s.g && s.g.mode === 'story' && s.g.day < .5 && v && v.mode === 'story', `'스토리' 새로 시작 → 새 스토리(${s.g && s.g.mode}, ${s.g && s.g.day.toFixed(1)}일, 저장 ${v && v.mode})`);
  await p.reload(); await sleep(500); chk(/스토리/.test(await ev(() => (document.querySelector('#tCont') || {}).textContent || '')), '새로고침 뒤 이어하기가 스토리로 바뀜');
  await clickSel('#tSand', '자유 모드'); await sleep(200); chk(await isAsk(), "'자유 모드' → 확인 창"); await clickSel('#mc #mYes', '새로 시작'); await sleep(400);
  v = await savedRun(); s = await snap(); chk(s.g && s.g.mode === 'sand' && s.g.day < .5 && v && v.mode === 'sand', `'자유 모드' 새로 시작 → 새 자유 모드(${s.g && s.g.mode}, ${s.g && s.g.day.toFixed(1)}일)`);
  await sleep(3300); await p.reload(); await sleep(500);
  await clickSel('#tScn', '튜토리얼'); await clickSel('#mc [data-i="0"]', '1단계'); await clickSel('#mc #mGo', '시작'); await sleep(200); chk(await isAsk(), "튜토리얼 '시작' → 확인 창"); await clickSel('#mc #mYes', '새로 시작'); await sleep(500);
  v = await savedRun(); s = await snap(); chk(s.g && s.g.mode === 'scn' && s.g.si === 0 && s.g.day < .5 && v && v.mode === 'scn', `튜토리얼 새로 시작 → 1단계 새 게임(${s.g && s.g.mode}, 저장 ${v && v.mode})`);
  log(`${ok ? '✔' : '✖'} 재현 (다) ${ok ? '통과' : '문제 있음'}`); return ok;
}

/* ---------- 실행 ---------- */
(async () => {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1, hasTouch: true, isMobile: false });
  p = await ctx.newPage();
  p.on('pageerror', e => { errs.push(`[${stage}] pageerror: ${e.message}`); log('  !! pageerror', e.message); });
  p.on('console', m => { if (m.type() === 'error') { errs.push(`[${stage}] console.error: ${m.text()}`); } });
  log(`최후의 저장고 자동 플레이 · ${VW}×${VH} · 방식 ${MODE}${FAST ? ' · fast(시간 앞당김 켬)' : ' · 실제 시간(⏩)'}`);
  const todo = MODE === 'full' ? ['tut', 'story', 'story2', 'sand', 'ga', 'na', 'da'] : MODE === 'repro' ? ['ga', 'na', 'da'] : [MODE];
  try {
    for (const m of todo) {
      let mm;
      if (m === 'tut') await runTut(1, 5);
      else if ((mm = /^tut(\d)$/.exec(m))) await runTut(+mm[1], +mm[1]);
      else if (m === 'story') await runStory('A', '');
      else if (m === 'story2') await runStory('B', '(B)');
      else if ((mm = /^ch(\d)(b?)$/.exec(m))) await runStory(mm[2] ? 'B' : 'A', mm[2] ? '(B)' : '', mm[1] + (mm[2] || ''));
      else if (m === 'sand') await runSand(30);
      else if (m === 'ga') await reproGa();
      else if (m === 'na') await reproNa();
      else if (m === 'da') await reproDa();
      else { console.log('모르는 방식:', m); }
    }
  } catch (e) { fails.push(`${stage}: ${e.message}`); log('✖ 오류:', e.message); try { await shot('fail-exception'); } catch (_) { } }
  console.log(`\n== 경고 ${warns.length}종 ==`); warns.forEach(w => console.log(` - ${w.k}${w.n > 1 ? ` (×${w.n})` : ''}`));
  console.log(`== 막힘 ${fails.length} ==`); fails.forEach(f => console.log(' - ' + f));
  console.log(`== pageerror·console.error ${errs.length} ==`); [...new Set(errs)].forEach(e => console.log(' - ' + e));
  if (FAST) console.log(`== 시간을 앞당긴 양: 모두 ${ffDays.toFixed(1)}일 (_dbg.sim) ==`);
  await browser.close(); process.exit(fails.length || errs.length ? 1 : 0);
})();
