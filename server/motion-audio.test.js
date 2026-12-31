import test from 'node:test';
import assert from 'node:assert/strict';
import {MotionTracker,gaitFoot,shortestAngle,attackCurve} from '../src/three-d/motion.mjs';
import {createCharacter,CHARACTERS} from '../src/three-d/characters.mjs';
import {animate} from '../src/three-d/animation.mjs';
import {labMotion,LAB_MODES} from '../src/three-d/lab-motion.mjs';
import {T} from '../src/three-d/geometry.mjs';
import audio from '../arena-audio.js';
const frame={now:0,dt:1000/60,width:960,height:540,ground:420};
const fighter={kind:'backu',x:200,y:420,dir:1,hp:150,attack:0,attackType:'',attackMax:0,vy:0};
function tick(model,i,changes={},dt=1000/60){const f=Object.freeze({...fighter,...changes});model.root.position.set((f.x-frame.width/2)/64,(frame.ground-f.y)/(64*Math.cos(.34)),0);const pose=animate(model,f,{...frame,dt,now:i*dt});model.root.updateMatrixWorld(true);return pose;}
test('stance foot stays planted as actual world position advances, both directions',()=>{
 for(const dir of [-1,1]){
  const m=createCharacter('backu');let previous=null,max=0,n=0,steps=0;
  for(let i=0;i<110;i++){
   tick(m,i,{x:480+dir*i*3.4,dir});
   const g=gaitFoot(m.motion.phase,m.motion.cycle,dir),foot=m.legs[0][2].getWorldPosition(new T.Vector3());
   if(i>24&&g.plant&&previous?.phase>.06&&previous.phase<.5&&g.x!==previous.g.x&&g.plant&&g.x*dir>-.25){max=Math.max(max,Math.abs(foot.x-previous.foot.x));n++;}
   steps+=m.motion.contacts.filter(e=>e.type==='step').length;previous={phase:m.motion.phase,foot,g};
  }
  assert.ok(n>25);assert.ok(max<.035,'stance skating '+max);assert.ok(steps>=7&&steps<=15,'step contacts '+steps);
 }
});
test('rapid direction changes take a short visual arc, do not change input or drift indefinitely',()=>{
 const m=createCharacter('lorenzo');let x=400;
 for(let i=0;i<20;i++){x+=3;tick(m,i,{kind:'lorenzo',x,dir:1});}
 const positive=m.root.rotation.y;assert.ok(positive>.85);
 x-=3;tick(m,20,{kind:'lorenzo',x,dir:1});assert.equal(m.motion.facing,-1);
 assert.ok(m.root.rotation.y<positive&&m.root.rotation.y>-.95);
 for(let i=21;i<38;i++){x-=3;tick(m,i,{kind:'lorenzo',x,dir:1});}
 assert.ok(Math.abs(shortestAngle(m.root.rotation.y,-.95))<.015);
 for(let i=38;i<68;i++)tick(m,i,{kind:'lorenzo',x,dir:1});
 assert.ok(m.motion.weight<.01);assert.equal(m.motion.contacts.length,0);
});
test('distance phase and contact count are independent of frame rate',()=>{
 const runs=[30,60,120].map(hz=>{const m=new MotionTracker();let step=0;
  for(let i=0;i<=2*hz;i++){m.sample({...fighter,x:200+i*204/hz},{...frame,dt:1000/hz,now:i*1000/hz},.85);step+=m.contacts.filter(e=>e.type==='step').length;}
  return{phase:m.phase,step};
 });assert.ok(Math.abs(runs[0].phase-runs[2].phase)<.001);assert.equal(runs[0].step,runs[2].step);
});
test('stationary, air, paused and teleported entities do not create phantom steps',()=>{
 const m=new MotionTracker();m.sample(fighter,frame,1);
 for(let i=0;i<61;i++){m.sample(fighter,frame,1);assert.equal(m.contacts.length,0);}
 m.sample({...fighter,x:750},frame,1);assert.equal(m.contacts.length,0);assert.equal(m.weight,0);
 m.sample({...fighter,x:753,y:300},frame,1);assert.ok(m.contacts.some(e=>e.type==='jump'));
 for(let i=0;i<20;i++){m.sample({...fighter,x:754+i*2,y:300},frame,1);assert.equal(m.contacts.filter(e=>e.type==='step').length,0);}
 m.sample({...fighter,x:795},frame,1);assert.equal(m.contacts.filter(e=>e.type==='land').length,1);
 m.sample({...fighter,x:798},{...frame,paused:true},1);assert.equal(m.contacts.length,0);
});
test('accepted punches alternate visible arms and Timo keeps the baguette arm',()=>{
 const m=createCharacter('backu');
 tick(m,0);let pose=tick(m,1,{attackType:'j',attackMax:23,attack:13});
 assert.equal(m.motion.attackSide,0);assert.ok(pose.arms[0][0]<pose.arms[1][0]);
 tick(m,2);pose=tick(m,3,{attackType:'j',attackMax:23,attack:13});
 assert.equal(m.motion.attackSide,1);assert.ok(pose.arms[1][0]<pose.arms[0][0]);
 const t=createCharacter('timo');tick(t,1,{kind:'timo',attackType:'j',attackMax:23,attack:13,baguetteSwing:true});
 assert.equal(t.motion.attackSide,1);
 for(const type of ['j','k','q']){assert.equal(attackCurve(0,type),0);assert.equal(attackCurve(1,type),0);assert.ok(attackCurve(.45,type)>.98);}
});
test('all available rigs stay finite across starts, stops, reversals, jumps and attacks',()=>{
 for(const kind of Object.keys(CHARACTERS).filter(k=>k!=='trainingDummy')){
  const m=createCharacter(kind);let x=360;
  for(let i=0;i<80;i++){
   const dir=i<20?1:-1;if(i<40)x+=dir*3.4;
   const changes={kind,x,dir,y:i>=45&&i<55?420-80*Math.sin(Math.PI*(i-45)/10):420,vy:i<50?-5:5};
   if(i>=55&&i<73)Object.assign(changes,{attackType:'k',attackMax:34,attack:34-(i-55)});
   tick(m,i,changes);m.root.traverse(o=>assert.ok([...o.position.toArray(),...o.quaternion.toArray()].every(Number.isFinite),kind));
  }
 }
});
test('lab modes generate explicit, deterministic preview-only states',()=>{
 for(const kind of Object.keys(CHARACTERS).filter(x=>x!=='trainingDummy'))for(const [mode,duration] of Object.entries(LAB_MODES))for(const dir of [-1,1]){
  const a=labMotion(kind,mode,duration*.4,dir);assert.equal(a.duration,duration);assert.ok(Number.isFinite(a.f.x)&&Number.isFinite(a.f.y));assert.deepEqual(a,labMotion(kind,mode,duration*.4,dir));
 }
 assert.equal(labMotion('backu','left',28,1).override.attackSide,0);
 assert.equal(labMotion('backu','right',28,1).override.attackSide,1);
 assert.ok(labMotion('backu','turn',80,1).override.travelDir<0);
});
test('procedural Foley is finite, bounded, distinct by action, ability and variant',()=>{
 const all=Object.keys(audio.groups),signatures=new Set();
 for(const type of all){
  const a=audio.sample(type,{variant:0}),b=audio.sample(type,{variant:1});
  assert.ok(a.length>500&&a.length<15000,type);assert.ok(a.every(x=>Number.isFinite(x)&&Math.abs(x)<=.84),type);
  assert.ok(a.some(x=>Math.abs(x)>.015),type);assert.notDeepEqual(a,b,type);
  signatures.add(a.length+':'+a.slice(500,540).join(','));
  assert.ok(Math.abs(a[0])<.001&&Math.abs(a.at(-1))<.015,type+' edges');
 }
 assert.equal(signatures.size,all.length);
 const special=new Set(Object.keys(audio.abilities).map(character=>audio.sample('specialRelease',{character}).slice(500,540).join(',')));
 assert.equal(special.size,14);
 assert.notDeepEqual(audio.sample('step',{surface:'forest'}),audio.sample('step',{surface:'rooftop'}));
});
function mockContext(){
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;}}),node=()=>({connect(){},disconnect(){}});
 return{state:'suspended',sampleRate:8000,currentTime:0,destination:{},async resume(){this.state='running';},
 createGain(){return{...node(),gain:param()};},createDynamicsCompressor(){return{...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};},
 createStereoPanner(){return{...node(),pan:param()};},createBuffer(_,n){return{length:n,copyToChannel(){}};},
 createBufferSource(){return{...node(),playbackRate:param(),start(){},stop(){this.onended?.();}};}
 };
}
test('audio requires unlock, honors volumes and mute, deduplicates events and bounds voices',async()=>{
 const storage=new Map(),a=new audio.AudioManager({contextFactory:mockContext,storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 assert.equal(a.play('hit'),false);assert.equal(await a.unlock(),true);
 assert.equal(a.play('box',{eventId:1}),true);assert.equal(a.play('box',{eventId:1}),false);
 assert.equal(a.stats.byType.hit,undefined);
 assert.equal(a.play('hit',{eventId:2}),true);
 for(let i=0;i<40;i++)a.play('step');
 assert.ok(a.voices.size<=20);assert.ok(a.stats.dropped>0);
 assert.equal(a.play('heavy'),true);assert.ok(a.voices.size<=20);
 a.setVolume('combat',0);assert.equal(a.play('hit'),false);
 a.setEnabled(false);assert.equal(a.voices.size,0);assert.equal(a.play('ui'),false);
 assert.equal(await a.unlock(),false);
 a.setEnabled(true);a.setVolume('combat',.6);assert.equal(a.play('hit'),true);
 a.reset();assert.equal(a.events.size,0);assert.equal(a.voices.size,0);
});
test('turn foot placement blends over several frames and lab scrub shows intermediate turn angles',()=>{
 const m=createCharacter('backu');let x=400;
 for(let i=0;i<25;i++){x+=3.4;tick(m,i,{x});}
 const before=m.legs.map(l=>l[2].getWorldPosition(new T.Vector3()));
 x-=3.4;tick(m,25,{x,dir:-1});const after=m.legs.map(l=>l[2].getWorldPosition(new T.Vector3()));
 assert.ok(after.every((v,i)=>v.distanceTo(before[i])<.30));
 assert.ok(Math.abs(labMotion('backu','turn',64,1).override.displayYaw)<.1);
});
test('direction reversal and abrupt stop emit one quiet pivot cue each, not repeat cues at rest',()=>{
 const m=new MotionTracker();let x=300;m.sample({...fighter,x},frame,1);
 for(let i=0;i<18;i++){x+=3.4;m.sample({...fighter,x},frame,1);}
 x-=3.4;m.sample({...fighter,x},frame,1);assert.equal(m.contacts.filter(e=>e.type==='turn').length,1);
 for(let i=0;i<8;i++){x-=3.4;m.sample({...fighter,x},frame,1);}
 let stops=0;for(let i=0;i<10;i++){m.sample({...fighter,x},frame,1);stops+=m.contacts.filter(e=>e.type==='turn').length;}assert.equal(stops,1);
});

test('120 Hz rendering of a 60 Hz simulation does not produce false stop sounds or reset the stride',()=>{
 const m=new MotionTracker(),dt=1000/120;let x=300,turns=0,steps=0;for(let i=0;i<240;i++){if(i%2===0)x+=3.4;m.sample({...fighter,x},{...frame,dt,now:i*dt},.85);turns+=m.contacts.filter(e=>e.type==='turn').length;steps+=m.contacts.filter(e=>e.type==='step').length;}assert.equal(turns,0);assert.ok(steps>=7);const a=new audio.AudioManager({contextFactory:mockContext});let fallbackTurns=0;a.play=type=>{if(type==='turn')fallbackTurns++;return true;};x=300;for(let i=0;i<240;i++){if(i%2===0)x+=3.4;a.observe2D({fighters:[{...fighter,id:'hero',x}],ground:420,width:960,now:i*dt},'school');}assert.equal(fallbackTurns,0);
});
