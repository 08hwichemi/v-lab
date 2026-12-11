// 최후의 저장고: 모드마다 아무 데나 누르고 끌어 보며 예외가 나는지 보는 시험
// 쓰는 법: node scripts/dev/lv-monkey.js [모드당 초=25] [포트=8765] [폭=412] [높이=780]
// 튜토리얼 5단계·자유 모드·스토리를 차례로 열어 무작위 탭·끌기 + 보이는 버튼·슬라이더 조작을 하고 pageerror 를 출력한다.
// (집 버튼은 제목으로 나가 버리므로 누르지 않고, 제목으로 나가 있으면 그 모드를 다시 연다.)
const {chromium}=require('playwright');
const sec=+(process.argv[2]||25), port=process.argv[3]||8765, w=+(process.argv[4]||412), h=+(process.argv[5]||780);
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,deviceScaleFactor:1});
  const p=await c.newPage(); const errs=[]; let cur='';
  p.on('pageerror',e=>errs.push(cur+': '+String(e).slice(0,300))); p.on('console',x=>{if(x.type()==='error')errs.push(cur+': '+x.text().slice(0,300))});
  await p.goto(`http://localhost:${port}/labs/environment/last-vault.html#embed`); await p.waitForTimeout(800);
  const R=(a,z)=>a+Math.random()*(z-a);
  const modes=[0,1,2,3,4].map(i=>['scn'+i,`_dbg.startRun(_dbg.newRun('scn',${i}))`]).concat([['sand',"_dbg.startRun(_dbg.newRun('sand'))"],['story','_dbg.startStory()']]);
  for(const [name,code] of modes){
    cur=name; const open=()=>p.evaluate(code).catch(e=>errs.push(cur+' 열기: '+String(e).slice(0,200)));
    await open(); const end=Date.now()+sec*1000; let k=0;
    while(Date.now()<end){ k++;
      if(k%25===0&&await p.evaluate(()=>_dbg.UI.title)) await open();
      const r=Math.random();
      if(r<.45) await p.mouse.click(R(4,w-4),R(50,h-4));
      else if(r<.6){ await p.mouse.move(R(4,w-4),R(50,h-4)); await p.mouse.down(); for(let i=0;i<4;i++) await p.mouse.move(R(4,w-4),R(50,h-4),{steps:3}); await p.mouse.up(); }
      else await p.evaluate(()=>{ const vis=e=>e.offsetParent&&!e.disabled&&e.id!=='bHome';
        const rs=[...document.querySelectorAll('input[type=range]')].filter(vis); if(rs.length&&Math.random()<.3){ const e=rs[Math.random()*rs.length|0]; e.value=+e.min+Math.random()*(e.max-e.min); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); return; }
        const bs=[...document.querySelectorAll('#app button, #app [data-i], #app [data-k], #app [data-v]')].filter(vis); if(bs.length) bs[Math.random()*bs.length|0].click(); });
      if(k%5===0) await p.waitForTimeout(60);
    }
    const st=await p.evaluate(()=>{const S=_dbg.S; return S?`${S.mode} ${Math.round(S.day)}일 수확 ${S.harvests} 끝 ${S.end}`:'-'});
    console.log(name,'탭',k,'·',st);
  }
  console.log('오류',errs.length?[...new Set(errs)]:'없음'); await b.close();
})();
