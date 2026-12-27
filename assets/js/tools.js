/* =====================================================================
 *  V-Lab 계산기와 부록 패널 — 계산기 · 단위 환산 · 부록(과목별 자료, 화학 계산기)
 *  '계산기와 부록' 버튼([data-tools-toggle])으로 열고 닫습니다. 홈에서는 오른쪽에서 덮으며 열리고,
 *  실험 화면에서는 오른쪽에 붙어 실험을 가리지 않습니다(휴대폰은 아래에서 올라옴). 모양은 site.css.
 *  자료는 data/reference/*.js (window.VLAB_REF) 에서 읽습니다.
 * ===================================================================== */
(function () {
  "use strict";
  const REF = window.VLAB_REF || {};
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SUP = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];
  const sup = n => String(n).split("").map(d => SUP[+d]).join("");
  const fmt = x => {
    if (!isFinite(x)) return "—";
    if (x === 0) return "0";
    const a = Math.abs(x);
    if (a >= 1e7 || a < 1e-4) return x.toExponential(4).replace(/\.?0+e/, "e");
    return String(+x.toPrecision(7));
  };

  /* ================================================================
   * 원소 자료 (전자 배치 생성, 주기율표 위치)
   * ================================================================ */
  const ELEMENTS = (REF.elements || []).map(e => ({ z: e[0], sym: e[1], name: e[2], mass: e[3], en: e[4], ie: e[5] }));
  const ORDER = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p", "5s", "4d", "5p", "6s", "4f", "5d", "6p", "7s", "5f", "6d", "7p"];
  const CAP = { s: 2, p: 6, d: 10, f: 14 };
  const NOBLE = [2, 10, 18, 36, 54, 86];
  function fill(Z) { let rem = Z; const parts = []; for (const o of ORDER) { if (!rem) break; const n = Math.min(CAP[o[1]], rem); parts.push([o, n]); rem -= n; } return parts; }
  function econfig(Z) {
    if (REF.ecExceptions && REF.ecExceptions[Z]) return REF.ecExceptions[Z];
    const parts = fill(Z);
    const core = [...NOBLE].reverse().find(n => n < Z);
    const coreParts = core ? fill(core).length : 0;
    const L = { s: 0, p: 1, d: 2, f: 3 };
    const body = parts.slice(coreParts).sort((a, b) => (+a[0][0] - +b[0][0]) || (L[a[0][1]] - L[b[0][1]])).map(([o, n]) => o + sup(n)).join(" ");   // 표기는 주양자수 순
    return (core ? `[${ELEMENTS[core - 1].sym}] ` : "") + (body || parts.map(([o, n]) => o + sup(n)).join(" "));
  }
  function position(Z) {                                   // [주기, 족] (란타넘족·악티늄족은 별도 줄)
    const periods = [[1, 2], [3, 10], [11, 18], [19, 36], [37, 54], [55, 86], [87, 118]];
    const p = periods.findIndex(([a, b]) => Z >= a && Z <= b) + 1;
    const start = periods[p - 1][0];
    if (p === 1) return [1, Z === 1 ? 1 : 18];
    if (p <= 3) { const i = Z - start; return [p, i < 2 ? i + 1 : i + 11]; }
    if (p <= 5) return [p, Z - start + 1];
    const i = Z - start;                                    // 6, 7 주기
    if (i < 2) return [p, i + 1];
    if (i < 17) return [p === 6 ? "L" : "A", i - 1];        // f-블록: 열 index 1..15
    return [p, i - 14];
  }
  const block = Z => { const [p, g] = position(Z); if (p === "L" || p === "A") return "f"; if (g <= 2 || Z === 2) return "s"; if (g >= 13) return "p"; return "d"; };

  /* ================================================================
   * 단위 환산
   * ================================================================ */
  const CONV = {
    "압력": { atm: 1, mmHg: 1 / 760, kPa: 1 / 101.325, hPa: 1 / 1013.25, bar: 1 / 1.01325, Pa: 1 / 101325, psi: 1 / 14.6959 },
    "온도": "temp",
    "에너지": { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, eV: 1.602176634e-19, kWh: 3.6e6 },
    "몰당 에너지": { "kJ/mol": 1, "kcal/mol": 4.184, "J/mol": 0.001, "eV/입자": 96.485 },
    "부피": { L: 1, mL: 0.001, "m³": 1000, "cm³": 0.001, "dm³": 1, "μL": 1e-6 },
    "질량": { g: 1, kg: 1000, mg: 0.001, "μg": 1e-6, "u (원자 질량 단위)": 1.66053907e-24, lb: 453.592 },
    "길이": { m: 1, km: 1000, cm: 0.01, mm: 0.001, "μm": 1e-6, nm: 1e-9, "Å": 1e-10, pm: 1e-12 },
    "시간": { s: 1, min: 60, h: 3600, "일": 86400, "년": 3.156e7 },
    "속력": { "m/s": 1, "km/h": 1 / 3.6, "cm/s": 0.01, "km/s": 1000 },
    "힘": { N: 1, kN: 1000, dyn: 1e-5, kgf: 9.80665 },
    "농도": { "mol/L (M)": 1, "mmol/L": 1e-3, "μmol/L": 1e-6, "mol/m³": 1e-3 },
    "진동수·파장": "wave"
  };
  const SWAP = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 20l-3-3M8 20l3-3M16 20V4M16 4l-3 3M16 4l3 3"/></svg>';
  let convCat = Object.keys(CONV)[0];
  function renderConvert(body) {
    const unitsOf = cat => { const def = CONV[cat]; return def === "temp" ? ["°C", "K", "°F"] : def === "wave" ? ["진동수 f (Hz)", "파장 λ (m)", "파장 λ (nm)", "광자 에너지 E (eV)"] : Object.keys(def); };
    body.innerHTML = `<div class="tl-chips" id="tlCat" role="group" aria-label="환산할 종류">${Object.keys(CONV).map(c => `<button type="button" data-c="${esc(c)}" aria-pressed="${c === convCat}">${esc(c)}</button>`).join("")}</div>
      <div class="tl-conv"><input id="tlVal" type="text" inputmode="decimal" value="1" autocomplete="off" aria-label="바꿀 값"><select id="tlFrom" aria-label="바꿀 단위"></select></div>
      <div class="tl-mid"><button type="button" id="tlSwap" aria-label="두 단위 서로 바꾸기">${SWAP}</button><span>는 아래와 같습니다</span></div>
      <div class="tl-conv"><output id="tlOut"></output><select id="tlTo" aria-label="바뀐 단위"></select></div>
      <p class="tl-sub" id="tlAllHd">다른 단위로는</p><div class="tl-all" id="tlAll"></div>`;
    const $ = id => body.querySelector("#" + id);
    function convert(cat, from, to, v) {
      const def = CONV[cat];
      if (def === "temp") { const K = from === 0 ? v + 273.15 : from === 1 ? v : (v - 32) * 5 / 9 + 273.15; return to === 0 ? K - 273.15 : to === 1 ? K : (K - 273.15) * 9 / 5 + 32; }
      if (def === "wave") { const h = 6.62607015e-34, c = 2.99792458e8, eV = 1.602176634e-19; const f = from === 0 ? v : from === 1 ? c / v : from === 2 ? c / (v * 1e-9) : v * eV / h; return to === 0 ? f : to === 1 ? c / f : to === 2 ? c / f * 1e9 : h * f / eV; }
      const k = Object.values(def); return v * k[from] / k[to];
    }
    const calc = () => {
      const us = unitsOf(convCat), a = $("tlFrom").selectedIndex, b = $("tlTo").selectedIndex, v = parseFloat($("tlVal").value.replace(/,/g, "")), bad = isNaN(v);
      $("tlOut").textContent = bad ? "숫자를 입력하세요" : fmt(convert(convCat, a, b, v)); $("tlOut").classList.toggle("ph", bad);
      const rest = bad ? [] : us.map((u, i) => i === a || i === b ? "" : `<div><span>${esc(u)}</span><b>${fmt(convert(convCat, a, i, v))}</b></div>`).filter(Boolean);
      $("tlAll").innerHTML = rest.join(""); $("tlAllHd").classList.toggle("tl-hide", !rest.length);
    };
    const fill = () => { const us = unitsOf(convCat); $("tlFrom").innerHTML = $("tlTo").innerHTML = us.map(u => `<option>${esc(u)}</option>`).join(""); $("tlTo").selectedIndex = Math.min(1, us.length - 1); calc(); };
    $("tlCat").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (!b) return; convCat = b.dataset.c; $("tlCat").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); fill(); });
    ["tlVal", "tlFrom", "tlTo"].forEach(id => $(id).addEventListener("input", calc));
    $("tlSwap").addEventListener("click", () => { const a = $("tlFrom").selectedIndex; $("tlFrom").selectedIndex = $("tlTo").selectedIndex; $("tlTo").selectedIndex = a; calc(); });
    fill();
  }

  /* ================================================================
   * 계산기: 수식 파서 (안전, eval 사용 안 함)
   * ================================================================ */
  let angleDeg = true;
  const CONSTS = { pi: Math.PI, π: Math.PI, e: Math.E, R: 8.314462618, Ratm: 0.0820574, NA: 6.02214076e23, k: 1.380649e-23, h: 6.62607015e-34, c: 2.99792458e8, F: 96485.33212, g: 9.80665, qe: 1.602176634e-19, Kw: 1e-14 };
  const FUNCS = {
    sin: x => Math.sin(angleDeg ? x * Math.PI / 180 : x), cos: x => Math.cos(angleDeg ? x * Math.PI / 180 : x), tan: x => Math.tan(angleDeg ? x * Math.PI / 180 : x),
    asin: x => angleDeg ? Math.asin(x) * 180 / Math.PI : Math.asin(x), acos: x => angleDeg ? Math.acos(x) * 180 / Math.PI : Math.acos(x), atan: x => angleDeg ? Math.atan(x) * 180 / Math.PI : Math.atan(x),
    log: Math.log10, ln: Math.log, log2: Math.log2, exp: Math.exp, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, fact: n => { if (n < 0 || n !== Math.floor(n) || n > 170) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
  };
  function evaluate(src) {
    const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\^/g, "^").replace(/√/g, "sqrt").replace(/π/g, "pi");
    let i = 0;
    const peek = () => s[i], skip = () => { while (s[i] === " ") i++; };
    function number() { skip(); const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); }
    function ident() { const m = /^[A-Za-zπ][A-Za-z0-9]*/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return m[0]; }
    function primary() {
      skip(); const ch = peek();
      if (ch === "(") { i++; const v = expr(); skip(); if (peek() !== ")") throw 0; i++; return v; }
      if (ch === "-") { i++; return -unary(); }
      if (ch === "+") { i++; return unary(); }
      if (/[0-9.]/.test(ch)) return number();
      if (/[A-Za-zπ]/.test(ch)) {
        const id = ident(); skip();
        if (FUNCS[id]) { if (peek() !== "(") throw 0; i++; const v = expr(); skip(); if (peek() !== ")") throw 0; i++; return FUNCS[id](v); }
        if (id in CONSTS) return CONSTS[id];
        throw 0;
      }
      throw 0;
    }
    function postfix() { let v = primary(); skip(); while (peek() === "!") { i++; v = FUNCS.fact(v); skip(); } return v; }
    function unary() { skip(); if (peek() === "-") { i++; return -unary(); } return power(); }
    function power() { const b = postfix(); skip(); if (peek() === "^") { i++; return Math.pow(b, unary()); } return b; }
    function term() { let v = unary(); for (;;) { skip(); const ch = peek(); if (ch === "*") { i++; v *= unary(); } else if (ch === "/") { i++; v /= unary(); } else if (ch === "%") { i++; v %= unary(); } else return v; } }
    function expr() { let v = term(); for (;;) { skip(); const ch = peek(); if (ch === "+") { i++; v += term(); } else if (ch === "-") { i++; v -= term(); } else return v; } }
    const v = expr(); skip(); if (i < s.length) throw 0; return v;
  }

  /* 화학식 → 몰질량 (원소 기호·괄호·수화물 '·' 지원) */
  const MASS = Object.fromEntries(ELEMENTS.map(e => [e.sym, typeof e.mass === "number" ? e.mass : parseFloat(String(e.mass).replace(/[\[\]]/g, ""))]));
  function molarMass(formula) {
    const f = formula.replace(/[₀-₉]/g, d => "₀₁₂₃₄₅₆₇₈₉".indexOf(d)).replace(/\s+/g, "");
    const parts = f.split(/[·.•]/);
    let total = 0;
    for (const part of parts) {
      const m = /^(\d*)(.*)$/.exec(part); const mult = m[1] ? +m[1] : 1;
      total += mult * parsePart(m[2]);
    }
    return total;
    function parsePart(str) {
      let i = 0;
      function group() {
        let sum = 0;
        while (i < str.length) {
          const ch = str[i];
          if (ch === "(" || ch === "[") { i++; const inner = group(); const n = num(); sum += inner * n; }
          else if (ch === ")" || ch === "]") { i++; return sum; }
          else { const m = /^[A-Z][a-z]?/.exec(str.slice(i)); if (!m || !(m[0] in MASS)) throw new Error("알 수 없는 원소: " + (m ? m[0] : ch)); i += m[0].length; sum += MASS[m[0]] * num(); }
        }
        return sum;
      }
      function num() { const m = /^\d+/.exec(str.slice(i)); if (!m) return 1; i += m[0].length; return +m[0]; }
      const v = group(); if (i < str.length) throw new Error("괄호 오류"); return v;
    }
  }

  /* 공학용 계산기: 키패드 + 식 입력. Ans 는 직전 결과 */
  let lastAns = 0, shift = false, justEvaluated = false;
  const KEYS = [
    ["SHIFT", "shift", ""], ["DEG", "deg", ""], ["(", "(", ""], [")", ")", ""], ["DEL", "del", ""], ["AC", "ac", ""],
    ["sin", "sin(", "sin⁻¹"], ["cos", "cos(", "cos⁻¹"], ["tan", "tan(", "tan⁻¹"], ["log", "log(", "10ˣ"], ["ln", "ln(", "eˣ"], ["xʸ", "^", ""],
    ["√", "sqrt(", "∛"], ["x²", "^2", "x³"], ["x⁻¹", "^-1", ""], ["π", "π", ""], ["e", "e", ""], ["n!", "!", ""],
    ["7", "7", ""], ["8", "8", ""], ["9", "9", ""], ["÷", "/", ""], ["EXP", "exp10", ""], ["Ans", "Ans", ""],
    ["4", "4", ""], ["5", "5", ""], ["6", "6", ""], ["×", "*", ""], ["%", "/100", ""], ["R", "8.314", ""],
    ["1", "1", ""], ["2", "2", ""], ["3", "3", ""], ["−", "-", ""], ["Nₐ", "6.022e23", ""], ["k", "1.381e-23", ""],
    ["0", "0", ""], [".", ".", ""], ["±", "neg", ""], ["+", "+", ""], ["h", "6.626e-34", ""], ["=", "eq", ""]
  ];
  const SHIFT_INS = { "sin(": "asin(", "cos(": "acos(", "tan(": "atan(", "log(": "10^", "ln(": "exp(", "sqrt(": "cbrt(", "^2": "^3" };
  function renderCalc(body) {
    body.innerHTML = `
      <div class="tl-calc">
        <div class="tl-disp"><input class="tl-expr" id="tlExpr" inputmode="none" placeholder="식을 입력하세요" aria-label="계산식" autocomplete="off" spellcheck="false">
        <div class="tl-result" id="tlRes" aria-live="polite"><span class="tl-ans">Ans = ${fmt(lastAns)}</span></div>
        </div><div class="tl-pad" id="tlPad">${KEYS.map(([lab, k, sl]) => `<button type="button" data-k="${esc(k)}" data-l="${esc(lab)}" data-s="${esc(sl)}" class="${/^[0-9.]$/.test(lab) ? "num" : ""} ${k === "eq" ? "eq" : ""} ${k === "ac" || k === "del" ? "clr" : ""} ${["8.314", "6.022e23", "1.381e-23", "6.626e-34"].includes(k) ? "const" : ""}">${esc(lab)}</button>`).join("")}</div>
        <div class="tl-hint" style="margin-top:8px">SHIFT: 역삼각함수·10ˣ·eˣ·∛·x³ · DEG/RAD: 각도 단위 · EXP: ×10ˣ (예 1.8 EXP −5) · 상수 R = 8.314, Nₐ, k, h · 입력줄에 직접 타이핑해도 됩니다 (예: -log(1.8e-5))</div>
        <div class="tl-hist" id="tlHist"></div>
      </div>`;
    const $ = id => body.querySelector("#" + id);
    const expr = $("tlExpr"), res = $("tlRes"), hist = $("tlHist"), pad = $("tlPad");
    const paintShift = () => { pad.querySelectorAll("button").forEach(b => { if (b.dataset.s) b.textContent = shift ? b.dataset.s : b.dataset.l; }); pad.querySelector('[data-k="shift"]').classList.toggle("on", shift); pad.querySelector('[data-k="deg"]').textContent = angleDeg ? "DEG" : "RAD"; };
    const insert = t => { const st = expr.selectionStart ?? expr.value.length, en = expr.selectionEnd ?? st; expr.value = expr.value.slice(0, st) + t + expr.value.slice(en); expr.focus(); expr.selectionStart = expr.selectionEnd = st + t.length; };
    const run = () => {
      const src = expr.value.trim(); if (!src) return;
      try { CONSTS.Ans = lastAns; const v = evaluate(src); lastAns = v; res.innerHTML = `${fmt(v)}<span class="tl-ans">Ans</span>`; res.classList.remove("err"); justEvaluated = true;
        const d = document.createElement("button"); d.type = "button"; d.setAttribute("aria-label", `${src} = ${fmt(v)} 다시 쓰기`); d.innerHTML = `<span>${esc(src)}</span><b>${fmt(v)}</b>`; d.addEventListener("click", () => { expr.value = src; expr.focus(); }); hist.prepend(d); while (hist.children.length > 8) hist.lastChild.remove();
      } catch (e) { res.textContent = "식을 다시 확인해 주세요"; res.classList.add("err"); }
    };
    const press = k0 => {
      let k = k0;
      if (k === "shift") { shift = !shift; paintShift(); return; }
      if (k === "deg") { angleDeg = !angleDeg; paintShift(); return; }
      if (k === "ac") { expr.value = ""; res.innerHTML = `<span class="tl-ans">Ans = ${fmt(lastAns)}</span>`; res.classList.remove("err"); justEvaluated = false; expr.focus(); return; }
      if (k === "del") { const st = expr.selectionStart ?? expr.value.length; if (st > 0) { expr.value = expr.value.slice(0, st - 1) + expr.value.slice(st); expr.focus(); expr.selectionStart = expr.selectionEnd = st - 1; } return; }
      if (k === "eq") { run(); return; }
      if (k === "neg") { expr.value = expr.value.startsWith("-") ? expr.value.slice(1) : "-" + expr.value; expr.focus(); return; }
      if (k === "exp10") k = "e";
      if (shift && SHIFT_INS[k]) { k = SHIFT_INS[k]; shift = false; paintShift(); }
      if (justEvaluated) { justEvaluated = false; if (/^[+\-*/^!]|^\/100/.test(k)) expr.value = "Ans"; else expr.value = ""; }
      insert(k);
    };
    const flash = k => { const b = pad.querySelector(`[data-k="${CSS.escape(k)}"]`); if (!b) return; b.classList.add("press"); setTimeout(() => b.classList.remove("press"), 130); };
    pad.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; press(b.dataset.k); });
    /* 물리 키보드 ↔ 화면 키패드 연동: 숫자·연산자·Enter·Backspace 는 키패드 버튼을 누른 것과 같게 처리 */
    const KEYMAP = { Enter: "eq", "=": "eq", Backspace: "del", Delete: "ac", "*": "*", "/": "/", "+": "+", "-": "-", "^": "^", "!": "!", "%": "/100", "(": "(", ")": ")", ".": ".", ",": "." };
    const onKey = e => {
      if (!pad.isConnected) { document.removeEventListener("keydown", onKey); return; }
      if (!pad.closest(".tools").classList.contains("open")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const t = e.target; if (t !== expr && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if ((e.key === "Enter" || e.key === " ") && t.closest && t.closest("button, a, select, summary, [role=button]")) return;      /* 버튼·링크 위의 Enter·Space 는 그 버튼의 것 */
      let k = /^[0-9]$/.test(e.key) ? e.key : KEYMAP[e.key];
      if (!k) { if (t !== expr && e.key.length === 1) { expr.focus(); } return; }
      e.preventDefault(); flash(k); press(k);
    };
    document.addEventListener("keydown", onKey);
    expr.addEventListener("input", () => { justEvaluated = false; });
    paintShift(); if (open) expr.focus();
  }

  /* 화학 계산기 (화학 자료 탭 상단) */
  function renderChemCalc() {
    /* 칸 이름은 칸 위에 고정해 둔다(값을 넣어도 어느 칸인지 보이게). 숫자 칸은 숫자 자판, 지수(1e-7)를 쓰는 칸과 화학식 칸은 글자 자판 */
    const fld = (id, label, ph, text) => `<label class="tl-f"><span>${label}</span><input id="${id}"${ph ? ` placeholder="${ph}"` : ""} autocomplete="off" ${text ? 'autocapitalize="off" autocorrect="off" spellcheck="false"' : 'inputmode="decimal"'}></label>`;
    const out = id => `<div class="tl-out" id="${id}" aria-live="polite"></div>`;
    return `<details class="tl-chem"><summary>화학 계산기</summary>
      <div class="tl-mini">
        <div class="tl-card"><b>몰질량</b><div class="tl-row">${fld("mmF", "화학식", "예: Ca(OH)2, CuSO4·5H2O", 1)}<button type="button" class="tl-go" id="mmGo" aria-label="몰질량 계산">=</button></div>${out("mmOut")}</div>
        <div class="tl-card"><b>pH ↔ [H⁺]</b><div class="tl-row">${fld("phIn", "pH")}<span aria-hidden="true">⇄</span>${fld("hIn", "[H⁺] (M)", "예: 1e-7", 1)}</div>${out("phOut")}</div>
        <div class="tl-card"><b>몰 수 n = m / M</b><div class="tl-row">${fld("nM", "질량 (g)")}${fld("nMM", "몰질량 (g/mol)")}</div>${out("nOut")}</div>
        <div class="tl-card"><b>이상 기체 PV = nRT</b><span class="tl-hint">세 값을 넣으면 나머지를 구합니다</span><div class="tl-row">${fld("gP", "P (atm)")}${fld("gV", "V (L)")}${fld("gN", "n (mol)")}${fld("gT", "T (K)")}</div>${out("gOut")}</div>
        <div class="tl-card"><b>희석 M₁V₁ = M₂V₂</b><span class="tl-hint">세 값을 넣으면 나머지를 구합니다</span><div class="tl-row">${fld("dM1", "M₁")}${fld("dV1", "V₁")}${fld("dM2", "M₂")}${fld("dV2", "V₂")}</div>${out("dOut")}</div>
        <div class="tl-card"><b>농도 환산 (몰 농도 · 몰랄 농도 · 질량 %)</b><span class="tl-hint">용질 몰질량과 용액 밀도를 넣고, 셋 중 하나를 입력</span><div class="tl-row">${fld("cMM", "몰질량 (g/mol)")}${fld("cD", "밀도 (g/mL)")}</div><div class="tl-row">${fld("cM", "M (mol/L)")}${fld("cm", "m (mol/kg)")}${fld("cW", "질량 %")}</div>${out("cOut")}</div>
      </div></details>`;
  }
  function bindChemCalc(body) {
    const $ = id => body.querySelector("#" + id); if (!$("mmF")) return;
    const num = id => { const v = parseFloat($(id).value); return isNaN(v) ? null : v; };
    const mm = () => { try { const v = molarMass($("mmF").value.trim()); $("mmOut").textContent = $("mmF").value.trim() ? `${fmt(v)} g/mol` : ""; } catch (e) { $("mmOut").textContent = e.message || "화학식을 확인하세요"; } };
    $("mmGo").addEventListener("click", mm); $("mmF").addEventListener("keydown", e => { if (e.key === "Enter") mm(); });
    $("phIn").addEventListener("input", () => { const p = num("phIn"); $("hIn").value = p == null ? "" : fmt(Math.pow(10, -p)); $("phOut").textContent = p == null ? "" : `pOH = ${fmt(14 - p)}, [OH⁻] = ${fmt(Math.pow(10, p - 14))} M (25 °C)`; });
    $("hIn").addEventListener("input", () => { const h = num("hIn"); $("phIn").value = h == null || h <= 0 ? "" : fmt(-Math.log10(h)); $("phOut").textContent = h == null || h <= 0 ? "" : `pH = ${fmt(-Math.log10(h))}, pOH = ${fmt(14 + Math.log10(h))}`; });
    const nCalc = () => { const m = num("nM"), M = num("nMM"); $("nOut").textContent = (m != null && M) ? `n = ${fmt(m / M)} mol = ${fmt(m / M * 6.02214076e23)} 개` : ""; };
    ["nM", "nMM"].forEach(id => $(id).addEventListener("input", nCalc));
    const gas = () => { const P = num("gP"), V = num("gV"), n = num("gN"), T = num("gT"), R = 0.0820574; const miss = [P, V, n, T].filter(x => x == null).length; if (miss !== 1) { $("gOut").textContent = miss === 0 ? `PV = ${fmt(P * V)}, nRT = ${fmt(n * R * T)}` : ""; return; }
      if (P == null) $("gOut").textContent = `P = nRT/V = ${fmt(n * R * T / V)} atm`; else if (V == null) $("gOut").textContent = `V = nRT/P = ${fmt(n * R * T / P)} L`; else if (n == null) $("gOut").textContent = `n = PV/RT = ${fmt(P * V / (R * T))} mol`; else $("gOut").textContent = `T = PV/nR = ${fmt(P * V / (n * R))} K = ${fmt(P * V / (n * R) - 273.15)} °C`; };
    ["gP", "gV", "gN", "gT"].forEach(id => $(id).addEventListener("input", gas));
    const dil = () => { const a = num("dM1"), b = num("dV1"), c = num("dM2"), d = num("dV2"); const miss = [a, b, c, d].filter(x => x == null).length; if (miss !== 1) { $("dOut").textContent = ""; return; }
      $("dOut").textContent = a == null ? `M₁ = ${fmt(c * d / b)}` : b == null ? `V₁ = ${fmt(c * d / a)}` : c == null ? `M₂ = ${fmt(a * b / d)}` : `V₂ = ${fmt(a * b / c)}`; };
    ["dM1", "dV1", "dM2", "dV2"].forEach(id => $(id).addEventListener("input", dil));
    const conc = src => () => { const MM = num("cMM"), D = num("cD"); if (!MM || !D) { $("cOut").textContent = "몰질량과 밀도를 먼저 입력하세요"; return; }
      let M, m, W; const v = num(src); if (v == null) { $("cOut").textContent = ""; return; }
      if (src === "cM") { M = v; const solute = M * MM, solvent = D * 1000 - solute; m = M / (solvent / 1000); W = solute / (D * 1000) * 100; }
      else if (src === "cm") { m = v; const solute = m * MM; W = solute / (1000 + solute) * 100; M = (W / 100) * D * 1000 / MM; }
      else { W = v; M = (W / 100) * D * 1000 / MM; m = (W / 100) / ((1 - W / 100) * MM / 1000); }
      if (src !== "cM") $("cM").value = fmt(M); if (src !== "cm") $("cm").value = fmt(m); if (src !== "cW") $("cW").value = fmt(W);
      $("cOut").textContent = `M = ${fmt(M)} mol/L · m = ${fmt(m)} mol/kg · ${fmt(W)} %  (용액 1 L = ${fmt(D * 1000)} g 기준)`; };
    ["cM", "cm", "cW"].forEach(id => $(id).addEventListener("input", conc(id)));
  }

  /* ================================================================
   * 부록 자료
   * ================================================================ */
  const CODON = { U: { U: ["Phe", "Phe", "Leu", "Leu"], C: ["Ser", "Ser", "Ser", "Ser"], A: ["Tyr", "Tyr", "종결", "종결"], G: ["Cys", "Cys", "종결", "Trp"] },
    C: { U: ["Leu", "Leu", "Leu", "Leu"], C: ["Pro", "Pro", "Pro", "Pro"], A: ["His", "His", "Gln", "Gln"], G: ["Arg", "Arg", "Arg", "Arg"] },
    A: { U: ["Ile", "Ile", "Ile", "Met(개시)"], C: ["Thr", "Thr", "Thr", "Thr"], A: ["Asn", "Asn", "Lys", "Lys"], G: ["Ser", "Ser", "Arg", "Arg"] },
    G: { U: ["Val", "Val", "Val", "Val"], C: ["Ala", "Ala", "Ala", "Ala"], A: ["Asp", "Asp", "Glu", "Glu"], G: ["Gly", "Gly", "Gly", "Gly"] } };

  /* 부록 탭: 과목 칩으로 고르고, 그 아래에 그 과목의 자료를 보여 준다. 실험 화면에서는 그 실험의 과목이 먼저 열린다 */
  function renderRefTab(body) {
    const keys = SUBJ_KEYS.filter(k => REF[k]);
    if (!keys.includes(refSubj)) refSubj = keys[0];
    body.innerHTML = `<div class="tl-chips eq" id="tlSubj" role="group" aria-label="부록 과목">${keys.map(k => `<button type="button" data-s="${k}" aria-pressed="${k === refSubj}">${esc(REF[k].name)}</button>`).join("")}</div><div id="tlRef"></div>`;
    const box = body.querySelector("#tlRef"), chips = body.querySelector("#tlSubj");
    chips.addEventListener("click", e => { const b = e.target.closest("[data-s]"); if (!b) return; refSubj = b.dataset.s; try { localStorage.setItem("vlab-tools-ref", refSubj); } catch (e) { }
      chips.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); renderRef(box, refSubj); });
    if (keys.length) renderRef(box, refSubj); else box.innerHTML = `<div class="tl-empty">자료가 아직 없습니다.</div>`;
    const on = chips.querySelector('[aria-pressed="true"]'); if (on && chips.offsetParent) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2;
  }
  function renderRef(body, key) {
    const data = REF[key];
    if (!data) { body.innerHTML = `<div class="tl-empty">자료가 아직 없습니다. data/reference/${esc(key)}.js 에 추가하면 여기에 표시됩니다.</div>`; return; }
    body.innerHTML = `<div class="tl-row"><input class="tl-search" id="tlQ" type="search" aria-label="${esc(data.name)} 자료 검색" autocomplete="off" placeholder="${esc(data.name)} 자료 검색 (예: 아세트산, Ksp, 비열)"></div>
      ${key === "chemistry" ? renderChemCalc() : ""}
      <div id="tlSecs">${data.sections.map((sec, i) => renderSection(sec, SEC_COLORS[i % SEC_COLORS.length])).join("")}</div>`;
    bindChemCalc(body);
    const q = body.querySelector("#tlQ");
    q.addEventListener("input", () => {
      const v = q.value.trim().toLowerCase();
      body.querySelectorAll("[data-sec]").forEach(sec => {
        let any = false, n = 0;
        sec.querySelectorAll("tr[data-row], li[data-row], .pt-el").forEach(r => { const hit = !v || r.textContent.toLowerCase().includes(v) || (r.dataset.key || "").toLowerCase().includes(v); r.classList.toggle("tl-hide", !hit && !r.classList.contains("pt-el")); r.classList.toggle("pt-dim", !!v && !hit && r.classList.contains("pt-el")); if (hit) { any = true; n++; } });
        sec.classList.toggle("tl-hide", !!v && !any);
        sec.open = !!v && any;                       // 검색 중에는 일치하는 항목만 펼침, 지우면 모두 접음
        const cnt = sec.querySelector(".tl-cnt"); if (cnt) cnt.textContent = v && any ? `${n}건` : "";
      });
    });
    bindPeriodic(body);
  }
  const SEC_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316", "#6366F1", "#84CC16", "#06B6D4", "#A855F7"];
  /* 공식 표기 (부록 '핵심 공식' 전용): \frac{a}{b} 분수, \sqrt{x} 제곱근, ^{..}·^x 위첨자, _{..}·_x 아래첨자.
     중괄호 없이 ^·_ 뒤에 오는 글자는 한 글자만 올리거나 내림. 나머지 글자는 그대로 표시 */
  function fmla(src) {
    const s = String(src); let i = 0;
    const group = () => { if (s[i] !== "{") return esc(s[i++] || ""); i++; const o = parse("}"); i++; return o; };
    function parse(end) {
      let o = "";
      while (i < s.length && s[i] !== end) {
        if (s.startsWith("\\frac", i)) { i += 5; const a = group(), b = group(); o += `<span class="fr"><span>${a}</span><span>${b}</span></span>`; }
        else if (s.startsWith("\\sqrt", i)) { i += 5; o += `<span class="sq"><svg viewBox="0 0 10 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0.5 14 L3 12.5 L6 23 L9.6 0.6"/></svg><span>${group()}</span></span>`; }
        else if (s[i] === "^" || s[i] === "_") { const t = s[i] === "^" ? "sup" : "sub"; i++; o += `<${t}>${group()}</${t}>`; }
        else o += esc(s[i++]);
      }
      return o;
    }
    return parse(null);
  }
  function renderSection(sec, color) {
    let inner = "";
    if (sec.type === "formula") inner = `<table class="tl-table tl-fx"><thead><tr>${sec.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${sec.rows.map(r => `<tr data-row><td>${esc(r[0])}</td><td>${[].concat(r[1]).map(l => `<div class="fx">${fmla(l)}</div>`).join("")}${r[2] ? `<div class="fx-note">${fmla(r[2])}</div>` : ""}</td></tr>`).join("")}</tbody></table>`;
    else if (sec.type === "table") inner = `<table class="tl-table tl-n${sec.cols.length}"><thead><tr>${sec.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${sec.rows.map(r => { const rowMulti = r.some((c, i) => i > 0 && String(c).length > 14 && String(c).includes(" / ")); return `<tr data-row>${r.map((c, i) => { c = String(c); const multi = rowMulti && i > 0 && c.includes(" / "); const cls = [(c.length > 12 || /[가-힣]/.test(c)) && !multi ? "wrap" : "", i > 0 && /[가-힣]/.test(c) ? "txt" : ""].filter(Boolean).join(" "); return `<td${cls ? ` class="${cls}"` : ""}>${(multi ? c.split(" / ").map(esc).join("<br>") : esc(c)).replace(/(\d) (?=[A-Za-z가-힣°%])/g, "$1\u00A0")}</td>`;   /* 숫자와 단위 사이에서는 줄을 바꾸지 않는다 */ }).join("")}</tr>`; }).join("")}</tbody></table>`;
    else if (sec.type === "list") inner = `<ul class="tl-list">${sec.rows.map(r => `<li data-row>${esc(r)}</li>`).join("")}</ul>`;
    else if (sec.type === "codon") inner = renderCodon();
    else if (sec.type === "periodic") inner = renderPeriodic();
    return `<details class="tl-sec" data-sec="${esc(sec.id)}" style="--sc:${color || "var(--accent)"}"><summary><i></i><span>${esc(sec.title)}</span><em class="tl-cnt"></em></summary><div class="tl-sec-body">${sec.note ? `<p class="tl-note">${esc(sec.note)}</p>` : ""}${inner}</div></details>`;
  }
  function renderCodon() {
    const B = ["U", "C", "A", "G"];
    return `<table class="tl-table tl-codon"><thead><tr><th>1st＼2nd</th>${B.map(b => `<th>${b}</th>`).join("")}<th>3rd</th></tr></thead><tbody>${B.map(b1 => `<tr data-row><th>${b1}</th>${B.map(b2 => `<td>${CODON[b1][b2].map((aa, i) => `<div class="${aa === "종결" ? "stop" : aa.startsWith("Met") ? "start" : ""}">${b1}${b2}${B[i]} <b>${aa}</b></div>`).join("")}</td>`).join("")}<td class="tl-3rd">U<br>C<br>A<br>G</td></tr>`).join("")}</tbody></table>`;
  }
  function renderPeriodic() {
    const cells = [];
    ELEMENTS.forEach(e => {
      const [p, g] = position(e.z);
      let row, col;
      if (p === "L") { row = 9; col = g + 2; } else if (p === "A") { row = 10; col = g + 2; } else { row = p; col = g; }
      cells.push(`<button type="button" class="pt-el pt-${block(e.z)}" style="grid-row:${row};grid-column:${col}" data-z="${e.z}" data-key="${esc(e.name)} ${esc(e.sym)} ${e.z}" aria-label="${esc(e.name)} ${esc(e.sym)}, 원자 번호 ${e.z}"><span>${e.z}</span>${esc(e.sym)}</button>`);
    });
    return `<div class="pt-detail" id="ptDetail" aria-live="polite">원소를 누르면 정보가 표시됩니다.</div><div class="pt-grid">${cells.join("")}</div>
      <div class="pt-legend"><span class="pt-s">s-블록</span><span class="pt-p">p-블록</span><span class="pt-d">d-블록 (전이)</span><span class="pt-f">f-블록 (란타넘·악티늄족)</span></div>`;
  }
  function bindPeriodic(body) {
    const detail = body.querySelector("#ptDetail"); if (!detail) return;
    body.querySelectorAll(".pt-el").forEach(b => b.addEventListener("click", () => {
      body.querySelectorAll(".pt-el.on").forEach(x => x.classList.remove("on")); b.classList.add("on");
      const e = ELEMENTS[+b.dataset.z - 1], [p, g] = position(e.z);
      const grp = p === "L" ? "란타넘족" : p === "A" ? "악티늄족" : `${g}족`;
      const per = p === "L" ? 6 : p === "A" ? 7 : p;
      detail.innerHTML = `<div class="pt-head"><b>${esc(e.sym)}</b><div><div class="pt-name">${esc(e.name)} <small>원자 번호 ${e.z}</small></div><div class="pt-sub">${per}주기 · ${grp} · ${block(e.z)}-블록</div></div></div>
        <dl><dt>원자량</dt><dd>${esc(e.mass)}</dd><dt>전기음성도</dt><dd>${e.en == null ? "—" : e.en}</dd><dt>이온화 에너지</dt><dd>${e.ie == null ? "—" : e.ie + " kJ/mol"}</dd><dt>전자 배치</dt><dd>${esc(econfig(e.z))}</dd><dt>원자가 전자</dt><dd>${valence(e.z)}</dd></dl>`;
    }));
  }
  function valence(Z) { const [p, g] = position(Z); if (Z === 2) return "2"; if (p === "L" || p === "A") return "—"; if (g <= 2) return String(g); if (g >= 13) return String(g - 10); return "—(전이 원소)"; }

  /* ================================================================
   * 패널 틀, 열고 닫기
   * ================================================================ */
  const TABS = [["calc", "계산기"], ["convert", "단위 환산"], ["ref", "부록"]];
  const SUBJ_KEYS = ["physics", "chemistry", "biology", "earth", "environment"];
  let open = false, current = "calc", refSubj = "chemistry";
  try {      /* 예전에는 과목마다 탭이 따로 있었다: 그때 저장된 값은 '부록' 탭의 그 과목으로 읽는다 */
    const t = localStorage.getItem("vlab-tools-tab"), r = localStorage.getItem("vlab-tools-ref");
    if (SUBJ_KEYS.includes(t)) { current = "ref"; refSubj = t; } else if (TABS.some(x => x[0] === t)) current = t;
    if (SUBJ_KEYS.includes(r)) refSubj = r;
  } catch (e) { }
  /* 실험 화면(컴퓨터)에서는 패널이 실험 위에 떠 있는 창이다. 위쪽을 잡고 끌어 옮기고, 옮긴 자리를 기억한다 */
  const floatMq = window.matchMedia("(min-width: 861px)");
  const floating = () => document.body.classList.contains("viewer") && floatMq.matches;
  let pos = null;
  try { const p = JSON.parse(localStorage.getItem("vlab-tools-pos")); if (p && isFinite(p.x) && isFinite(p.y)) pos = p; } catch (e) { }
  function place() {
    const el = document.getElementById("tools"); if (!el) return;
    const g = el.querySelector(".tools-grab"), f = floating();      /* 손잡이는 떠 있는 창일 때만 누를 수 있는 것으로 알린다 */
    if (f) { g.tabIndex = 0; g.setAttribute("role", "button"); g.setAttribute("aria-label", "창 옮기기 (방향키)"); g.removeAttribute("aria-hidden"); }
    else { g.removeAttribute("tabindex"); g.removeAttribute("role"); g.removeAttribute("aria-label"); g.setAttribute("aria-hidden", "true"); }
    if (!f || !pos) { el.style.left = el.style.top = el.style.right = ""; return; }
    const bar = document.querySelector(".top"), minY = (bar ? bar.offsetHeight : 0) + 8;
    const x = Math.max(8, Math.min(pos.x, window.innerWidth - el.offsetWidth - 8));
    const y = Math.max(minY, Math.min(pos.y, window.innerHeight - el.offsetHeight - 8));
    el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = "auto";
  }
  function bindDrag(el) {
    let d = null;
    const start = e => {
      if (!floating() || e.button > 0 || e.target.closest("button")) return;
      const r = el.getBoundingClientRect(); d = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      el.setPointerCapture(e.pointerId); el.classList.add("drag"); e.preventDefault();
    };
    const save = () => { try { localStorage.setItem("vlab-tools-pos", JSON.stringify(pos)); } catch (err) { } };
    const end = e => { if (!d || e.pointerId !== d.id) return; d = null; el.classList.remove("drag"); save(); };
    el.querySelector(".tools-grab").addEventListener("keydown", e => {
      const m = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (!m || !floating()) return;
      e.preventDefault(); const r = el.getBoundingClientRect(); pos = { x: r.left + m[0], y: r.top + m[1] }; place(); save();
    });
    el.querySelectorAll(".tools-grab, .tools-hd").forEach(h => h.addEventListener("pointerdown", start));
    el.addEventListener("pointermove", e => { if (d && e.pointerId === d.id) { pos = { x: e.clientX - d.dx, y: e.clientY - d.dy }; place(); } });
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    window.addEventListener("resize", place);
    place();
  }
  function build() {
    const wrap = document.createElement("div");
    wrap.innerHTML = `<div class="tools-backdrop" id="toolsBackdrop"></div>
      <aside class="tools" id="tools" aria-label="계산기와 부록" inert>
        <div class="tools-grab" aria-hidden="true"></div>
        <div class="tools-hd"><div class="tools-tabs" role="tablist" aria-label="계산기와 부록">${TABS.map(([k, n]) => `<button type="button" role="tab" id="toolsTab-${k}" aria-controls="toolsBody" data-t="${k}" aria-selected="${k === current}" tabindex="${k === current ? 0 : -1}" class="${k === current ? "on" : ""}">${n}</button>`).join("")}</div><button type="button" class="tools-close" id="toolsClose" aria-label="계산기와 부록 닫기"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        <div class="tools-body" id="toolsBody" role="tabpanel"></div>
      </aside>`;
    document.body.append(...wrap.children);
    document.getElementById("toolsBackdrop").addEventListener("click", () => setOpen(false));
    document.getElementById("toolsClose").addEventListener("click", () => setOpen(false));
    document.querySelectorAll(".tools-tabs button").forEach(b => b.addEventListener("click", () => show(b.dataset.t)));
    document.querySelector(".tools-tabs").addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return;
      e.preventDefault(); const i = TABS.findIndex(t => t[0] === current), k = TABS[(i + d + TABS.length) % TABS.length][0];
      show(k); document.getElementById("toolsTab-" + k).focus();
    });
    bindDrag(document.getElementById("tools"));
    window.addEventListener("keydown", e => { if (e.key === "Escape" && open && !document.querySelector("dialog[open]")) setOpen(false); });
    show(current);
  }
  function show(tab) {
    current = tab; try { localStorage.setItem("vlab-tools-tab", tab); } catch (e) { }
    document.querySelectorAll(".tools-tabs button").forEach(b => { b.classList.toggle("on", b.dataset.t === tab); b.setAttribute("aria-selected", b.dataset.t === tab); b.tabIndex = b.dataset.t === tab ? 0 : -1; });
    const body = document.getElementById("toolsBody"); body.scrollTop = 0; body.setAttribute("aria-labelledby", "toolsTab-" + tab);
    if (tab === "convert") renderConvert(body); else if (tab === "calc") renderCalc(body); else renderRefTab(body);
  }
  let opener = null;
  function setOpen(v) {
    const was = open, el = document.getElementById("tools"), act = document.activeElement;
    const inside = el.contains(act) || act === document.body;
    open = v;
    if (v && !was) opener = act && act.matches && act.matches("[data-tools-toggle]") ? act : null;
    el.classList.toggle("open", v); el.inert = !v;
    const app = document.querySelector(".app"); if (app) app.inert = v;      /* 홈에서는 패널이 화면을 덮으므로 열린 동안 뒤쪽을 잠근다 */
    document.getElementById("toolsBackdrop").classList.toggle("open", v);
    document.body.classList.toggle("tools-on", v);
    if (v) place();
    if (v && !was) { const tab = el.querySelector('.tools-tabs [aria-selected="true"]'); if (tab) tab.focus({ preventScroll: true }); }
    if (!v && was && inside) { const back = opener && opener.offsetParent ? opener : [...document.querySelectorAll("[data-tools-toggle]")].find(b => b.offsetParent); if (back) back.focus({ preventScroll: true }); }
    document.querySelectorAll("[data-tools-toggle]").forEach(b => { b.classList.toggle("on", v); b.setAttribute("aria-pressed", v); });
  }
  function setSubject(id) { if (!SUBJ_KEYS.includes(id)) return; refSubj = id; if (document.getElementById("tools") && current === "ref") show("ref"); }
  function init() {
    if (!document.getElementById("tools")) build();
    document.querySelectorAll("[data-tools-toggle]").forEach(b => { if (!b._bound) { b._bound = true; b.addEventListener("click", e => { e.stopPropagation(); setOpen(!open); }); } });
  }
  window.VLTools = { init, setSubject, open: () => setOpen(true), close: () => setOpen(false), molarMass, evaluate };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
