import {ArenaView} from './view.mjs';
import {CHARACTERS} from '../three-d/characters.mjs';
import {HEROES,DIFFICULTIES,BUILD_TYPES,adaptSkill,unlocked,readProfile,readHistory,makeMatch,step,buildPreview,drainEvents,saveResult,zoneRadius,LIMIT,HOUSES,TREES,WALKWAY,clamp} from './core.mjs';
const $=id=>document.getElementById(id),game=$('game'),canvas=$('world'),audio=globalThis.ArenaAudio;
const storage=localStorage;let match=null,view=null,paused=false,quality='medium',yaw=0,pitch=0,aim=false,buildMode=false,buildType='wall',rotation=0,toastTime=0,now=0,last=0,acc=0,lastUi=0,adaptiveSamples=[],sampleAt=0,sound=true,finishedAt=0;
let padPrev=[],lastActionPointer=0,joystick={x:0,z:0},joyId=null,lookId=null,lookPoint=null,lookDrag=false,actionHold=false,sprintHold=false,mouseAim=false,padAim=false;
const keys=new Set(),edges={jump:false,interact:false,recharge:false,build:false,pulse:false,use:null},reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero=$('hero'),opponent=$('opponent'),difficulty=$('difficulty'),qualityPicker=$('quality');
const option=(value,name)=>{const o=document.createElement('option');o.value=value;o.textContent=name;return o;};
function setupChoices(){
 const owned=unlocked(readProfile(storage)),wanted=new URLSearchParams(location.search).get('hero');
 hero.replaceChildren(...owned.map(k=>option(k,CHARACTERS[k].name)));
 if(owned.includes(wanted))hero.value=wanted;
 refreshRival();refreshSkill();
}
function refreshRival(){const before=opponent.value;opponent.replaceChildren(option('random','Zufälliger Rivale'),...HEROES.filter(k=>k!==hero.value).map(k=>option(k,CHARACTERS[k].name)));if([...opponent.options].some(o=>o.value===before))opponent.value=before;}
function refreshSkill(){const n=difficulty.value==='adaptive'?adaptSkill(readHistory(storage)):DIFFICULTIES[difficulty.value];$('skillFill').style.width=Math.round(n*100)+'%';$('skillLabel').textContent=difficulty.value==='adaptive'?'Adaptiv · Niveau '+Math.round(n*100)+' / 100':'Festes Niveau · '+Math.round(n*100)+' / 100';}
hero.onchange=refreshRival;difficulty.onchange=refreshSkill;setupChoices();
const touchSettings={touchSize:[100,90,120],touchOpacity:[100,45,100],touchInset:[0,0,24]};
try{const stored=JSON.parse(storage.getItem('legendsPulseTouchV1')||'{}');for(const [key,[def,min,max]] of Object.entries(touchSettings))$(key).value=clamp(Number(stored[key])||def,min,max);}catch{}
function updateTouchSettings(save=true){
 const values=Object.fromEntries(Object.keys(touchSettings).map(key=>[key,Number($(key).value)]));
 game.style.setProperty('--touch-size',values.touchSize/100);game.style.setProperty('--touch-opacity',values.touchOpacity/100);game.style.setProperty('--touch-inset',values.touchInset+'px');
 if(save)try{storage.setItem('legendsPulseTouchV1',JSON.stringify(values));}catch{}
}
for(const key of Object.keys(touchSettings))$(key).addEventListener('input',()=>updateTouchSettings());
$('touchReset').onclick=()=>{for(const [key,[def]] of Object.entries(touchSettings))$(key).value=def;updateTouchSettings();};
updateTouchSettings(false);
function showToast(msg,duration=1.4){$('toast').textContent=msg;toastTime=duration;}
function selectedQuality(){return qualityPicker.value==='auto'?(matchMedia('(pointer:coarse)').matches||(navigator.hardwareConcurrency||4)<6?'low':'medium'):qualityPicker.value;}
function clearInput(){keys.clear();joyId=null;joystick={x:0,z:0};$('joyKnob').style.transform='';lookId=null;lookPoint=null;lookDrag=false;actionHold=false;sprintHold=false;mouseAim=false;padAim=false;aim=false;for(const k in edges)edges[k]=k==='use'?null:false;padPrev=[];}
function setBuild(on){buildMode=!!on;game.classList.toggle('build-mode',buildMode);$('build-panel').hidden=!buildMode;$('buildToggle').setAttribute('aria-pressed',String(buildMode));$('actionLabel').textContent=buildMode?'PLATZIEREN':'IMPULS';$('action').setAttribute('aria-label',buildMode?'Bauteil platzieren':'Energieimpuls');actionHold=false;}
function selectBuild(k){if(!BUILD_TYPES.includes(k))return;buildType=k;for(const b of document.querySelectorAll('[data-build]'))b.setAttribute('aria-pressed',String(b.dataset.build===k));}
function start(){
 $('error').hidden=true;
 try{quality=selectedQuality();if(!view)view=new ArenaView(canvas,quality);else view.setQuality(quality);}
 catch(e){$('error').textContent='Diese Arena benötigt WebGL. Der klassische Spielmodus bleibt im Hauptmenü verfügbar.';$('error').hidden=false;return;}
 match=makeMatch({hero:hero.value,opponent:opponent.value,difficulty:difficulty.value,history:readHistory(storage),seed:Date.now(),id:globalThis.crypto?.randomUUID?.()||String(Date.now())});
 paused=false;finishedAt=0;acc=0;last=performance.now();lastUi=0;adaptiveSamples=[];sampleAt=0;yaw=match.player.yaw;pitch=0;clearInput();setBuild(false);selectBuild('wall');rotation=0;toastTime=0;
 $('landing').hidden=true;game.hidden=false;$('pause-panel').hidden=true;$('results').hidden=true;
 $('heroName').textContent=CHARACTERS[match.player.kind].name;$('cpuName').textContent=CHARACTERS[match.cpu.kind].name+' · CPU';
 view.load(match);canvas.tabIndex=0;canvas.focus({preventScroll:true});audio?.reset();audio?.setEnabled(sound);audio?.unlock();
 showToast('PULSE ARENA · RUNDE STARTET',2);updateHud();
 game.dataset.state='playing';game.dataset.mode='pulse-arena';
}
function back(){
 clearInput();if(document.pointerLockElement)document.exitPointerLock();paused=true;match=null;audio?.reset();game.hidden=true;game.dataset.state='menu';$('landing').hidden=false;$('results').hidden=true;$('pause-panel').hidden=true;setupChoices();refreshSkill();
}
$('start').onclick=start;$('replay').onclick=start;$('quit').onclick=back;$('return').onclick=back;
function pause(on){if(!match||match.finished)return;paused=on;clearInput();if(document.pointerLockElement)document.exitPointerLock();$('pause-panel').hidden=!on;game.dataset.state=on?'paused':'playing';if(on)audio?.stop();else{audio?.unlock();last=performance.now();canvas.focus({preventScroll:true});}}
$('pause').onclick=()=>pause(true);$('resume').onclick=()=>pause(false);
$('sound').onclick=()=>{sound=!sound;audio?.setEnabled(sound);if(sound)audio?.unlock();$('sound').textContent=sound?'♪':'×';$('sound').setAttribute('aria-label',sound?'Sound ausschalten':'Sound einschalten');};
function action(){if(!match||paused||match.finished)return;if(buildMode)edges.build=true;else {actionHold=true;edges.pulse=true;}}
function pressAction(e){if(e.button!==undefined&&e.button!==0)return;e.preventDefault();lastActionPointer=performance.now();e.currentTarget.setPointerCapture?.(e.pointerId);action();}
function stopAction(){actionHold=false;}
$('action').addEventListener('pointerdown',pressAction);for(const type of ['pointerup','pointercancel','lostpointercapture'])$('action').addEventListener(type,stopAction);
$('action').addEventListener('click',e=>{if(e.detail===0&&performance.now()-lastActionPointer>400){action();if(!buildMode)setTimeout(stopAction,60);}});
$('jump').onclick=()=>{edges.jump=true;};$('interact').onclick=()=>{edges.interact=true;};$('charge').onclick=()=>{edges.recharge=true;};$('buildToggle').onclick=()=>setBuild(!buildMode);$('rotateBuild').onclick=()=>rotation=(rotation+1)%4;
$('aim').onclick=()=>{aim=!aim;$('aim').setAttribute('aria-pressed',String(aim));};
$('sprint').addEventListener('pointerdown',e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);sprintHold=true;});for(const type of ['pointerup','pointercancel','lostpointercapture'])$('sprint').addEventListener(type,()=>sprintHold=false);
for(const b of document.querySelectorAll('[data-item]'))b.onclick=()=>edges.use=b.dataset.item;
for(const b of document.querySelectorAll('[data-build]'))b.onclick=()=>selectBuild(b.dataset.build);
const joy=$('joystick');
function moveJoy(e){const r=joy.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.35),z=(e.clientY-r.top-r.height/2)/(r.height*.35),n=Math.max(1,Math.hypot(x,z));joystick={x:x/n,z:-z/n};$('joyKnob').style.transform='translate('+x/n*r.width*.25+'px,'+z/n*r.height*.25+'px)';}
joy.onpointerdown=e=>{e.preventDefault();if(joyId!=null)return;joyId=e.pointerId;joy.setPointerCapture(joyId);moveJoy(e);};
joy.onpointermove=e=>{if(e.pointerId===joyId)moveJoy(e);};
for(const type of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(type,e=>{if(e.pointerId===joyId){joyId=null;joystick={x:0,z:0};$('joyKnob').style.transform='';}});
function turn(dx,dy){yaw-=dx*.004;pitch=clamp(pitch-dy*.0028,-.31,.28);}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(!match||paused||match.finished)return;e.preventDefault();audio?.unlock();
 if(e.pointerType==='touch'){if(lookId!=null)return;lookId=e.pointerId;lookPoint=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);return;}
 if(e.button===2){mouseAim=true;return;}
 if(e.button!==0)return;
 if(document.pointerLockElement===canvas){action();return;}
 if(canvas.requestPointerLock){try{const result=canvas.requestPointerLock();result?.catch?.(()=>{});}catch{}}
 lookDrag=true;lookId=e.pointerId;lookPoint=[e.clientX,e.clientY];canvas.setPointerCapture?.(e.pointerId);action();
};
canvas.onpointermove=e=>{if(lookId===e.pointerId&&lookPoint&&document.pointerLockElement!==canvas){turn(e.clientX-lookPoint[0],e.clientY-lookPoint[1]);lookPoint=[e.clientX,e.clientY];}};
document.addEventListener('mousemove',e=>{if(match&&!paused&&document.pointerLockElement===canvas)turn(e.movementX,e.movementY);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(e.pointerId===lookId){lookId=null;lookPoint=null;lookDrag=false;}if(e.button===2)mouseAim=false;if(e.pointerType!=='touch')stopAction();});
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'){if(e.button===0)stopAction();if(e.button===2)mouseAim=false;}});
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==canvas){actionHold=false;mouseAim=false;}});
const accepted=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyE','KeyR','KeyB','KeyQ','KeyF','Digit1','Digit2','Digit3','Digit4','Escape']);
window.addEventListener('keydown',e=>{
 if(!match||match.finished||!accepted.has(e.code)||e.target instanceof HTMLSelectElement)return;
 e.preventDefault();if(e.code==='Escape'){if(!e.repeat)pause(!paused);return;}if(paused)return;keys.add(e.code);if(e.repeat)return;
 if(e.code==='Space')edges.jump=true;else if(e.code==='KeyE')edges.interact=true;else if(e.code==='KeyR')edges.recharge=true;else if(e.code==='KeyB')setBuild(!buildMode);else if(e.code==='KeyQ')rotation=(rotation+1)%4;else if(e.code==='KeyF')edges.build=true;
 else if(e.code.startsWith('Digit')){const i=Number(e.code.slice(-1))-1;if(buildMode)selectBuild(BUILD_TYPES[i]);else if(i<3)edges.use=['heal','shield','boost'][i];}
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{if(match&&!paused&&!match.finished)pause(true);else clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&match&&!match.finished)pause(true);});
function controller(dt){
 const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);if(!pad){padPrev=[];return {x:0,z:0,sprint:false,pulse:false};}
 const axis=i=>Math.abs(pad.axes[i]||0)>.15?pad.axes[i]:0,buttons=pad.buttons.map(b=>b.pressed),tap=i=>buttons[i]&&!padPrev[i];yaw-=axis(2)*dt*2.7;pitch=clamp(pitch-axis(3)*dt*1.5,-.31,.28);
 if(tap(0))edges.jump=true;if(tap(2))edges.interact=true;if(tap(1))edges.recharge=true;if(tap(3))setBuild(!buildMode);if(tap(5))rotation=(rotation+1)%4;if(tap(7)&&buildMode)edges.build=true;if(tap(9))pause(!paused);padPrev=buttons;
 return {x:axis(0),z:-axis(1),sprint:buttons[10],pulse:buttons[7]&&!buildMode,aim:buttons[6]};
}
function input(dt){
 const p=controller(dt),rx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joystick.x+p.x,
 rz=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+joystick.z+p.z;
 const sin=Math.sin(yaw),cos=Math.cos(yaw),state={x:sin*rz-cos*rx,z:cos*rz+sin*rx,yaw,pitch,sprint:sprintHold||keys.has('ShiftLeft')||keys.has('ShiftRight')||p.sprint,jump:edges.jump,interact:edges.interact,recharge:edges.recharge,use:edges.use,pulse:!buildMode&&(actionHold||p.pulse||edges.pulse),build:edges.build&&buildMode?buildType:null,rotation};
 for(const k in edges)edges[k]=k==='use'?null:false;padAim=!!p.aim;return state;
}
const mapCanvas=$('minimap'),ctx=mapCanvas.getContext('2d');
function minimap(s){
 const w=mapCanvas.width,scale=w/(LIMIT*2),p=x=>(x+LIMIT)*scale;ctx.fillStyle='#3d7869';ctx.fillRect(0,0,w,w);
 ctx.fillStyle='#8099a0';ctx.fillRect(0,p(-9.5),w,5*scale);ctx.fillRect(p(-7.4),0,4.8*scale,w);
 ctx.fillStyle='#4b929d';ctx.fillRect(p(8.5),p(7.5),17*scale,17*scale);
 for(const h of HOUSES){ctx.fillStyle='#edc68d';ctx.fillRect(p(h.x-h.w/2),p(h.z-h.d/2),h.w*scale,h.d*scale);}
 for(const [x,z] of TREES){ctx.fillStyle='#245a45';ctx.beginPath();ctx.arc(p(x),p(z),2.5,0,Math.PI*2);ctx.fill();}
 for(const b of s.builds){ctx.fillStyle='#9fc1d3';ctx.fillRect(p(b.x)-2,p(b.z)-2,4,4);}
 for(const c of s.crates)if(!c.open){ctx.fillStyle='#ffd676';ctx.fillRect(p(c.x)-2,p(c.z)-2,4,4);}
 ctx.save();ctx.fillStyle='#14526966';ctx.beginPath();ctx.rect(0,0,w,w);ctx.arc(w/2,w/2,s.zone*scale,0,Math.PI*2,true);ctx.fill('evenodd');ctx.restore();
 ctx.strokeStyle='#f4ebbd';ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(w/2,w/2,zoneRadius(Math.min(180,s.elapsed+30))*scale,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 ctx.strokeStyle='#bafff1';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(w/2,w/2,s.zone*scale,0,Math.PI*2);ctx.stroke();
 for(const [a,c] of [[s.player,'#ffffff'],[s.cpu,'#ffac80']]){ctx.fillStyle=c;ctx.beginPath();ctx.arc(p(a.x),p(a.z),4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#0e2b3c';ctx.stroke();}
}
function updateHud(){
 if(!match)return;const a=match.player,b=match.cpu,secs=Math.max(0,Math.ceil(180-match.elapsed));
 $('time').textContent=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');$('hp').style.width=clamp(a.hp,0,100)+'%';$('shield').style.width=a.shield*2+'%';$('cpuHp').style.width=clamp(b.hp,0,100)+'%';$('cpuShield').style.width=b.shield*2+'%';
 $('heroVitals').textContent=Math.ceil(a.hp)+' HP'+(a.shield?' · '+Math.ceil(a.shield)+' Schild':'');$('cpuVitals').textContent=Math.ceil(b.hp)+' HP'+(b.shield?' · '+Math.ceil(b.shield)+' Schild':'');
 $('zoneStatus').textContent=Math.hypot(a.x,a.z)>match.zone?'AUSSERHALB DER ZONE':match.elapsed<35?'ZONE STABIL':match.elapsed<165?'ZONE SCHRUMPFT':'FINALE ZONE';
 $('energyCount').textContent=a.charging>0?'…':a.charge+'/6';$('charge').disabled=a.charge===6||a.charging>0;$('charge').textContent=a.charging>0?'Lädt …':'Aufladen · R';
 [...$('battery').children].forEach((e,i)=>e.classList.toggle('empty',i>=a.charge));
 for(const k of ['heal','shield','boost']){$(k+'Count').textContent=a.inventory[k];document.querySelector('[data-item="'+k+'"]').disabled=!a.inventory[k];}
 $('materials').textContent=a.materials;const c=match.crates.find(c=>!c.open&&Math.hypot(a.x-c.x,a.z-c.z)<2.4),p=match.pickups.find(p=>p.active&&Math.hypot(a.x-p.x,a.z-p.z)<1.9);
 $('nearby').textContent=c?'E · Versorgungskiste öffnen':p?'E · Gegenstand sammeln':'';
 if(buildMode){const preview=buildPreview(match,a,buildType,rotation);$('buildState').textContent=preview.valid?preview.cost+' Material · bereit':'Platz blockiert / Material fehlt';}
 minimap(match);
}
function events(){
 for(const e of drainEvents(match)){
  view.event(e);const local=e.actor===match.player,opts={volume:local?.58:.27,pan:local?0:.2};
  if(e.type==='pulse')audio?.play('specialRelease',{...opts,character:'backu',pitch:1.4});
  else if(e.type==='tag'){audio?.play('hit',{...opts,volume:.55});if(local)showToast('ENERGIE VERLOREN',.7);else showToast('TREFFER · +1',.8);}
  else if(e.type==='jump'||e.type==='land')audio?.play(e.type,opts);
  else if(e.type==='step'&&(local||Math.hypot(e.actor.x-match.player.x,e.actor.z-match.player.z)<9))audio?.play('step',{...opts,surface:e.surface,volume:local?.28:.12});
  else if(e.type==='zone'){audio?.play('confirm',{volume:.45});showToast(e.phase===165?'FINALE ZONE':'NEUE ZONENPHASE',2.1);}
  else if(['pickup','crate','item','build','ready'].includes(e.type)){audio?.play(e.type==='build'?'ui':'confirm',opts);if(local&&e.type==='pickup')showToast(({heal:'HEILUNG',shield:'SCHILD',material:'MATERIAL +5',charge:'ENERGIE',boost:'TEMPO'})[e.kind]||'GESAMMELT');}
  else if(e.type==='charge')audio?.play('charge',opts);
 }
}
function showResult(){
 if(!match?.result)return;const r=match.result;const saved=saveResult(storage,match);game.dataset.state='finished';clearInput();if(document.pointerLockElement)document.exitPointerLock();
 $('resultTitle').textContent=r.won?'SIEG!':r.draw?'UNENTSCHIEDEN':'RUNDE BEENDET';
 $('resultSubtitle').textContent=CHARACTERS[match.player.kind].name+' · '+CHARACTERS[match.cpu.kind].name;
 $('resultStats').replaceChildren(...[[Math.floor(r.elapsed/60)+':'+String(Math.floor(r.elapsed)%60).padStart(2,'0'),'Matchdauer'],[r.tags,'Energietreffer'],[r.pulses?Math.round(100*r.tags/r.pulses)+'%':'—','Trefferquote'],[r.collected,'Gesammelt'],[r.materialCollected,'Material'],[r.itemsUsed,'Gegenstände genutzt'],[r.built,'Bauteile'],[r.hp,'Verbleibende HP'],[Math.round(r.skill*100)+'/100','CPU-Niveau']].map(([v,label])=>{const d=document.createElement('div'),b=document.createElement('b'),span=document.createElement('span');b.textContent=v;span.textContent=label;d.append(b,span);return d;}));
 $('reward').textContent=saved?'+'+r.coins+' Arena-Münzen · gespeichert':'Belohnung konnte nicht lokal gespeichert werden.';
 $('results').hidden=false;audio?.play(r.won?'win':'lose');finishedAt=performance.now();
}
function loop(t){
 requestAnimationFrame(loop);if(!match||game.hidden)return;const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;now=t/1000;
 if(!paused&&!match.finished){
  let used=false;acc=Math.min(.10,acc+dt);while(acc>=1/60){step(match,input(1/60),1/60);acc-=1/60;used=true;if(match.finished)break;}
  if(used)events();if(match.finished)showResult();
  if(toastTime>0){toastTime-=dt;if(toastTime<=0)$('toast').textContent='';}
  if(qualityPicker.value==='auto'){adaptiveSamples.push(dt);if(adaptiveSamples.length>100)adaptiveSamples.shift();if(adaptiveSamples.length===100&&t-sampleAt>4000){sampleAt=t;if(adaptiveSamples.reduce((a,b)=>a+b,0)/100>.029&&quality!=='low'){quality='low';view.setQuality(quality);}adaptiveSamples=[];}}
 }
 if(t-lastUi>85){updateHud();lastUi=t;}
 if(paused)return;
 if(match.finished&&finishedAt&&t-finishedAt>800)return;
 const preview=buildMode&&!match.finished?buildPreview(match,match.player,buildType,rotation):null;
 try{view.render(match,dt,now,yaw,pitch,aim||mouseAim||padAim,preview);game.dataset.graphics=quality;}catch(err){console.error(err);back();$('error').textContent='Die 3D-Darstellung wurde unterbrochen. Deine anderen Spielmodi sind unverändert.';$('error').hidden=false;}
}
requestAnimationFrame(loop);
