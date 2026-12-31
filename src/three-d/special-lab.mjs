import {ArenaRenderer} from './renderer.mjs';
import {CHARACTERS} from './characters.mjs';
import {RELEASE} from './special-state.mjs';
import {labMotion,labSoundCues,LAB_MODES} from './lab-motion.mjs';
const $=id=>document.getElementById(id),kinds=['backu','goldenBacku','lorenzo','hussein','timo','mischa','goonmil','wojciech','basile','sahur','michelus','meienberger','siegenthaler','hagrid'];
const labels={backu:'Aufblasen & pusten',goldenBacku:'Goldener Luftstrahl',lorenzo:'Fallrückzieher',hussein:'Mbappé-Verwandlung',timo:'Baguette bereit / Schlag',mischa:'Flaschenwurf',goonmil:'Milchpfütze',wojciech:'Rot-weisses Projektil',basile:'Klonbeschwörung',sahur:'Boss-Spezialschlag',michelus:'Boss-Spezialschlag',meienberger:'Formel / Frucht',siegenthaler:'Käsewurf',hagrid:'Violetter Zauber / Rolle'};
const kindPicker=$('fighter'),variant=$('variant'),timeline=$('timeline'),status=$('phase');
for(const k of kinds){const opt=document.createElement('option');opt.value=k;opt.textContent=CHARACTERS[k].name;kindPicker.append(opt);}
const variants=()=>{variant.replaceChildren();const options=kindPicker.value==='hagrid'?['Zauber','Rolle']:kindPicker.value==='meienberger'?['Formel','Frucht']:['Standard'];for(const label of options){const o=document.createElement('option');o.textContent=label;variant.append(o);}variant.disabled=options.length===1||$('motion').value!=='special';};
let renderer;try{renderer=new ArenaRenderer($('lab-stage'),$('lab-overlay'));renderer.stageChoice='training';renderer.pref='medium';renderer.setQuality();}catch(e){$('lab-error').hidden=false;$('lab-error').textContent='3D-Vorschau benötigt WebGL. Das normale Spiel bleibt im 2D-Modus verfügbar.';throw e;}
let age=0,running=true,last=performance.now(),duration=180,dir=1,roundToken=0,scrubbing=false,lastCue=-1,renderedKey='';
const mode=$('motion');
$('labArena').onchange=()=>{renderer.stageChoice=$('labArena').value;renderer.camera.reset();renderedKey='';};
window.ArenaAudio?.setEnabled(false);
$('sound').onchange=()=>{window.ArenaAudio?.setEnabled($('sound').checked);if($('sound').checked)window.ArenaAudio?.unlock();else window.ArenaAudio?.stop();};
const restart=()=>{duration=mode.value!=='special'?LAB_MODES[mode.value]:kindPicker.value==='hussein'?395:kindPicker.value==='timo'?100:kindPicker.value==='hagrid'?160:180;timeline.max=duration;age=0;lastCue=-1;roundToken++;running=true;scrubbing=false;window.ArenaAudio?.reset();$('play').textContent='Pause';};
kindPicker.addEventListener('change',()=>{variants();restart();});variant.addEventListener('change',restart);mode.addEventListener('change',()=>{variants();restart();});$('camera').addEventListener('change',()=>renderer.camera.reset());
$('replay').onclick=restart;$('play').onclick=()=>{if(!running&&age>=duration){restart();return;}running=!running;scrubbing=!running;lastCue=age;if(!running)window.ArenaAudio?.stop();$('play').textContent=running?'Pause':'Weiter';};
$('direction').onclick=()=>{dir*=-1;$('direction').textContent=dir===1?'Nach rechts':'Nach links';restart();};
const seek=value=>{age=Math.max(0,Math.min(duration,value));running=false;scrubbing=true;lastCue=age;window.ArenaAudio?.stop();$('play').textContent='Weiter';};
timeline.oninput=()=>seek(Number(timeline.value));$('prevFrame').onclick=()=>seek(Math.floor(age)-1);$('nextFrame').onclick=()=>seek(Math.floor(age)+1);
variants();
function frameAt(k,t,now){
 const W=900,H=510,ground=425,x=dir===1?290:610,target=dir===1?650:250,release=RELEASE[k]||35;
 let f={id:'lab-main',kind:k,x,y:ground,hp:150,dir,vy:0,attackType:'l',attack:Math.max(0,150-t),attackMax:150,specialAnim:t,team:'team'};
 const projectiles=[],areas=[],fighters=[f],particles=[];
 const boss=['sahur','michelus','meienberger','siegenthaler','hagrid'].includes(k);f.team=boss?'boss':'team';
 if($('target').checked)fighters.push({id:'lab-target',kind:'trainingDummy',x:target,y:ground,hp:300,dir:-dir,team:boss?'team':'boss'});
 let motionOverride=null;
 if(mode.value!=='special'){
  const motionFrame=labMotion(k,mode.value,t,dir,ground);Object.assign(f,motionFrame.f);f.team=boss?'boss':'team';duration=motionFrame.duration;motionOverride=motionFrame.override;
  const opponent=fighters.find(v=>v.id==='lab-target');if(opponent&&['left','right','combo','kick','jumpKick'].includes(mode.value))opponent.x=f.x+dir*84;
 }else if(k==='hussein'){
  f.mbappeTimer=t>=72&&t<372?372-t:0;
  if(f.mbappeTimer)f.x=x+dir*Math.min(185,(t-72)*1.1);duration=395;
 }else if(k==='timo'){
  f.attackType=t>=35&&t<58?'j':'';f.attack=t>=35&&t<58?58-t:0;f.attackMax=23;f.baguetteReady=t<35;f.baguetteSwing=t>=35&&t<58;duration=100;
 }else if(k==='hagrid'){
  f.attack=0;const roll=variant.selectedIndex===1;
  const chargeEnd=roll?48:54,burstEnd=roll?96:76,recoverEnd=burstEnd+38;
  f.hagridPhase=t<chargeEnd?(roll?'charge':'spellCharge'):t<burstEnd?(roll?'roll':'spellBurst'):t<recoverEnd?(roll?'recover':'spellRecover'):'';
  f.hagridTimer=t<chargeEnd?chargeEnd-t:t<burstEnd?burstEnd-t:Math.max(0,recoverEnd-t);f.hagridDir=dir;if(roll&&t>=48&&t<96)f.x=x+dir*(t-48)*4;duration=160;
 }else duration=180;
 if(mode.value==='special'&&k==='basile'&&t>=28){for(const side of [-1,1])fighters.push({id:'clone'+side,kind:'basileClone',cloneStyle:side===1?1:0,x:f.x+side*62,y:ground,hp:20,dir,team:'team',attack:0,attackMax:0,cloneLife:Math.max(0,600-(t-28))});}
 const type={lorenzo:'football',wojciech:'poland',mischa:'mischa',goonmil:'goonmil',meienberger:variant.selectedIndex===1?'fruit':'formula',siegenthaler:'cheese'}[k];
 if(mode.value==='special'&&type&&t>=release&&t<release+42){const p=(t-release)/42;projectiles.push({kind:type,x:f.x+(k==='lorenzo'?dir*24*(1-p):0)+(target-f.x)*p,y:ground-(k==='lorenzo'?130:kindPicker.value==='goonmil'?48:105)*(1-p)-Math.sin(p*Math.PI)*(k==='lorenzo'?100:35),vx:dir*6,age:t-release});}
 if(mode.value==='special'&&k==='goonmil'&&t>=release+42)areas.push({x:target,y:ground,radius:92,life:300});
 // Lab-only impact timestamps make hit effects reproducible while scrubbing.
 const marks={left:[28],right:[28],combo:[22,49,77],kick:[33],jumpKick:[48],hit:[19],defeat:[19]};
 const lastHit=(marks[mode.value]||[]).filter(a=>a<=t).at(-1);
 const victim=['hit','defeat'].includes(mode.value)?f:fighters.find(v=>v.id==='lab-target');
 if(victim&&lastHit!==undefined){victim.labImpactAge=t-lastHit;victim.labImpactDamage=['kick','jumpKick','defeat'].includes(mode.value)?34:12;}
 const bounds=$('lab-stage').getBoundingClientRect();
 timeline.max=duration;timeline.value=Math.min(age,duration);
 status.textContent=(mode.value==='special'?labels[k]:mode.selectedOptions[0].textContent)+' · '+(t/60).toFixed(2)+' s';
 return{now:t*1000/60,dt:16.67,labMotion:true,labScrub:scrubbing,labMotionOverride:motionOverride,labClose:$('camera').value==='close',roundToken,audioEnabled:running&&$('sound').checked,width:W,height:H,cssWidth:bounds.width,cssHeight:bounds.height,ground,level:1,training:true,paused:true,reducedMotion:true,fighters,projectiles,areas,hearts:[],particles,hazard:null,marker:f};
}
function tick(now){
 requestAnimationFrame(tick);const dt=Math.min(50,now-last);last=now;
 if(running){age+=dt*.06*Number($('speed').value);if(age>duration){age=duration;running=false;scrubbing=true;$('play').textContent='Weiter';}}
 // While paused the scene is static. Don't run WebGL at 60 Hz just to
 // redraw the same frame; only redraw after a control/size change.
 const key=[roundToken,age.toFixed(4),kindPicker.value,mode.value,variant.selectedIndex,dir,$('camera').value,$('target').checked,$('labArena').value,innerWidth,innerHeight].join('|');
 if(!running&&key===renderedKey)return;
 const frame=frameAt(kindPicker.value,age,now);
 frame.dt=running?dt*Number($('speed').value):16.67;
 if(running&&$('sound').checked){
  const k=kindPicker.value,sp=mode.value==='special';
  const release=k==='hagrid'?(variant.selectedIndex===1?48:54):k==='hussein'?72:k==='timo'?35:RELEASE[k]||35;
  const cues=sp?[[0,'special'],[release,'specialRelease']]:labSoundCues(mode.value,k);
  for(const [at,type] of cues)if(lastCue<at&&at<=age)window.ArenaAudio?.play(type,{character:k,surface:'training'});
 }
 lastCue=age;
 if(!renderer.battle(frame)){$('lab-error').hidden=false;$('lab-error').textContent='3D-Darstellung momentan nicht verfügbar.';}else{renderedKey=key;$('lab-stage').dataset.motion=mode.value;$('lab-stage').dataset.animationFrame=String(Math.floor(age));}
}
requestAnimationFrame(tick);
