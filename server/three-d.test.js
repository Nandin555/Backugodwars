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
  let count=0,vertices=0;f.root.traverse(o=>{if(o.isMesh){
   count++;const position=o.geometry.getAttribute('position');vertices+=position.count;
   assert.ok(position.count>0,kind);assert.ok(position.array.every(Number.isFinite),kind);
   assert.ok(o.geometry.getAttribute('normal').array.every(Number.isFinite),kind);
  }});
  assert.ok(count>(kind==='trainingDummy'?3:16),kind);
  assert.ok(vertices>(kind==='trainingDummy'?200:4000),kind);
  assert.ok(count<=65,kind+' exceeds the per-fighter mesh budget');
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

test('visual definitions preserve distinct outfits from the original 2D drawings',()=>{
 assert.equal(CHARACTERS.backu.style,'backpack');
 assert.equal(CHARACTERS.lorenzo.style,'layeredHoodie');
 assert.equal(CHARACTERS.lorenzo.trim,0x8e9aa8);
 assert.equal(CHARACTERS.lorenzo.skin,0xc58f70);
 assert.ok(CHARACTERS.lorenzo.face>1,'Lorenzo has a wider head');
 assert.equal(CHARACTERS.hussein.trim,0x8c6a57);
 assert.equal(CHARACTERS.mischa.style,'crossbodyPuffer');
 assert.equal(CHARACTERS.goonmil.pants,0x8fc9ed);
 assert.equal(CHARACTERS.timo.coat,0xf1f2f0);
 assert.equal(CHARACTERS.michelus.coat,0x765849);
 assert.equal(CHARACTERS.meienberger.beard,'salt');
 assert.equal(CHARACTERS.siegenthaler.hairStyle,'balding');
 assert.equal(CHARACTERS.hagrid.beard,'longBrown');
 assert.equal(CHARACTERS.sahur.style,'wood');
});
test('both original Basile clone palettes use the same rig dimensions',()=>{
 const a=createCharacter('basileClone',{cloneStyle:0}),b=createCharacter('basileClone',{cloneStyle:1});
 assert.notEqual(a.def.coat,b.def.coat);assert.equal(a.def.height,b.def.height);
 const keys=m=>{const k=[];m.root.traverse(o=>{if(o.isMesh)k.push(o.material.color.getHex());});return k;};
 assert.ok(keys(a).includes(a.def.coat));assert.ok(keys(b).includes(b.def.coat));
 assert.equal(a.arms.length,b.arms.length);
});
test('Hussein changes costume only while the server-reported speed boost is active',()=>{
 const m=createCharacter('hussein'),f=Object.freeze({...fighter,kind:'hussein'});
 animate(m,{...f,mbappeTimer:300},frame);
 assert.ok(m.boostJersey.visible);assert.ok(!m.glasses.visible);assert.ok(!m.normalDetails.visible);
 assert.ok(m.boostParts.every(({o})=>o.material===m.boostMaterial));
 animate(m,{...f,mbappeTimer:0},{...frame,now:1500});
 assert.ok(!m.boostJersey.visible);assert.ok(m.glasses.visible);assert.ok(m.normalDetails.visible);
 assert.ok(m.boostParts.every(({o,original})=>o.material===original));
});
test('each facial rig animates expressions and meshes remain cached across instances',()=>{
 for(const kind of roster.filter(k=>k!=='trainingDummy')){
  const a=createCharacter(kind),b=createCharacter(kind);
  const geom=m=>{const g=[];m.body.traverse(o=>{if(o.isMesh)g.push(o.geometry);});return g;};
  const aGeom=geom(a),bGeom=geom(b);assert.equal(aGeom.length,bGeom.length,kind);
  for(let i=0;i<aGeom.length;i++)assert.equal(aGeom[i],bGeom[i],kind);
  const f={...fighter,kind,attack:11,attackMax:23,attackType:'j'};
  for(let i=0;i<9;i++)animate(a,f,{...frame,now:1200+i*16});
  assert.ok(a.brows[1].rotation.z>.22,kind);
  assert.ok(b.brows[1].rotation.z<.2,kind+' independent expression state');
  assert.ok(a.mouth.scale.y<1,kind);
 }
});
test('all front, rear and side views stay finite and retain the prior fight scale',()=>{
 for(const kind of roster.filter(k=>k!=='trainingDummy')){
  const m=createCharacter(kind);
  for(const angle of [0,Math.PI/2,Math.PI]){
   animate(m,{...fighter,kind},{...frame,now:2000},{preview:true,angle});
   m.root.updateMatrixWorld(true);const b=new T.Box3().setFromObject(m.body);
   assert.ok(b.max.y-b.min.y>CHARACTERS[kind].height*.72,kind);
   assert.ok([b.min,b.max].every(v=>v.toArray().every(Number.isFinite)),kind);
  }
 }
});
