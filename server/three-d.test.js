import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS,createCharacter } from '../src/three-d/characters.mjs';
import { animate,poseFor } from '../src/three-d/animation.mjs';
import { ARENAS,createArena,stageFor } from '../src/three-d/arenas.mjs';
import { BattleCamera,worldPoint } from '../src/three-d/camera.mjs';
import { T } from '../src/three-d/geometry.mjs';
import { sanitizeLayout } from '../src/three-d/touch-layout.mjs';

const roster=['backu','goldenBacku','lorenzo','michelus','sahur','wojciech','hussein','timo','mischa','goonmil','basile','meienberger','siegenthaler','hagrid','basileClone','trainingDummy'];
test('every existing fighter has actual three-dimensional geometry, with articulated limbs',()=>{
 for(const kind of roster){
  const f=createCharacter(kind),bounds=new T.Box3().setFromObject(f.root);
  assert.ok(bounds.max.z-bounds.min.z>.15,kind);assert.ok(bounds.max.y-bounds.min.y>.7,kind);
  let count=0;f.root.traverse(o=>{if(o.isMesh){count++;assert.ok(o.geometry.getAttribute('position').count>0);}});
  assert.ok(count>(kind==='trainingDummy'?3:35),kind);
  if(kind!=='trainingDummy'){assert.equal(f.arms.length,2);assert.equal(f.legs.length,2);assert.ok(f.faceAnchor);assert.ok(f.hands.length===2);}
 }
 assert.equal(CHARACTERS.mischa.hairStyle,'sidepart');
 assert.equal(CHARACTERS.goldenBacku.style,'gold');
});
const frame={now:1200,dt:16.67,ground:420,width:960,height:540,hearts:[],areas:[],fighters:[]};
const fighter={x:220,y:420,dir:1,hp:150,kind:'backu',attack:0,attackMax:0,attackType:'',vy:0};
test('animations follow movement, combat and status without changing the simulation entity',()=>{
 for(const kind of roster.filter(k=>k!=='trainingDummy')){
  const m=createCharacter(kind);
  for(const [changes,state] of [[{},'idle'],[{y:300,vy:-5},'jump'],[{y:300,vy:5},'fall'],[{attack:13,attackMax:23,attackType:'j'},'punch'],[{attack:17,attackMax:34,attackType:'k'},'kick'],[{attack:18,attackMax:42,attackType:'q'},'jumpKick'],[{attack:70,attackMax:150,attackType:'l'},'special'],[{block:true},'guard'],[{stun:5},'hit'],[{hp:0},'defeat'],[{victory:true},'victory']]){
   const f=Object.freeze({...fighter,kind,...changes});assert.equal(poseFor(f,420,1,0).state,state,kind);
   for(let i=0;i<5;i++)animate(m,f,{...frame,now:1200+i*16});
   m.root.traverse(o=>assert.ok([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()].every(Number.isFinite)));
  }
 }
});
test('all eight arena scenes contain real depth, and stage routing preserves campaign order',()=>{
 for(const key of Object.keys(ARENAS)){const a=createArena(key,24),b=new T.Box3().setFromObject(a.root);assert.ok(b.max.z-b.min.z>8,key);assert.ok(b.max.y>2,key);}
 assert.deepEqual([1,2,3,4,5].map(level=>stageFor({level})),['school','gym','science','forest','final']);
 assert.equal(stageFor({training:true,stageChoice:'stadium'}),'stadium');assert.equal(stageFor({duel:true}),'rooftop');
});
test('3D camera projects the original simulation plane onto the overlay without changing physics',()=>{
 const camera=new BattleCamera(),input={...frame,fighters:[fighter,{...fighter,x:740}]};
 const mapping=camera.update(input);
 for(const [x,y] of [[220,420],[740,310],[480,150]]){
  const p=worldPoint(x,y,frame.width,frame.ground),v=new T.Vector3(p.x,p.y,0).project(camera.camera);
  assert.ok(Math.abs((v.x+1)*frame.width/2-(frame.width/2+(x-mapping.x)*mapping.zoom))<.001);
  assert.ok(Math.abs((1-v.y)*frame.height/2-(frame.height/2+(y-mapping.y)*mapping.zoom))<.001);
 }
});
test('touch layouts clamp corrupt settings and retain the five independently editable controls',()=>{
 const l=sanitizeLayout({j:{x:-10,y:300,size:100,opacity:0},k:{x:90,y:75,size:1.2,opacity:.6}});
 assert.deepEqual(Object.keys(l),['joystick','w','j','k','l']);assert.deepEqual(l.j,{x:8,y:87,size:1.5,opacity:.35});
 assert.deepEqual(l.k,{x:90,y:75,size:1.2,opacity:.6});assert.ok(l.joystick.x>0);
});
