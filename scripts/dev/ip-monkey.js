// 보이지 않는 길: 장면마다 아무 데나 누르고 끌어 보며 예외가 나는지 보는 시험
// 쓰는 법: node scripts/dev/ip-monkey.js [장면당 초=25] [포트=8765] [폭=412] [높이=780]
// 장면마다 무작위 탭·끌기 + 보이는 버튼 누르기를 하고, pageerror 와 미션 진행(S.m)을 출력한다.
const {chromium}=require('playwright');
const sec=+(process.argv[2]||25), port=process.argv[3]||8765, w=+(process.argv[4]||412), h=+(process.argv[5]||780);
(async()=>{
  const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,deviceScaleFactor:1});
  const p=await c.newPage(); const errs=[]; let cur='';
  p.on('pageerror',e=>errs.push(cur+': '+String(e).slice(0,300))); p.on('console',x=>{if(x.type()==='error')errs.push(cur+': '+x.text().slice(0,300))});
  await p.goto(`http://localhost:${port}/labs/environment/invisible-path.html#embed`); await p.waitForTimeout(800);
  const R=(a,z)=>a+Math.random()*(z-a);
  for(const s of ['Prologue','MapScene','M1Hub','Thermal','AICam','GPSScene','FlagScene','M2Lab','M3Build','M4Ctrl','M5Center','Ending']){
    cur=s;
    await p.evaluate(s=>{const D=window._dbg,S=D.S; S.seen.prologue=1; S.m.forEach(x=>{if(!x.st)x.st=1}); S.m2.site=S.m2.site||'B'; D.go(D[s]());},s);
    const end=Date.now()+sec*1000; let k=0;
    while(Date.now()<end){ k++;
      const r=Math.random();
      if(r<.55){ await p.mouse.click(R(4,w-4),R(50,h-4)); }
      else if(r<.75){ await p.mouse.move(R(4,w-4),R(50,h-4)); await p.mouse.down(); for(let i=0;i<4;i++) await p.mouse.move(R(4,w-4),R(50,h-4),{steps:3}); await p.mouse.up(); }
      else { await p.evaluate(()=>{const bs=[...document.querySelectorAll('#stage button, #stage [data-k], #stage [onclick]')].filter(e=>e.offsetParent&&!e.disabled&&e.id!=='tNew'); if(bs.length) bs[Math.random()*bs.length|0].click();}); }
      if(k%5===0) await p.waitForTimeout(60);
    }
    const st=await p.evaluate(()=>JSON.stringify(window._dbg.S.m.map(x=>x.st+'/'+x.stars)));
    console.log(s,'탭',k,'미션',st);
  }
  console.log('오류',errs.length?[...new Set(errs)]:'없음'); await b.close();
})();
