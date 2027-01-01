// 撮影：架空の見本データ（練習のデータ）だけを使い、外への通信は地図の絵と字の形だけにする
const {chromium}=require(process.env.PW||'playwright'); const fs=require('fs');
const DET=process.env.MODE==='detail', DIR=DET?'shots-detail':'shots', URL_=process.env.APP||'http://localhost:8765/'; CENTER=[36.0605,140.1230]; fs.mkdirSync(DIR,{recursive:true}); // CENTER＝見本の区域を置く所（会衆の区域とは関係のない所）
 const B={};
async function open(geo){
  const b=await chromium.launch({channel:'chromium',args:['--lang=ja','--accept-lang=ja-JP'],env:{...process.env,LANG:'ja_JP.UTF-8',LANGUAGE:'ja'},proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost'}:undefined});
  const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo',serviceWorkers:'block',...(geo?{permissions:['geolocation'],geolocation:geo}:{})});
  const p=await c.newPage(); p.setDefaultTimeout(8000); await p.addInitScript(()=>{const R=Date,off=new R('2027-01-09T10:00:00+09:00').getTime()-R.now();class D extends R{constructor(...a){super(...(a.length?a:[R.now()+off]))}static now(){return R.now()+off}}window.Date=D});
  p.on('pageerror',e=>console.log('ERR',e.message));
  await p.route(u=>!['localhost','tile.openstreetmap.org','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname),r=>r.abort());
  await p.route('https://tile.openstreetmap.org/**',async r=>{const f='tiles/'+new URL(r.request().url()).pathname.replace(/\//g,'_'); if(!fs.existsSync(f)){const x=await r.fetch().catch(()=>null); if(!x||!x.ok())return r.abort(); fs.mkdirSync('tiles',{recursive:true}); fs.writeFileSync(f,await x.body())} r.fulfill({contentType:'image/png',body:fs.readFileSync(f)})}); // 同じ絵を何度も取りに行かない
  await p.route('**/config.js',r=>r.fulfill({contentType:'application/javascript',body:`window.KUIKI_CONFIG={apiUrl:'',lang:'ja',homeView:[${CENTER}],homeZoom:14,baseMap:'osm',munis:{},muni:''};`}));
  await p.route('**/douga.js',async r=>{const t=fs.readFileSync(__dirname+'/../../douga.js','utf8').replace('return ready() && !isPractice() && list().length > 0;','return ready() && list().length > 0;');r.fulfill({contentType:'application/javascript',body:t})}); // 本番と同じく動画の行を出して撮る
  await p.goto(URL_+'?renshu=1&m='+(DET?'detail':'simple')); await p.waitForTimeout(2500);
  await p.addStyleTag({content:'#renshuBar,#modePill,#renshuMapNote,#homeDouga{display:none!important}.qbtn[hidden]{display:flex!important}'});
  await p.evaluate(()=>{const d=Store.data; const u1=d.users.find(u=>u.id==='u1'); u1.name='見本 はな子'; delete u1.leader; delete u1.overseer; UI.fFollow='off'; uiSave();
    d.territories.forEach(t=>t.name=t.name.replace('試作','見本の'));
    d.visits.forEach(v=>{if(v.result==='refused')v.result='away'}); d.dnc={};
    Store.save(); updateTabs(); const n=document.querySelector('#whoName'); if(n)n.textContent=me().name+'さん'; renderAll(); window.dispatchEvent(new Event('resize'));});
  await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(800);
  const cdp=await c.newCDPSession(p); await cdp.send('DOM.enable'); await cdp.send('CSS.enable'); const {root}=await cdp.send('DOM.getDocument'); const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#tabs button'}); const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId}); console.log('FONT',JSON.stringify(fonts.map(f=>[f.familyName,f.isCustomFont])));
  return {b,p};
}
const shot=async(p,n,w=900)=>{await p.waitForTimeout(w); await p.screenshot({path:`${DIR}/${n}.png`}); console.log('shot',n)};
const vis=(p,sel,re)=>p.locator(sel+':visible').filter({hasText:re}).first();
const box=async(n,l)=>{const b=await l.boundingBox().catch(()=>null); if(!b){console.log('NOBOX',n);return;} B[n]=[b.x,b.y,b.width,b.height].map(Math.round)};
const zoomTo=async(p,id,z=18)=>{await p.evaluate(([id,z])=>{const h=D().houses.find(h=>h.id===id);map.setView([h.lat,h.lng],z,{animate:false})},[id,z]); await p.waitForTimeout(3000);
 return p.evaluate(id=>{const h=D().houses.find(h=>h.id===id),q=map.latLngToContainerPoint([h.lat,h.lng]),r=map.getContainer().getBoundingClientRect();return [r.x+q.x,r.y+q.y]},id)};
const hb=(n,[x,y])=>{B[n]=[Math.round(x-26),Math.round(y-26),52,52]};
const btn=(p,re)=>vis(p,'#sheet button',re);
const start=async(p,w=2500)=>{await p.evaluate(()=>openTerr('t1')); await p.waitForTimeout(w)};
const tapH=async(p,id,w=2500)=>{const xy=await zoomTo(p,id); await p.waitForTimeout(w); return xy};
const hold=async(p,l)=>{const b=await l.boundingBox(); await p.mouse.move(b.x+b.width/2,b.y+b.height/2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up()}; // 長押し
const quiet=async p=>{await p.evaluate(()=>{const t=document.querySelector('#toast'); if(t&&!t.hidden)t.click()}); await p.waitForTimeout(300)}; // 下の知らせを、さわって消すのと同じように消す
const parts={
 async cards(){const {b,p}=await open(); await box('gear',p.locator('#btnUi'));
  await p.evaluate(()=>showView('home')); await shot(p,'home',1500); await p.evaluate(()=>showView('cards')); await shot(p,'cards',1200); await box('tabcards',vis(p,'#tabs button',/カード/)); await box('morau',vis(p,'button',/個人の区域をもらう/)); await box('kaesu',vis(p,'button',/^返す$/));
  await vis(p,'button',/個人の区域をもらう/).click(); await shot(p,'request',1200);
  const e=p.locator('#sheet').getByText(DET?'見本の区域 南':'えらぶ',{exact:true}).first(); await box('erabu',DET?e.locator('xpath=ancestor::*[self::button or self::label or contains(@class,"row")][1]'):e); await e.click(); await shot(p,'request1',1000);
  const k=vis(p,'button',/^決める/); await box('kime',k); await k.click(); await shot(p,'request2',1200); const u=vis(p,'button',/区域を受け取る$/); await box('uketoru',u); await u.click(); await shot(p,'cards2',900); // このまま続けて、受け取った区域もある画面から返す
  await p.evaluate(()=>closeSheet()); await quiet(p); await shot(p,'cards3',300); await box('kaesu',vis(p,'button',/^返す$/)); await vis(p,'button',/^返す$/).click(); await shot(p,'return',1200); await box('kaesu2',btn(p,/返す/)); await btn(p,/返す/).click(); await shot(p,'returned',900); await b.close()},
 async record(){const {b,p}=await open(); await start(p,5000); await quiet(p); await shot(p,'map');
  const xy=await tapH(p,'h1_8'); await shot(p,'r1'); hb('house',xy); const at=vis(p,'body button',/^あと/); if(await at.count())await box('ato',at);
  await p.touchscreen.tap(...xy); await shot(p,'r2',1200); await box('met',btn(p,/会えた/)); await box('both',btn(p,/会えた/).locator('..'));
  await btn(p,/会えた/).click(); await shot(p,'r3',DET?2000:1200); await box('undo',vis(p,'#toast button',/取り消す/)); hb('house3',xy); await b.close()},
 async apt(){const {b,p}=await open(); await start(p,5000); await quiet(p); const xy=await tapH(p,'a1_0'); await shot(p,'a1'); hb('apt',xy);
  await p.touchscreen.tap(...xy); await shot(p,'a2',1200); const r=btn(p,/^\s*101/); await box('room',r); await r.click(); await shot(p,'a2b',900); await box('aptres',btn(p,/会えた/).locator('..'));
  await btn(p,/留守/).click(); await shot(p,'a3',1200); await box('sumi',btn(p,/101/)); if(B.sumi){B.sumi[1]-=16;B.sumi[3]+=16} const k=btn(p,/とばして次へ/); await box('skip',k); await k.click(); await shot(p,'a4',900); await b.close()},
 async naosu(){const {b,p}=await open(); await start(p);
  for(const [id,re] of [['h1_11',/留守/],['h1_8',/会えた/]]){const xy=await tapH(p,id,500); await p.touchscreen.tap(...xy); await p.waitForTimeout(900); await btn(p,re).click(); await p.waitForTimeout(1200);}
  await quiet(p); await shot(p,'n0');
  await p.evaluate(()=>showView('cards')); await shot(p,'n1',1200); await box('nbtn',p.locator('[data-fixmine]')); await p.locator('[data-fixmine]').click(); await shot(p,'n2',1000); const f=p.locator('#sheet [data-fxv]').first(); await box('nfix',f);
  await f.click(); await shot(p,'n4',1000); await box('nchg',btn(p,/に変える/)); await btn(p,/に変える/).click(); await p.waitForTimeout(9000); await shot(p,'n5b');
  await p.evaluate(()=>{closeSheet();openTerr('t1')}); await p.waitForTimeout(1500); const xy=await tapH(p,'h1_8',4000); await quiet(p); await shot(p,'n6'); hb('nhouse',xy);
  await p.touchscreen.tap(...xy); await shot(p,'n7',1200); await box('nline',btn(p,/^\s*直す\s*$/)); await btn(p,/^\s*直す\s*$/).click(); await shot(p,'n8',1200); await b.close()},
 async sonchou(){const {b,p}=await open(); await start(p); const xy=await tapH(p,'h1_11');
  await p.touchscreen.tap(...xy); await shot(p,'k1',1200); await box('kmet',btn(p,/会えた/)); await hold(p,btn(p,/会えた/)); await shot(p,'k1b',1000); await box('son',btn(p,/尊重/)); await btn(p,/尊重/).click(); await shot(p,'k2',1200); await box('sonrec',btn(p,/尊重として/)); await btn(p,/尊重として/).click(); await shot(p,'k3',1000);
  await p.evaluate(()=>closeSheet()); await quiet(p); await shot(p,'k4'); hb('khouse',xy); await b.close()},
 async mapview(){const {b,p}=await open(); await start(p,5000); await quiet(p);
  await zoomTo(p,'h1_8',15); await shot(p,'m1',2000); await zoomTo(p,'h1_8',18); await quiet(p); await shot(p,'m2',2000);
  await box('hatena',p.locator('#legendBtn')); await box('gps',p.locator('#btnLocate'));
  await p.locator('#legendBtn').click(); await shot(p,'m3',1200); await box('marksrow',p.locator('#sheet [data-dg-marks]')); await p.locator('#sheet [data-dg-marks]').click(); await shot(p,'m4',1200); await box('legend',p.locator('#legend')); await b.close()},
 async gps(){const g=await open({latitude:CENTER[0],longitude:CENTER[1],accuracy:8}),p=g.p; await start(p,5000); await quiet(p);
  const h=await p.evaluate(()=>{const h=D().houses.find(h=>h.id==='h1_8');return {latitude:h.lat-0.00012,longitude:h.lng+0.00008,accuracy:8}});
  await p.context().setGeolocation(h); await zoomTo(p,'h1_8',18); await p.locator('#btnLocate').click(); await shot(p,'m5',3500); await g.b.close()},
 async kinou(){const {b,p}=await open(); await p.evaluate(()=>showView('home')); await p.locator('#btnUi').click(); await shot(p,'fui',1200);
  const s=vis(p,'#sheet summary,#sheet button,#sheet h3,#sheet h2',DET?/使う機能/:/機能をふやす/); await s.evaluate(e=>e.scrollIntoView({block:'center'})); await shot(p,'f00',700); await box('kmore',s);
  if(await s.evaluate(e=>!/^H/.test(e.tagName)&&!(e.parentElement.open)))await s.click(); await p.waitForTimeout(600);
  const row=p.locator('#sheet .featrow:visible').filter({hasText:'再訪問'}).first(); await row.evaluate(e=>e.scrollIntoView({block:'center'})); await shot(p,'f0a',900); await box('feath',row); const u=row.getByRole('button',{name:'使う',exact:true}); await box('use',u); await u.click(); await shot(p,'f0',1000); await b.close()},
 async follow(){const {b,p}=await open(); await p.evaluate(()=>{D().follows=[];Store.save();UI.fFollow='on';uiSave();updateTabs();renderAll()}); await start(p); const xy=await tapH(p,'h1_18');
  await p.touchscreen.tap(...xy); await shot(p,'f1',1200); await box('fmet',btn(p,/会えた/)); await hold(p,btn(p,/会えた/)); await shot(p,'f2',1200); await box('saihou',btn(p,/再訪問する/));
  await btn(p,/再訪問する/).click(); await shot(p,'f3',1200); await box('memosave',btn(p,/^\s*記録する\s*$/)); await btn(p,/^\s*記録する\s*$/).click(); await shot(p,'f3b',1500);
  await box('ftab',vis(p,'#tabs button',/再訪問/)); await p.evaluate(()=>{closeSheet();showView('follow')}); await quiet(p); await shot(p,'f4',1500); await b.close()},
};
(async()=>{const want=process.argv.slice(2), ks=want.length?want:Object.keys(parts); try{Object.assign(B,JSON.parse(fs.readFileSync(DIR+'/box.json')))}catch{}
 for(let i=0;i<ks.length;i+=5)await Promise.all(ks.slice(i,i+5).map(async k=>{try{await parts[k]()}catch(e){console.log('FAIL',k,e.message.slice(0,300))}}));
 fs.writeFileSync(DIR+'/box.json',JSON.stringify(B)); console.log(JSON.stringify(B)); process.exit(0)})();
