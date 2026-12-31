/* Run with node tests/browser-smoke.cjs after installing Playwright and Chromium. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const root=resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.ogg':'audio/ogg'};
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
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 for(const viewport of [{width:1180,height:820},{width:1024,height:768},{width:390,height:844}]){
  const context=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.width<500});
  await context.addInitScript(()=>{localStorage.setItem('legendsArenaGraphicsV1','2d');localStorage.setItem('legendsArenaProfileV1',JSON.stringify({coins:321,charOwned:['backu','lorenzo']}));});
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
 for(const viewport of [{width:1180,height:820},{width:844,height:390}]){
  const context=await browser.newContext({viewport,hasTouch:true,isMobile:viewport.height<500});
  await context.addInitScript(()=>{localStorage.setItem('legendsArenaGraphicsV1','low');localStorage.setItem('legendsArenaProfileV1',JSON.stringify({coins:321,charOwned:['backu','lorenzo']}));});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
  await page.goto(base);await page.waitForFunction(()=>window.Arena3D&&!window.Arena3D.failed,{},{timeout:60000});
  await page.waitForFunction(()=>window.Arena3D.previewCharacter!==null,{},{timeout:60000});const portrait=await page.locator('#featurePortrait').boundingBox(),art=await page.locator('.feature-art').boundingBox();assert.ok(portrait.height<=art.height+2 && portrait.width<=art.width+2,'Portrait must fit its viewport');await page.screenshot({path:'arena-3d-menu-'+viewport.width+'.png'});
  if(viewport.width===1180){await page.locator('#bossGallery summary').click();await page.waitForFunction(()=>['sahur','michelus','meienberger','siegenthaler','hagrid'].every(k=>window.Arena3D.previewModels.has(k)),{},{timeout:60000});assert.equal(await page.locator('.gallery-avatar').count(),5);await page.locator('#bossGallery summary').click();}
  if(viewport.width===1180){
   // Use the production preview renderer, not a mock or a substitute scene.
   // Capture every character from front, side and rear; each upper frame
   // must contain model pixels (the pedestal alone cannot pass).
   const sheets=await page.evaluate(()=>{
    const renderer=window.Arena3D,kinds=['backu','goldenBacku','lorenzo','wojciech','hussein','timo','mischa','goonmil','basile','sahur','michelus','meienberger','siegenthaler','hagrid'];
    const w=180,h=210,results=[];
    for(let start=0;start<kinds.length;start+=7){
     const sheet=document.createElement('canvas');sheet.width=w*3;sheet.height=(h+26)*7;
     const ctx=sheet.getContext('2d');ctx.fillStyle='#192738';ctx.fillRect(0,0,sheet.width,sheet.height);ctx.font='bold 13px system-ui';ctx.fillStyle='#f7f1e2';
     for(let row=0;row<7;row++){
      const kind=kinds[start+row],top=row*(h+26);ctx.fillText(kind,8,top+17);
      for(const [i,angle] of [0,Math.PI/2,Math.PI].entries()){
       const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
       renderer.paintPreview(canvas,kind,angle,850,16.67,true);
       const pixels=canvas.getContext('2d').getImageData(0,0,w,Math.floor(h*.62)).data;
       let covered=0;for(let z=3;z<pixels.length;z+=4)if(pixels[z]>90)covered++;
       if(covered<150)throw Error('Invisible character: '+kind+' angle '+angle);
       ctx.drawImage(canvas,i*w,top+26);
      }
     }
     results.push(sheet.toDataURL('image/png').split(',')[1]);
    }return results;
   });
   sheets.forEach((data,i)=>writeFileSync('arena-3d-roster-'+(i+1)+'.png',Buffer.from(data,'base64')));
  }
  await page.locator('#trainingBtn').click();await page.waitForFunction(()=>document.querySelector('#game').dataset.renderMode==='3d',{},{timeout:60000});
  assert.equal(await page.locator('#arena3d').isVisible(),true);
  await page.keyboard.press('j');await page.keyboard.press('k');await page.keyboard.press('l');await page.keyboard.press('w');
  await page.waitForFunction(()=>document.querySelector('#bossHpNumber').textContent==='300/300');
  assert.ok(await page.evaluate(()=>window.Arena3D.models.size>=2));assert.equal(await page.locator('#specialBtn').textContent(),'SPECIAL');
  await page.waitForFunction(()=>!document.querySelector('#message').textContent,{},{timeout:20000});await page.screenshot({path:'arena-3d-'+viewport.width+'.png'});
  await page.locator('#exit').click();if(viewport.width===1180){await page.locator('#arenaSettings summary').click();await page.locator('#arenaGraphics').selectOption('high');await page.locator('#arenaSettings summary').click();}
  await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#game').dataset.arenaStage==='school',{},{timeout:60000});await page.waitForFunction(()=>!document.querySelector('#message').textContent,{},{timeout:20000});if(viewport.width===1180)assert.equal(await page.locator('#game').getAttribute('data-graphics-quality'),'high');await page.screenshot({path:'arena-3d-campaign-'+viewport.width+'.png'});await page.locator('#exit').click();await page.locator('#arenaSettings summary').click();
  await page.locator('#editControls').click();await page.locator('#controlSize').press('End');for(let i=0;i<5;i++)await page.locator('#controlSize').press('ArrowLeft');await page.locator('#controlDone').click();
  assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('legendsArenaTouchLayoutV1')).joystick.size===1.25));
  await page.locator('#arenaGraphics').selectOption('2d');await page.locator('#trainingBtn').click();
  await page.waitForFunction(()=>document.querySelector('#game').dataset.renderMode==='2d');assert.equal(await page.locator('#arena3d').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('3D, 2D fallback and control layout passed:',viewport);
  await context.close();
 }
 } finally {if(browser)await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
