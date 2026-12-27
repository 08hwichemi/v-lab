/* =====================================================================
 *  V-Lab 공통 스크립트 — 등록부(data/labs.js) 읽기, 아이콘, 테마(밝게·어둡게), 최근 본 실험
 *  화면은 index.html(홈)과 lab.html(실험 화면)이 각자 그린다.
 * ===================================================================== */
(function () {
  "use strict";
  const D = window.VLAB || { site: {}, subjects: [], labs: [] };
  const SUBJ = Object.fromEntries(D.subjects.map(s => [s.id, s]));
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const ico = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    search: ico('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>'),
    calc: ico('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 7.5h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>'),
    clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    home: ico('<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>'),
    prev: ico('<path d="M15 6l-6 6 6 6"/>'), next: ico('<path d="M9 6l6 6-6 6"/>'),
    play: ico('<path d="M8 5.5v13l11-6.5z"/>'), pause: ico('<path d="M9 5v14M15 5v14"/>'),
    back: ico('<path d="M15 6l-6 6 6 6"/>'), down: ico('<path d="M6 9l6 6 6-6"/>'),
    close: ico('<path d="M6 6l12 12M18 6L6 18"/>'), check: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6h.01"/>'),
    full: ico('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    swap: ico('<path d="M8 4v16M8 20l-3-3M8 20l3-3M16 20V4M16 4l-3 3M16 4l3 3"/>'),
    sun: ico('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: ico('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>')
  };

  /* 카드 단위(item): 파일 하나에 실험이 여럿이면 실험마다 카드 하나 */
  function items(subject) {
    const out = [];
    D.labs.forEach((lab, order) => {
      if (subject && lab.subject !== subject) return;
      const exps = lab.experiments;
      if (exps && exps.length) {
        exps.forEach((e, i) => out.push({
          key: lab.id + ":" + i, lab, exp: i, title: e.title, summary: e.summary || lab.summary,
          thumb: e.thumb || null, unit: e.unit || lab.unit, grade: e.grade || lab.grade || [], subject: lab.subject,
          author: lab.author, tags: [...(lab.tags || []), ...(e.tags || [])], added: lab.added || "",
          pack: lab.title, featured: !!lab.featured, order
        }));
      } else {
        out.push({
          key: lab.id, lab, exp: null, title: lab.title, summary: lab.summary, thumb: lab.thumbnail || null,
          unit: lab.unit, grade: lab.grade || [], subject: lab.subject, author: lab.author, tags: lab.tags || [],
          added: lab.added || "", pack: "", featured: !!lab.featured, order
        });
      }
    });
    return out;
  }
  const url = it => "lab.html?id=" + encodeURIComponent(it.lab.id) + (it.exp != null ? "&exp=" + it.exp : "");
  const find = key => items().find(it => it.key === key);
  /* 최신순: 같은 날짜면 등록부 순서, 한 파일의 실험은 함께 */
  const latest = (a, b) => b.added.localeCompare(a.added) || a.order - b.order || (a.exp ?? 0) - (b.exp ?? 0);

  function match(it, q) {
    q = (q || "").trim().toLowerCase();
    if (!q) return true;
    const s = SUBJ[it.subject] || {};
    const hay = [it.title, it.summary, it.unit, it.author, it.pack, s.name, s.short, ...(it.tags || []), ...(it.grade || [])].join(" ").toLowerCase();
    return q.split(/\s+/).every(t => hay.includes(t));
  }

  /* 화면에 쓰는 글 다듬기 */
  const tidy = s => String(s || "").replace(/(\S)·(?=\S)/g, "$1\u2060·\u2060");      /* '탐험·복원'처럼 가운뎃점으로 이은 말이 점에서 줄이 갈리지 않게 */
  const first = s => { s = String(s || "").replace(/\s+/g, " ").trim(); const m = s.match(/^(.+?[다요]\.)(\s|$)/); return m ? m[1] : s; };      /* 소개의 첫 문장(카드용) */
  const unitShort = u => { const p = String(u || "").split(" · "); return p[p.length - 1]; };      /* '과목 · 단원' 에서 단원만 */
  const color = id => (SUBJ[id] || {}).color || "#6C675B";
  const meta = (it, isNew) => `<div class="meta" style="--c:${color(it.subject)}">${isNew ? '<span class="new">새 실험</span>' : ""}<span class="sj">${esc((SUBJ[it.subject] || {}).name || "")}</span><span class="gr">${esc((it.grade || []).join(", "))}</span></div>`;

  /* 테마: 기본은 미색, 버튼으로 어둡게 바꾸면 이 브라우저에 저장 */
  const theme = {
    dark: () => document.documentElement.getAttribute("data-theme") === "dark",
    apply(t) {
      if (t === "dark") document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#111214" : "#FAF8F3";
    },
    init() { try { theme.apply(localStorage.getItem("vlab-theme")); } catch (e) { } },
    toggle() { const next = theme.dark() ? "light" : "dark"; theme.apply(next); try { localStorage.setItem("vlab-theme", next); } catch (e) { } theme.paint(); },
    paint() {
      document.querySelectorAll("[data-theme-toggle]").forEach(b => {
        const t = theme.dark() ? "밝게 보기" : "어둡게 보기";
        b.innerHTML = (theme.dark() ? I.sun : I.moon) + (b.hasAttribute("data-label") ? `<span>${t}</span>` : ""); b.setAttribute("aria-label", t); b.title = t;
      });
    },
    bind() { document.querySelectorAll("[data-theme-toggle]").forEach(b => { if (!b._bound) { b._bound = true; b.addEventListener("click", theme.toggle); } }); theme.paint(); }
  };
  theme.init();

  /* 최근 본 실험 (이 브라우저에만 저장) */
  const recent = {
    key: "vlab-recent",
    list() { try { return JSON.parse(localStorage.getItem(recent.key) || "[]").map(find).filter(Boolean); } catch (e) { return []; } },
    push(key) { try { const l = JSON.parse(localStorage.getItem(recent.key) || "[]").filter(k => k !== key); l.unshift(key); localStorage.setItem(recent.key, JSON.stringify(l.slice(0, 12))); } catch (e) { } }
  };

  const still = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const openDlg = d => { if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); };
  const closeDlg = d => { if (d.close) d.close(); else d.removeAttribute("open"); };

  window.VL = { D, SUBJ, I, ico, esc, items, url, find, latest, match, tidy, first, unitShort, color, meta, theme, recent, still, openDlg, closeDlg };
})();
