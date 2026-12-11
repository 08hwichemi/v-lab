// 최후의 저장고(labs/environment/last-vault.html) 주요 화면 캡처
// 쓰는 법: node scripts/dev/lv-tour.js <결과 폴더> [포트=8765]
// 휴대폰(412×780)·좁은 휴대폰(360×640)·PC(1280×800)로 제목·튜토리얼 목록·농장·층·저장고·연구실·로봇·기록실·재난·시설·스토리·엔딩 도감을 찍고
// pageerror 와 위쪽 막대(#bar) 넘침을 출력한다. 파일 안의 시험용 고리 window._dbg 로 화면을 바로 연다.
const {chromium}=require('playwright');
const out=process.argv[2], port=process.argv[3]||8765;
(async()=>{
  const b=await chromium.launch();
  for(const [w,h,m] of [[412,780,1],[360,640,1],[1280,800,0]]){
    const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!m,isMobile:!!m,deviceScaleFactor:1});
    const p=await c.newPage(); const errs=[];
    p.on('pageerror',e=>errs.push(String(e))); p.on('console',x=>{if(x.type()==='error')errs.push(x.text())});
    await p.goto(`http://localhost:${port}/labs/environment/last-vault.html#embed`); await p.waitForTimeout(1500);
    let n=0; const shot=async name=>{await p.waitForTimeout(700);await p.screenshot({path:`${out}/${w}-${String(n++).padStart(2,'0')}${name}.png`});
      const o=await p.evaluate(()=>{const b=document.querySelector('#bar');return b&&getComputedStyle(b).visibility!=='hidden'&&b.scrollWidth>b.clientWidth+1?b.scrollWidth+'>'+b.clientWidth:''}); if(o) console.log('막대 넘침',w,name,o);};
    const ev=f=>p.evaluate(f).catch(e=>errs.push('evaluate: '+String(e).slice(0,200)));
    await shot('title');
    await p.click('#tScn'); await shot('scnlist'); await ev(()=>_dbg.scnIntro(0,false)); await shot('scnintro');
    await ev(()=>{const D=_dbg; document.querySelector('#modal').hidden=true; D.startRun(D.newRun('scn',0));}); await shot('scn0'); await p.waitForTimeout(1500); await shot('scn0-tut');
    await ev(()=>{const D=_dbg; D.startRun(D.newRun('sand')); const S=D.S; S.fund=500; ['rice_hy','wheat_gr','pot_hy'].forEach((k,i)=>{ for(let j=0;j<3;j++) D.plant(i*4+j,k); });}); 
    await ev(()=>{ for(let i=0;i<600;i++) _dbg.sim(.05); }); await shot('sand');
    for(const s of ['openZone(0)','openZone(0,0)','openVault()','openLab()','openRobots()','openArchive()','openEvents()',"openFac('solar')"]){ await ev(new Function('return _dbg.'+s)); await shot(s.replace(/[^a-zA-Z0-9]/g,'')); }
    await ev(()=>{ document.querySelector('#sheet').hidden=true; _dbg.startStory(); }); await shot('story'); await p.waitForTimeout(1500); await shot('story2');
    await ev(()=>{ _dbg.showTitle(); _dbg.endingGallery(); }); await shot('gallery');
    console.log(w,'오류',errs.length?[...new Set(errs)]:'없음'); await c.close();
  }
  await b.close();
})();
