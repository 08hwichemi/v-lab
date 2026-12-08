// 보이지 않는 길(labs/environment/invisible-path.html) 주요 장면 캡처
// 쓰는 법: node scripts/dev/ip-tour.js <결과 폴더> [포트=8765]
// 휴대폰(412×780)·PC(1280×800)로 제목·프롤로그·지도·수첩·미션 1~5·엔딩을 찍고 pageerror 를 출력한다.
// 파일 안의 시험용 고리 window._dbg(S, go, 장면 함수들)로 장면을 바로 연다.
const {chromium}=require('playwright');
const out=process.argv[2], port=process.argv[3]||8765;
(async()=>{
  const b=await chromium.launch();
  for(const [w,h,m] of [[412,780,1],[1280,800,0]]){
    const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!m,isMobile:!!m,deviceScaleFactor:1});
    const p=await c.newPage(); const errs=[];
    p.on('pageerror',e=>errs.push(String(e))); p.on('console',x=>{if(x.type()==='error')errs.push(x.text())});
    await p.goto(`http://localhost:${port}/labs/environment/invisible-path.html#embed`); await p.waitForTimeout(1200);
    let n=0; const shot=async name=>{await p.waitForTimeout(700);await p.screenshot({path:`${out}/${w}-${String(n++).padStart(2,'0')}${name}.png`});};
    const skip=async()=>{for(let i=0;i<4;i++){await p.evaluate(()=>window._dbg.endTalk());await p.waitForTimeout(250);}};
    await shot('title');
    await p.evaluate(()=>window._dbg.go(window._dbg.Prologue())); await shot('prologue');
    await skip(); await p.waitForTimeout(1800); await shot('prologue2'); await skip();
    await p.evaluate(()=>{const S=window._dbg.S; S.seen.prologue=1; S.m.forEach(x=>x.st=1); S.m2.site=S.m2.site||'B'; window._dbg.go(window._dbg.MapScene());}); await shot('map');
    for(const s of ['M1Hub','Thermal','AICam','GPSScene','FlagScene','M2Lab','M3Build','M4Ctrl','M5Center','Ending']){
      await p.evaluate(s=>window._dbg.go(window._dbg[s]()),s); await shot(s+'-talk'); await skip(); await shot(s);
    }
    await p.evaluate(()=>{window._dbg.go(window._dbg.MapScene()); window._dbg.openNotebook();}); await shot('notebook');
    console.log(w,'오류',errs.length?errs:'없음'); await c.close();
  }
  await b.close();
})();
