import {ArenaView} from './view.mjs';
import {ISLAND_REGIONS,ISLAND_POIS} from './island-world.mjs';
import {WATER_BOUNDS} from './island-water.mjs';
import {CHARACTERS} from '../three-d/characters.mjs';
import {HEROES,DIFFICULTIES,adaptSkill,unlocked,readProfile,readHistory,makeMatch,step,drainEvents,saveResult,zoneRadius,LIMIT,HOUSES,TREES,clamp,lineOfSight} from './core.mjs';
const $=id=>document.getElementById(id),game=$('game'),canvas=$('world'),audio=globalThis.ArenaAudio;
const storage=localStorage;let match=null,view=null,paused=false,quality='medium',yaw=0,pitch=0,aim=false,toastTime=0,now=0,last=0,acc=0,lastUi=0,adaptiveSamples=[],sampleAt=0,sound=true,finishedAt=0;
let padPrev=[],lastActionPointer=0,joystick={x:0,z:0},joyId=null,lookId=null,lookPoint=null,lookDrag=false,actionHold=false,sprintHold=false,slideHold=false,mouseAim=false,padAim=false;
const keys=new Set(),edges={jump:false,interact:false,recharge:false,pulse:false,use:null},reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const hero=$('hero'),opponent=$('opponent'),difficulty=$('difficulty'),qualityPicker=$('quality');
const DEFAULT_PC_BINDINGS={forward:'KeyW',backward:'KeyS',left:'KeyA',right:'KeyD',sprint:'ShiftLeft',slide:'ControlLeft',jump:'Space',aim:'KeyQ',pulse:'KeyF',interact:'KeyE',reload:'KeyR',heal:'Digit1',shield:'Digit2',boost:'Digit3'};
const BIND_TITLES={forward:'Vorwärts',backward:'Rückwärts',left:'Links',right:'Rechts',sprint:'Sprint',slide:'Rutschen',jump:'Springen',aim:'Zielen',pulse:'Energieimpuls',interact:'Sammeln',reload:'Nachladen',heal:'Heilung',shield:'Schild',boost:'Tempo'};
let bindingCapture=null,sprintToggle=false;
function loadPcSettings(){
 try{
  const raw=JSON.parse(storage.getItem('legendsPulsePcControlsV1')||'{}'),bindings={...DEFAULT_PC_BINDINGS,...(raw.bindings||{})},used=new Set();
  for(const key of Object.keys(DEFAULT_PC_BINDINGS)){
   if(typeof bindings[key]!=='string'||!bindings[key]||['Escape','Tab','F11'].includes(bindings[key])||used.has(bindings[key]))bindings[key]=DEFAULT_PC_BINDINGS[key];
   used.add(bindings[key]);
  }
  return {sensitivity:clamp(Number(raw.sensitivity)||100,50,200),sprintMode:raw.sprintMode==='toggle'?'toggle':'hold',bindings};
 }catch{return {sensitivity:100,sprintMode:'hold',bindings:{...DEFAULT_PC_BINDINGS}};}
}
const pcSettings=loadPcSettings();
function savePcSettings(){try{storage.setItem('legendsPulsePcControlsV1',JSON.stringify(pcSettings));}catch{}}
function keyName(code){
 const fixed={Space:'Leertaste',ShiftLeft:'Shift',ShiftRight:'Shift',ControlLeft:'Ctrl',ControlRight:'Ctrl',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
 if(fixed[code])return fixed[code];if(code.startsWith('Key'))return code.slice(3);if(code.startsWith('Digit'))return code.slice(5);if(code.startsWith('Numpad'))return 'Num '+code.slice(6);return code;
}
function renderPcSettings(){
 $('mouseSensitivity').value=pcSettings.sensitivity;$('mouseSensitivityValue').textContent=pcSettings.sensitivity+'%';$('sprintMode').value=pcSettings.sprintMode;
 document.querySelectorAll('[data-bind]').forEach(button=>{const actionName=button.dataset.bind;button.textContent=bindingCapture===actionName?'Taste drücken…':keyName(pcSettings.bindings[actionName]);button.classList.toggle('waiting',bindingCapture===actionName);});
 const b=pcSettings.bindings;$('keyboard-help').textContent=`${keyName(b.forward)} ${keyName(b.left)} ${keyName(b.backward)} ${keyName(b.right)} · ${keyName(b.sprint)} Sprint · ${keyName(b.slide)} Slide · ${keyName(b.aim)}/Rechtsklick Zielen · Maus links/${keyName(b.pulse)} Impuls · ${keyName(b.jump)} Springen · ${keyName(b.reload)} Nachladen · ${keyName(b.interact)} Sammeln`;
 for(const [kind,label] of [['heal','Heilung'],['shield','Schild'],['boost','Tempo']])document.querySelector('[data-item="'+kind+'"] small').textContent=keyName(b[kind])+' · '+label;
 $('reload').textContent='Nachladen · '+keyName(b.reload);
}
function assignPcBinding(actionName,code){
 if(!code||['Escape','Tab','F11'].includes(code)){bindingCapture=null;renderPcSettings();$('pcSettingsHint').textContent='Diese Taste ist reserviert. Andere Taste wählen.';return;}
 const previous=pcSettings.bindings[actionName],other=Object.keys(pcSettings.bindings).find(k=>k!==actionName&&pcSettings.bindings[k]===code);
 if(other)pcSettings.bindings[other]=previous;pcSettings.bindings[actionName]=code;bindingCapture=null;savePcSettings();renderPcSettings();$('pcSettingsHint').textContent=BIND_TITLES[actionName]+' ist jetzt '+keyName(code)+'.';
}
document.querySelectorAll('[data-bind]').forEach(button=>button.addEventListener('click',()=>{bindingCapture=button.dataset.bind;renderPcSettings();$('pcSettingsHint').textContent='Neue Taste für '+BIND_TITLES[bindingCapture]+' drücken · Esc bricht ab.';}));
$('mouseSensitivity').addEventListener('input',()=>{pcSettings.sensitivity=clamp(Number($('mouseSensitivity').value),50,200);savePcSettings();renderPcSettings();});
$('sprintMode').addEventListener('change',()=>{pcSettings.sprintMode=$('sprintMode').value;sprintToggle=false;savePcSettings();});
$('pcReset').onclick=()=>{pcSettings.sensitivity=100;pcSettings.sprintMode='hold';pcSettings.bindings={...DEFAULT_PC_BINDINGS};bindingCapture=null;savePcSettings();renderPcSettings();$('pcSettingsHint').textContent='PC-Steuerung zurückgesetzt.';};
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
updateTouchSettings(false);renderPcSettings();
function showToast(msg,duration=1.4){$('toast').textContent=msg;toastTime=duration;}
function selectedQuality(){if(qualityPicker.value!=='auto')return qualityPicker.value;const mobile=matchMedia('(pointer:coarse)').matches||/iPhone|iPod|Android/i.test(navigator.userAgent);const cores=navigator.hardwareConcurrency||4;const memory=navigator.deviceMemory||0;return mobile?(cores>=6&&memory>=4?'medium':'low'):(cores<6?'low':'medium');}
function clearInput(){bindingCapture=null;renderPcSettings();keys.clear();joyId=null;joystick={x:0,z:0};$('joyKnob').style.transform='';lookId=null;lookPoint=null;lookDrag=false;actionHold=false;sprintHold=false;slideHold=false;sprintToggle=false;mouseAim=false;padAim=false;aim=false;$('aim').setAttribute('aria-pressed','false');for(const k in edges)edges[k]=k==='use'?null:false;padPrev=[];}
function start(){
 $('error').hidden=true;
 try{quality=selectedQuality();if(!view)view=new ArenaView(canvas,quality);else view.setQuality(quality);}
 catch(e){$('error').textContent='Diese Arena benötigt WebGL. Der klassische Spielmodus bleibt im Hauptmenü verfügbar.';$('error').hidden=false;return;}
 match=makeMatch({hero:hero.value,opponent:opponent.value,difficulty:difficulty.value,history:readHistory(storage),seed:Date.now(),id:globalThis.crypto?.randomUUID?.()||String(Date.now())});
 paused=false;finishedAt=0;acc=0;last=performance.now();lastUi=0;adaptiveSamples=[];sampleAt=0;yaw=match.player.yaw;pitch=0;clearInput();toastTime=0;
 $('landing').hidden=true;game.hidden=false;$('pause-panel').hidden=true;$('results').hidden=true;
 $('heroName').textContent=CHARACTERS[match.player.kind].name;$('cpuName').textContent=CHARACTERS[match.cpu.kind].name+' · CPU';
 view.load(match);game.dataset.cpuModelReady=String(!!view.models?.[1]?.root?.visible&&view.models[1].root.parent===view.actors);canvas.tabIndex=0;canvas.focus({preventScroll:true});audio?.reset();audio?.setEnabled(sound);audio?.unlock();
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
function action(){if(!match||paused||match.finished)return;actionHold=true;edges.pulse=true;}
function pressAction(e){if(e.button!==undefined&&e.button!==0)return;e.preventDefault();lastActionPointer=performance.now();e.currentTarget.setPointerCapture?.(e.pointerId);action();}
function stopAction(){actionHold=false;}
$('action').addEventListener('pointerdown',pressAction);for(const type of ['pointerup','pointercancel','lostpointercapture'])$('action').addEventListener(type,stopAction);
$('action').addEventListener('click',e=>{if(e.detail===0&&performance.now()-lastActionPointer>400){action();setTimeout(stopAction,60);}});
$('jump').onclick=()=>{edges.jump=true;};$('interact').onclick=()=>{edges.interact=true;};$('reload').onclick=()=>{edges.recharge=true;};$('reload-touch').onclick=()=>{edges.recharge=true;};
$('aim').onclick=()=>{aim=!aim;$('aim').setAttribute('aria-pressed',String(aim));};
$('sprint').addEventListener('pointerdown',e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);sprintHold=true;});for(const type of ['pointerup','pointercancel','lostpointercapture'])$('sprint').addEventListener(type,()=>sprintHold=false);
$('slide').addEventListener('pointerdown',e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);slideHold=true;});for(const type of ['pointerup','pointercancel','lostpointercapture'])$('slide').addEventListener(type,()=>slideHold=false);
for(const b of document.querySelectorAll('[data-item]'))b.onclick=()=>edges.use=b.dataset.item;
const joy=$('joystick');
function moveJoy(e){const r=joy.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.35),z=(e.clientY-r.top-r.height/2)/(r.height*.35),n=Math.max(1,Math.hypot(x,z));joystick={x:x/n,z:-z/n};$('joyKnob').style.transform='translate('+x/n*r.width*.25+'px,'+z/n*r.height*.25+'px)';}
joy.onpointerdown=e=>{e.preventDefault();if(joyId!=null)return;joyId=e.pointerId;joy.setPointerCapture(joyId);moveJoy(e);};
joy.onpointermove=e=>{if(e.pointerId===joyId)moveJoy(e);};
for(const type of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(type,e=>{if(e.pointerId===joyId){joyId=null;joystick={x:0,z:0};$('joyKnob').style.transform='';}});
function turn(dx,dy){const sensitivity=pcSettings.sensitivity/100;yaw-=dx*.004*sensitivity;pitch=clamp(pitch-dy*.0028*sensitivity,-.31,.28);}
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
window.addEventListener('keydown',e=>{
 if(bindingCapture){
  e.preventDefault();if(e.code==='Escape'){bindingCapture=null;renderPcSettings();$('pcSettingsHint').textContent='Tastenänderung abgebrochen.';}else assignPcBinding(bindingCapture,e.code);return;
 }
 if(!match||match.finished||e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;
 if(e.code==='Escape'){if(!e.repeat)pause(!paused);return;}
 const actionName=Object.keys(pcSettings.bindings).find(k=>pcSettings.bindings[k]===e.code);if(!actionName||paused)return;
 e.preventDefault();
 if(actionName==='sprint'&&pcSettings.sprintMode==='toggle'){if(!e.repeat)sprintToggle=!sprintToggle;return;}
 keys.add(e.code);if(e.repeat)return;
 if(actionName==='jump')edges.jump=true;
 else if(actionName==='interact')edges.interact=true;
 else if(actionName==='reload')edges.recharge=true;
 else if(actionName==='aim'){aim=!aim;$('aim').setAttribute('aria-pressed',String(aim));}
 else if(['heal','shield','boost'].includes(actionName))edges.use=actionName;
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{if(match&&!paused&&!match.finished)pause(true);else clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&match&&!match.finished)pause(true);});
function controller(dt){
 const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);if(!pad){padPrev=[];return {x:0,z:0,sprint:false,pulse:false};}
 const axis=i=>Math.abs(pad.axes[i]||0)>.15?pad.axes[i]:0,buttons=pad.buttons.map(b=>b.pressed),tap=i=>buttons[i]&&!padPrev[i];yaw-=axis(2)*dt*2.7;pitch=clamp(pitch-axis(3)*dt*1.5,-.31,.28);
 if(tap(0))edges.jump=true;if(tap(2))edges.interact=true;if(tap(1))edges.recharge=true;if(tap(3))aim=!aim;if(tap(9))pause(!paused);padPrev=buttons;
 return {x:axis(0),z:-axis(1),sprint:buttons[10],slide:buttons[5],pulse:buttons[7],aim:buttons[6]||aim};
}
function input(dt){
 const p=controller(dt),b=pcSettings.bindings,rx=(keys.has(b.right)?1:0)-(keys.has(b.left)?1:0)+joystick.x+p.x,
 rz=(keys.has(b.forward)?1:0)-(keys.has(b.backward)?1:0)+joystick.z+p.z;
 const sin=Math.sin(yaw),cos=Math.cos(yaw),fire=view?.getAimAngles?.(match.player)||{yaw,pitch},aiming=aim||mouseAim||padAim||p.aim,state={x:sin*rz-cos*rx,z:cos*rz+sin*rx,yaw,pitch,fireYaw:fire.yaw,firePitch:fire.pitch,aim:aiming,sprint:sprintHold||(pcSettings.sprintMode==='toggle'?sprintToggle:keys.has(b.sprint))||p.sprint,slide:slideHold||keys.has(b.slide)||p.slide,jump:edges.jump,interact:edges.interact,recharge:edges.recharge,use:edges.use,pulse:actionHold||keys.has(b.pulse)||p.pulse||edges.pulse};
 for(const k in edges)edges[k]=k==='use'?null:false;padAim=!!p.aim;return state;
}
let waypoint=null;
const mapWrap=$('map-wrap'),mapToggle=$('map-toggle');
function toggleFullMap(force){const open=force??!mapWrap.classList.contains('expanded');mapWrap.classList.toggle('expanded',open);mapToggle.setAttribute('aria-pressed',String(open));mapToggle.setAttribute('aria-label',open?'Inselkarte schliessen':'Inselkarte öffnen');}
mapToggle.addEventListener('click',()=>toggleFullMap());
const mapCanvas=$('minimap'),ctx=mapCanvas.getContext('2d');
function minimap(s){
 const w=mapCanvas.width,scale=w/(LIMIT*2),p=(x,z)=>({x:(x+LIMIT)*scale,y:(z+LIMIT)*scale});
 ctx.clearRect(0,0,w,w);
 ctx.fillStyle='#477b68';ctx.fillRect(0,0,w,w);
 // Region overlays use the same centres and radii as the island world.
 const regionColors={highlands:'#b8d4d5',works:'#778b99',wildwood:'#315e47',coast:'#d7c18e',meadow:'#8eae69',town:'#a4a9a2'};
 for(const region of ISLAND_REGIONS){
  const q=p(region.x,region.z);ctx.beginPath();ctx.arc(q.x,q.y,region.radius*scale,0,Math.PI*2);
  ctx.fillStyle=regionColors[region.id]||'#789b7d';ctx.globalAlpha=.48;ctx.fill();ctx.globalAlpha=1;
 }
 const waterPoint=p(WATER_BOUNDS.x,WATER_BOUNDS.z);ctx.beginPath();ctx.ellipse(waterPoint.x,waterPoint.y,WATER_BOUNDS.rx*scale,WATER_BOUNDS.rz*scale,0,0,Math.PI*2);ctx.fillStyle='#438fa7';ctx.globalAlpha=.86;ctx.fill();ctx.globalAlpha=1;
 // Existing central roads, plotted in world coordinates.
 ctx.strokeStyle='#87949a';ctx.lineWidth=Math.max(3,4.8*scale);ctx.lineCap='round';
 ctx.beginPath();let a=p(-29.5,-7),b=p(29.5,-7);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
 a=p(-5,-29);b=p(-5,29);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
 // POIs are projected from the same coordinates used by the 3D island.
 for(const poi of ISLAND_POIS){
  const q=p(poi.x,poi.z);ctx.fillStyle='#f4edcf';ctx.strokeStyle='#263b42';ctx.lineWidth=1.4;
  ctx.beginPath();ctx.arc(q.x,q.y,4.1,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.font='bold 8px system-ui';ctx.textAlign='center';ctx.lineWidth=2.5;ctx.strokeStyle='#233b3c';
  ctx.strokeText(poi.name,q.x,q.y-6);ctx.fillStyle='#fff7df';ctx.fillText(poi.name,q.x,q.y-6);
 }
 if(waypoint){
  const q=p(waypoint.x,waypoint.z),player=p(s.player.x,s.player.z);
  ctx.save();ctx.strokeStyle='#ffe28a';ctx.fillStyle='#ffe28a';ctx.lineWidth=2;
  ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(player.x,player.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(q.x,q.y,6,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(q.x-4,q.y);ctx.lineTo(q.x+4,q.y);ctx.moveTo(q.x,q.y-4);ctx.lineTo(q.x,q.y+4);ctx.stroke();ctx.restore();
 }
 for(const h of HOUSES){
  const q=p(h.x-h.w/2,h.z-h.d/2);ctx.fillStyle='#eac995';ctx.fillRect(q.x,q.y,h.w*scale,h.d*scale);
 }
 for(const [x,z] of TREES){const q=p(x,z);ctx.fillStyle='#214d3c';ctx.beginPath();ctx.arc(q.x,q.y,2.2,0,Math.PI*2);ctx.fill();}
 for(const c of s.crates)if(!c.open){const q=p(c.x,c.z);ctx.fillStyle='#ffd676';ctx.fillRect(q.x-2,q.y-2,4,4);}
 ctx.save();ctx.fillStyle='#14526966';ctx.beginPath();ctx.rect(0,0,w,w);ctx.arc(w/2,w/2,s.zone*scale,0,Math.PI*2,true);ctx.fill('evenodd');ctx.restore();
 ctx.strokeStyle='#f4ebbd';ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(w/2,w/2,zoneRadius(Math.min(180,s.elapsed+30))*scale,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 ctx.strokeStyle='#bafff1';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(w/2,w/2,s.zone*scale,0,Math.PI*2);ctx.stroke();
 for(const [actor,color] of [[s.player,'#ffffff'],[s.cpu,'#ffac80']]){
  const q=p(actor.x,actor.z);ctx.fillStyle=color;ctx.beginPath();ctx.arc(q.x,q.y,4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#0e2b3c';ctx.stroke();
  if(actor===s.player){ctx.strokeStyle='#ffffff';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(q.x+Math.sin(actor.yaw)*10,q.y+Math.cos(actor.yaw)*10);ctx.stroke();}
 }
}

mapCanvas.addEventListener('click',event=>{
 if(!match)return;const rect=mapCanvas.getBoundingClientRect(),scale=mapCanvas.width/(LIMIT*2);
 const x=(event.clientX-rect.left)/rect.width*mapCanvas.width,z=(event.clientY-rect.top)/rect.height*mapCanvas.height;
 const target={x:x/scale-LIMIT,z:z/scale-LIMIT};if(waypoint&&Math.hypot(waypoint.x-target.x,waypoint.z-target.z)<2.5){waypoint=null;showToast('WEGPUNKT ENTFERNT',.9);}else{waypoint=target;showToast('WEGPUNKT GESETZT',.9);}updateHud();
});
mapCanvas.addEventListener('contextmenu',event=>{
 event.preventDefault();if(waypoint){waypoint=null;showToast('WEGPUNKT ENTFERNT',.9);updateHud();}
});

function updateHud(){
 if(!match)return;const a=match.player,b=match.cpu,secs=Math.max(0,Math.ceil(180-match.elapsed));
 $('time').textContent=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');$('hp').style.width=clamp(a.hp,0,100)+'%';$('shield').style.width=a.shield*2+'%';$('cpuHp').style.width=clamp(b.hp,0,100)+'%';$('cpuShield').style.width=b.shield*2+'%';
 $('heroVitals').textContent=Math.ceil(a.hp)+' HP'+(a.shield?' · '+Math.ceil(a.shield)+' Schild':'');$('cpuVitals').textContent=Math.ceil(b.hp)+' HP'+(b.shield?' · '+Math.ceil(b.shield)+' Schild':'');
 $('stamina').style.width=clamp(a.stamina,0,100)+'%';$('staminaLabel').textContent=(a.diving?'TAUCHEN':a.swimming?'SCHWIMMEN':a.sprinting?'SPRINT':a.sliding?'SLIDE':a.crouching?'CROUCH':'AUSDAUER')+' · '+Math.round(a.stamina)+'%';$('slide').querySelector('small').textContent=a.swimming?'Tauchen':'Slide';$('slide').setAttribute('aria-label',a.swimming?'Tauchen':'Rutschen');game.dataset.movementState=a.moveState;game.dataset.playerSliding=String(!!a.sliding);game.dataset.playerSpeed=Math.hypot(a.vx,a.vz).toFixed(2);
 $('zoneStatus').textContent=Math.hypot(a.x,a.z)>match.zone?'AUSSERHALB DER ZONE':match.elapsed<35?'ZONE STABIL':match.elapsed<165?'ZONE SCHRUMPFT':'FINALE ZONE';
 $('energyCount').textContent=a.charging>0?'…':a.charge+'/6';$('reload').disabled=a.charge===6||a.charging>0;$('reload-touch').disabled=a.charge===6||a.charging>0;$('reload').textContent=a.charging>0?'Lädt …':'Nachladen · '+keyName(pcSettings.bindings.reload);
 [...$('battery').children].forEach((e,i)=>e.classList.toggle('empty',i>=a.charge));
 for(const k of ['heal','shield','boost']){$(k+'Count').textContent=a.inventory[k];document.querySelector('[data-item="'+k+'"]').disabled=!a.inventory[k];}
 const d=match.doors.find(d=>Math.hypot(a.x-d.x,a.z-d.z)<2.4),c=match.crates.find(c=>!c.open&&Math.hypot(a.x-c.x,a.z-c.z)<2.4),p=match.pickups.find(p=>p.active&&Math.hypot(a.x-p.x,a.z-p.z)<1.9);
 $('nearby').textContent=d?keyName(pcSettings.bindings.interact)+' · Tür '+(d.open?'schliessen · zurücktreten':'öffnen'):c?keyName(pcSettings.bindings.interact)+' · Versorgungskiste öffnen':p?keyName(pcSettings.bindings.interact)+' · Gegenstand sammeln':a.swimming?(a.diving?'Tauchen · loslassen zum Auftauchen':'Ctrl halten · Tauchen') :'';
 $('crosshair').classList.toggle('aiming',aim||mouseAim||padAim);$('crosshair').classList.toggle('hit',match.cpu.flash>0);
 const marker=$('enemy-marker'),projected=view?.projectActor?.(b),visible=projected?.visible&&lineOfSight(match,a,b)&&!b.defeated;
 marker.hidden=!visible;if(visible){marker.style.left=projected.x+'px';marker.style.top=projected.y+'px';$('enemy-marker-name').textContent=CHARACTERS[b.kind].name;$('enemy-marker-hp').style.width=clamp(b.hp,0,100)+'%';}
 minimap(match);
 $('map-wrap').querySelector('span').textContent=waypoint?'WEGPUNKT · '+Math.round(Math.hypot(waypoint.x-a.x,waypoint.z-a.z))+' M':'INSELKARTE · KLICKEN: ZIEL';
}
function events(){
 for(const e of drainEvents(match)){
  view.event(e);const local=e.actor===match.player,opts={volume:local?.58:.27,pan:local?0:.2};
  if(e.type==='pulse')audio?.play('specialRelease',{...opts,character:'backu',pitch:1.4});
  else if(e.type==='tag'){audio?.play('hit',{...opts,volume:.55});if(local)showToast('ENERGIE VERLOREN',.7);else showToast('TREFFER · +1',.8);}
  else if(e.type==='jump'||e.type==='land')audio?.play(e.type,opts);
  else if(e.type==='step'&&(local||Math.hypot(e.actor.x-match.player.x,e.actor.z-match.player.z)<9))audio?.play('step',{...opts,surface:e.surface,volume:local?.28:.12});
  else if(e.type==='zone'){audio?.play('confirm',{volume:.45});showToast(e.phase===165?'FINALE ZONE':'NEUE ZONENPHASE',2.1);}
  else if(['pickup','crate','item','ready','door'].includes(e.type)){audio?.play('confirm',opts);if(local&&e.type==='pickup')showToast(({heal:'HEILUNG',shield:'SCHILD',charge:'ENERGIE AUFGELADEN',boost:'TEMPO'})[e.kind]||'GESAMMELT');}
  else if(e.type==='charge')audio?.play('charge',opts);
 }
}
function showResult(){
 if(!match?.result)return;const r=match.result;const saved=saveResult(storage,match);game.dataset.state='finished';clearInput();if(document.pointerLockElement)document.exitPointerLock();
 $('resultTitle').textContent=r.won?'SIEG!':r.draw?'UNENTSCHIEDEN':'RUNDE BEENDET';
 $('resultSubtitle').textContent=CHARACTERS[match.player.kind].name+' · '+CHARACTERS[match.cpu.kind].name;
 $('resultStats').replaceChildren(...[[Math.floor(r.elapsed/60)+':'+String(Math.floor(r.elapsed)%60).padStart(2,'0'),'Matchdauer'],[r.tags,'Treffer'],[r.pulses?Math.round(100*r.tags/r.pulses)+'%':'—','Trefferquote'],[r.collected,'Gesammelt'],[r.itemsUsed,'Items genutzt'],[r.hp,'Verbleibende HP'],[Math.round(r.skill*100)+'/100','CPU-Niveau']].map(([v,label])=>{const d=document.createElement('div'),b=document.createElement('b'),span=document.createElement('span');b.textContent=v;span.textContent=label;d.append(b,span);return d;}));
 $('reward').textContent=saved?'+'+r.coins+' Arena-Münzen · gespeichert':'Belohnung konnte nicht lokal gespeichert werden.';
 $('results').hidden=false;audio?.play(r.won?'win':'lose');finishedAt=performance.now();
}
function loop(t){
 requestAnimationFrame(loop);if(!match||game.hidden)return;const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;now=t/1000;
 if(!paused&&!match.finished){
  let used=false;acc=Math.min(.10,acc+dt);while(acc>=1/60){step(match,input(1/60),1/60);acc-=1/60;used=true;if(match.finished)break;}
  if(used)events();if(match.finished)showResult();
  if(toastTime>0){toastTime-=dt;if(toastTime<=0)$('toast').textContent='';}
  if(qualityPicker.value==='auto'){adaptiveSamples.push(dt);if(adaptiveSamples.length>100)adaptiveSamples.shift();if(adaptiveSamples.length===100&&t-sampleAt>4000){sampleAt=t;const average=adaptiveSamples.reduce((a,b)=>a+b,0)/adaptiveSamples.length;if(average>.029&&quality!=='low'){quality='low';view.setQuality(quality);game.dataset.graphics=quality;}else if(average<.018&&quality==='low'&&t-sampleAt>12000){quality=matchMedia('(pointer:coarse)').matches?'medium':'high';view.setQuality(quality);game.dataset.graphics=quality;}adaptiveSamples=[];}}
 }
 if(t-lastUi>85){updateHud();lastUi=t;}
 if(paused)return;
 if(match.finished&&finishedAt&&t-finishedAt>800)return;
 try{view.render(match,dt,now,yaw,pitch,aim||mouseAim||padAim);game.dataset.graphics=quality;}catch(err){console.error(err);back();$('error').textContent='Die 3D-Darstellung wurde unterbrochen. Deine anderen Spielmodi sind unverändert.';$('error').hidden=false;}
}
requestAnimationFrame(loop);
