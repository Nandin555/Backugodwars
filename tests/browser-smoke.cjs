/* Run with node tests/browser-smoke.cjs after installing Playwright and Chromium. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const root=resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.ogg':'audio/ogg'};
const server=createServer(async(req,res)=>{
 try {
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+'/')){res.writeHead(403).end();return;}
  const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:1180,height:820},{width:1024,height:768},{width:390,height:844}]){
  const context=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<500});
  await context.addInitScript(()=>localStorage.setItem('legendsArenaProfileV1',JSON.stringify({coins:321,charOwned:['backu','lorenzo']})));
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://cdn.jsdelivr.net/**',route=>route.abort()); // Offline gameplay must not depend on the auth CDN.
  await page.goto(base);await page.waitForSelector('#start',{state:'visible'});
  assert.equal(await page.locator('#debugCoins').isVisible(),false);
  await page.locator('[data-pick="lorenzo"]').click();
  assert.equal(await page.locator('#featureName').textContent(),'LORENZO');
  assert.equal(await page.locator('[data-pick="lorenzo"]').getAttribute('aria-pressed'),'true');
  await page.locator('#trainingBtn').click();
  await page.waitForSelector('#game',{state:'visible'});
  const gameBounds=await page.locator('#game').boundingBox();
  assert.ok(Math.abs(gameBounds.x)<3 && Math.abs(gameBounds.y)<3,JSON.stringify(gameBounds));
  assert.ok(Math.abs(gameBounds.width-viewport.width)<3 && Math.abs(gameBounds.height-viewport.height)<3,JSON.stringify(gameBounds));
  await page.waitForFunction(()=>document.querySelector('#bossHpNumber').textContent==='300/300');
  assert.equal(await page.locator('#arenaClock').textContent(),'∞');
  await page.keyboard.press('ArrowUp');await page.keyboard.press('k');
  await page.locator('#pauseBtn').click();
  assert.equal(await page.locator('#pauseOverlay').isVisible(),true);
  await page.locator('#resumeBtn').click();
  await page.locator('#exit').click();
  await page.locator('#start').click();
  await page.waitForFunction(()=>document.querySelector('#heroHpNumber').textContent.includes('/'));
  await page.waitForTimeout(250);
  assert.ok((await page.locator('#heroLabel').textContent()).includes('LORENZO'));
  assert.equal(await page.locator('#game').evaluate(el=>el.classList.contains('landscape-rotated')),viewport.height>viewport.width);
  assert.deepEqual(errors,[]);
  await page.locator('#exit').click();
  assert.equal(await page.locator('#menu').isVisible(),true);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('legendsArenaProfileV1')).coins),321);
  console.log('Browser smoke passed:',viewport);
  await context.close();
 }
 } finally {if(browser)await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
