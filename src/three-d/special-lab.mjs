import {ArenaRenderer} from './renderer.mjs';
import {CHARACTERS} from './characters.mjs';
import {RELEASE} from './special-state.mjs';
const $=id=>document.getElementById(id),kinds=['backu','goldenBacku','lorenzo','hussein','timo','mischa','goonmil','wojciech','basile','sahur','michelus','meienberger','siegenthaler','hagrid'];
const labels={backu:'Aufblasen & pusten',goldenBacku:'Goldener Milchstrahl',lorenzo:'Akrobatischer Fussballkick',hussein:'Mbappé-Verwandlung',timo:'Baguette bereit / Schlag',mischa:'Flaschenwurf',goonmil:'Milchpfütze',wojciech:'Rot-weisses Projektil',basile:'Klonbeschwörung',sahur:'Boss-Spezialschlag',michelus:'Boss-Spezialschlag',meienberger:'Formel / Frucht',siegenthaler:'Käsewurf',hagrid:'Violetter Zauber / Rolle'};
const kindPicker=$('fighter'),variant=$('variant'),timeline=$('timeline'),status=$('phase');
for(const k of kinds){const opt=document.createElement('option');opt.value=k;opt.textContent=CHARACTERS[k].name;kindPicker.append(opt);}
const variants=()=>{variant.replaceChildren();const options=kindPicker.value==='hagrid'?['Zauber','Rolle']:kindPicker.value==='meienberger'?['Formel','Frucht']:['Standard'];for(const label of options){const o=document.createElement('option');o.textContent=label;variant.append(o);}variant.disabled=options.length===1;};
let renderer;try{renderer=new ArenaRenderer($('lab-stage'),$('lab-overlay'));renderer.stageChoice='training';renderer.pref='medium';renderer.setQuality();}catch(e){$('lab-error').hidden=false;$('lab-error').textContent='3D-Vorschau benötigt WebGL. Das normale Spiel bleibt im 2D-Modus verfügbar.';throw e;}
let age=0,running=true,last=performance.now(),duration=180,dir=1;
const restart=()=>{age=0;running=true;$('play').textContent='Pause';};
kindPicker.addEventListener('change',()=>{variants();restart();});variant.addEventListener('change',restart);
$('replay').onclick=restart;$('play').onclick=()=>{running=!running;$('play').textContent=running?'Pause':'Weiter';};
$('direction').onclick=()=>{dir*=-1;$('direction').textContent=dir===1?'Nach rechts':'Nach links';restart();};
timeline.oninput=()=>{age=Number(timeline.value);running=false;$('play').textContent='Weiter';};
variants();
function frameAt(k,t,now){
 const W=900,H=510,ground=425,x=dir===1?290:610,target=dir===1?650:250,release=RELEASE[k]||35;
 let f={id:'lab-main',kind:k,x,y:ground,hp:150,dir,vy:0,attackType:'l',attack:Math.max(0,150-t),attackMax:150,specialAnim:t,team:'team'};
 const projectiles=[],areas=[],fighters=[f],particles=[];
 const boss=['sahur','michelus','meienberger','siegenthaler','hagrid'].includes(k);f.team=boss?'boss':'team';
 if($('target').checked)fighters.push({id:'lab-target',kind:'trainingDummy',x:target,y:ground,hp:300,dir:-dir,team:boss?'team':'boss'});
 if(k==='hussein'){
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
 if(k==='basile'&&t>=28){for(const side of [-1,1])fighters.push({id:'clone'+side,kind:'basileClone',cloneStyle:side===1?1:0,x:f.x+side*62,y:ground,hp:20,dir,team:'team',attack:0,attackMax:0});}
 const type={lorenzo:'football',wojciech:'poland',mischa:'mischa',goonmil:'goonmil',meienberger:variant.selectedIndex===1?'fruit':'formula',siegenthaler:'cheese'}[k];
 if(type&&t>=release&&t<release+42){const p=(t-release)/42;projectiles.push({kind:type,x:f.x+(target-f.x)*p,y:ground-(k==='lorenzo'?130:kindPicker.value==='goonmil'?48:105)*(1-p)-Math.sin(p*Math.PI)*(k==='lorenzo'?100:35),vx:dir*6,age:t-release});}
 if(k==='goonmil'&&t>=release+42)areas.push({x:target,y:ground,radius:92,life:300});
 const bounds=$('lab-stage').getBoundingClientRect();
 timeline.max=duration;timeline.value=Math.min(age,duration);
 status.textContent=labels[k]+' · '+(t/60).toFixed(2)+' s';
 return{now,dt:16.67,width:W,height:H,cssWidth:bounds.width,cssHeight:bounds.height,ground,level:1,training:true,paused:true,reducedMotion:true,fighters,projectiles,areas,hearts:[],particles,hazard:null,marker:f};
}
function tick(now){requestAnimationFrame(tick);const dt=Math.min(50,now-last);last=now;if(running){age+=dt*.06*Number($('speed').value);if(age>duration){age=duration;running=false;$('play').textContent='Weiter';}}
 const frame=frameAt(kindPicker.value,age,now);if(!renderer.battle(frame)){$('lab-error').hidden=false;$('lab-error').textContent='3D-Darstellung momentan nicht verfügbar.';}
}
requestAnimationFrame(tick);
