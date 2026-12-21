// pH 5.6 · 비가 기억하는 도시(labs/environment/rain-city.html) 주요 화면 캡처
// 쓰는 법: node scripts/dev/rc-tour.js <결과 폴더> [포트=8765]
// 휴대폰 세로(412×780·360×640)·가로(780×412)·PC(1280×800)로 제목·장 카드·연구소 안팎·메뉴 8칸·조사 창·트윈·주민 회의·결말·에필로그를 찍고
// pageerror 와, 열린 창(.ov .card)·버튼이 화면 밖으로 나간 곳을 출력한다. 파일 안의 시험용 고리 window._dbg 로 화면을 바로 연다.
const {chromium}=require('playwright');
const out=process.argv[2], port=process.argv[3]||8765;
(async()=>{
  const b=await chromium.launch();
  for(const [w,h,m] of [[412,780,1],[360,640,1],[780,412,1],[1280,800,0]]){
    const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!m,isMobile:!!m,deviceScaleFactor:1});
    const p=await c.newPage(); const errs=[];
    p.on('pageerror',e=>errs.push(String(e))); p.on('console',x=>{if(x.type()==='error')errs.push(x.text())});
    await p.goto(`http://localhost:${port}/labs/environment/rain-city.html#embed`); await p.waitForTimeout(2500);
    let n=0; const ev=f=>p.evaluate(f).catch(e=>errs.push('evaluate: '+String(e).slice(0,200)));
    const shot=async name=>{await p.waitForTimeout(700);await p.screenshot({path:`${out}/${w}-${String(n++).padStart(2,'0')}${name}.png`});
      const o=await p.evaluate(()=>{const r=[];const vis=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x);if(s.display==='none'||s.visibility==='hidden')return false}return true};
        document.querySelectorAll('.ov:not(.hide) .card, .ov:not(.hide) button, #hud:not(.hide) button, #touch:not(.hide) button, #title:not(.hide) button, #chap:not(.hide) button').forEach(e=>{if(!vis(e))return;const q=e.getBoundingClientRect();if(!q.width)return;
          if(q.right>innerWidth+1||q.left<-1||q.bottom>innerHeight+1||q.top<-1){const sc=e.closest('.card');if(sc&&e!==sc&&sc.scrollHeight>sc.clientHeight)return;r.push((e.id||e.className||e.tagName)+' '+[q.left,q.top,q.right,q.bottom].map(Math.round).join(','))}});return r.slice(0,4)});
      if(o.length) console.log('화면 밖',w,name,o.join(' | '));};
    const closeAll=()=>ev(()=>{document.querySelectorAll('.ov').forEach(o=>o.classList.add('hide'));});
    const skipDlg=async()=>{for(let i=0;i<14;i++){await ev(()=>{const c=document.querySelector('#chap:not(.hide) button');if(c)c.click();const d=document.getElementById('dlg');if(!d.classList.contains('hide'))d.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))});await p.waitForTimeout(220);}};
    await shot('title');
    await ev(()=>_dbg.start('테스트')); await shot('chap'); await ev(()=>{const c=document.querySelector('#chap button');c&&c.click()}); await shot('dlg'); await skipDlg(); await shot('labin');
    for(const k of ['map','ms','bag','arc','tech','dex','help','set']){ await ev(()=>document.getElementById('bMenu').click()); if(k==='map') await shot('menu'); await ev(new Function(`document.querySelector('#hub [data-hub="${k}"]').click()`)); await shot('hub-'+k); await closeAll(); await p.keyboard.press('Escape'); await ev(()=>{['nb','rd','bm'].forEach(i=>{const e=document.getElementById(i);e&&e.classList.add('hide')})}); }
    // 밖으로: 진행된 상태를 만들어 바깥·조사 창·트윈·회의·결말
    await ev(()=>{const D=_dbg,S=D.S; S.lab.inside=0; D.IN.on=false; D.research(7); D.goto('rg_lab');}); await skipDlg(); await shot('outside');
    await ev(()=>{_dbg.Input.act=true}); await p.waitForTimeout(400); await skipDlg(); await shot('inv');
    await closeAll(); await ev(()=>{_dbg.goto('plant')}); await shot('plant');
    await ev(()=>{_dbg.simDays(5); _dbg.Twin.open()}); await shot('twin'); await closeAll();
    await ev(()=>{_dbg.CM.open('roster')}); await shot('cm'); await closeAll();
    await ev(()=>{_dbg.Epi.open('rep')}); await shot('epi'); await closeAll();
    await ev(()=>{_dbg.Ending.begin()}); await p.waitForTimeout(1500); await shot('ending');
    console.log(w,'오류',errs.length?[...new Set(errs)]:'없음'); await c.close();
  }
  await b.close();
})();
