// Run with Playwright Chromium installed. Uses the vendored Three.js, no services.
const {chromium}=require('playwright');
const http=require('node:http'), fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
async function run(){
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),rel=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1)),file=path.resolve(root,rel);
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(data);});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const base='http://127.0.0.1:'+server.address().port;
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await context.addInitScript(()=>{if(!localStorage.getItem('legendsArenaProfileV1'))localStorage.setItem('legendsArenaProfileV1',JSON.stringify({coins:20,charOwned:['backu','lorenzo']}));});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.locator('#freeArenaBtn').waitFor();
  assert.equal(await page.locator('.arena-mode-picker #start').count(),1);
  assert.equal(await page.locator('.arena-mode-picker #onlineMenuBtn').count(),1);
  await page.locator('#freeArenaBtn').click();
  await page.waitForURL('**/free-arena.html?hero=*');
  await page.locator('#hero option').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#hero option').count(),2);
  await page.selectOption('#hero','lorenzo');await page.selectOption('#opponent','backu');
  assert.equal(await page.locator('#opponent option[value="lorenzo"]').count(),0);
  await page.selectOption('#quality','low');await page.selectOption('#difficulty','beginner');
  await page.locator('#start').click();
  await page.waitForFunction(()=>document.getElementById('game').dataset.graphics==='low',{},{timeout:45000});
  assert.match(await page.locator('#heroName').textContent(),/lorenzo/i);
  assert.match(await page.locator('#cpuName').textContent(),/Backu/i);
  await page.locator('#action').tap();
  await page.waitForFunction(()=>document.getElementById('energyCount').textContent==='5/6',{},{timeout:15000});
  await page.locator('#buildToggle').tap();
  await page.waitForFunction(()=>document.getElementById('buildState').textContent.includes('bereit'));
  await page.locator('#action').tap();
  await page.waitForFunction(()=>Number(document.getElementById('materials').textContent)===6,{},{timeout:15000});
  await page.locator('#pause').tap();
  await page.locator('#pause-panel').waitFor({state:'visible'});
  assert.equal(await page.locator('#game').getAttribute('data-state'),'paused');
  await page.locator('#resume').tap();
  assert.equal(await page.locator('#game').getAttribute('data-state'),'playing');
  await page.screenshot({path:'pulse-arena-smoke.png'});
  await page.locator('#pause').tap();await page.locator('#quit').tap();
  await page.locator('#landing').waitFor({state:'visible'});
  assert.equal(await page.locator('#game').isHidden(),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: existing menu links, WebGL, character selection, mobile impulse, building, pause, return');
  await context.close();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
