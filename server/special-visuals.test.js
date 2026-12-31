import test from 'node:test';
import assert from 'node:assert/strict';
import {T} from '../src/three-d/geometry.mjs';
import {createCharacter} from '../src/three-d/characters.mjs';
import {animate,poseFor} from '../src/three-d/animation.mjs';
import {specialState,eventVisualAge,RELEASE} from '../src/three-d/special-state.mjs';
import {Effects3D,projectileModel} from '../src/three-d/effects.mjs';
import {worldPoint} from '../src/three-d/camera.mjs';
const roster=['backu','goldenBacku','lorenzo','hussein','timo','mischa','goonmil','wojciech','basile','sahur','michelus','meienberger','siegenthaler','hagrid'];
const state=(kind,age,dir=1)=>Object.freeze({id:kind,kind,x:dir===1?100:800,y:420,hp:150,dir,attackType:'l',attackMax:150,attack:Math.max(0,150-age),specialAnim:age,team:'team',vy:0});
const frame=(fighters,projectiles=[],areas=[])=>({now:2000,dt:16.67,ground:420,width:900,height:510,fighters,projectiles,areas,particles:[],hearts:[]});
const world=(x,y)=>worldPoint(x,y,900,420);
test('Backu and Golden Backu inflate and deflate real geometry; mouth shape tracks the jet',()=>{
 for(const kind of ['backu','goldenBacku']){
  const m=createCharacter(kind),f=state(kind,43);animate(m,f,frame([f]));
  assert.ok(m.cheeks.every(c=>c.visible&&c.scale.x>1.65));assert.equal(m.puffMouth.visible,true);
  const release=state(kind,55);animate(m,release,frame([release]));assert.ok(m.cheeks.every(c=>!c.visible));assert.ok(m.puffMouth.visible);
  const idle=state(kind,150);animate(m,idle,frame([idle]));assert.ok(m.cheeks.every(c=>!c.visible));assert.ok(!m.puffMouth.visible);assert.ok(m.smile.visible);
 }
});
test('the blast starts at the actual character mouth and mirrors direction',()=>{
 for(const dir of [-1,1]){
  const f=state('backu',55,dir),m=createCharacter('backu'),models=new Map([[f.id,m]]),scene=new T.Scene();scene.add(m.root);
  const pos=world(f.x,f.y);m.root.position.set(pos.x,pos.y,0);animate(m,f,frame([f]));
  const fx=new Effects3D(scene);fx.update(frame([f]),world,{particles:24},models);
  const jet=fx.specials.buckets.get('backu')[0],mouth=m.mouth.getWorldPosition(new T.Vector3());
  assert.ok(jet.visible);assert.ok(jet.position.distanceTo(mouth)<.11);assert.equal(jet.rotation.y,dir===1?0:Math.PI);
  fx.update(frame([state('backu',150,dir)]),world,{particles:24},models);assert.equal(jet.visible,false);
 }
});
test('Backu variants blow open translucent air streaks and moving pressure waves, not liquid',()=>{
 for(const kind of ['backu','goldenBacku']){
  const f=state(kind,55),scene=new T.Scene(),fx=new Effects3D(scene);
  fx.update(frame([f]),world,{particles:24});
  const wind=fx.specials.buckets.get(kind)[0],streaks=wind.getObjectByName('air-flow').children,waves=wind.children.filter(m=>m.name==='air-pressure-wave');
  assert.equal(streaks.length,9);assert.equal(waves.length,5);
  const meshes=[];wind.traverse(m=>{if(m.isMesh)meshes.push(m);});
  assert.equal(meshes.length,14);
  assert.ok(meshes.every(m=>m.material.transparent&&!m.material.depthWrite&&m.material.opacity<.65));
  assert.ok(meshes.every(m=>m.name==='air-streak'||m.name==='air-pressure-wave'));
  const prior=waves.map(m=>m.position.x);
  fx.update(frame([state(kind,60)]),world,{particles:24});
  assert.ok(waves.some((m,i)=>Math.abs(m.position.x-prior[i])>.1));
  fx.update(frame([state(kind,150)]),world,{particles:24});assert.equal(wind.visible,false);
 }
});
test('Hussein transformation uses separate mesh, not recolored Hussein',()=>{
 const normal=createCharacter('hussein'),boost=createCharacter('hussein',{transformed:true});
 assert.ok(boost.transformed);assert.equal(boost.def.kind,'mbappeForm');assert.equal(boost.def.hairStyle,'buzz');assert.equal(boost.glasses,null);
 assert.notEqual(normal.def.face,boost.def.face);assert.notEqual(normal.def.style,boost.def.style);
 assert.equal(normal.def.height,boost.def.height);
 const f={...state('hussein',90),mbappeTimer:280};assert.equal(poseFor(f,420,1,8).state,'sprint');
});
test('all 14 special poses and pooled effects remain finite and clean up in both directions',()=>{
 const scene=new T.Scene(),fx=new Effects3D(scene),models=new Map();
 for(const kind of roster)for(const dir of [1,-1]){
  const m=createCharacter(kind);models.set(kind,m);
  for(const age of [0,12,28,46,60,82,100,149,150]){
   const f={...state(kind,age,dir)};
   if(kind==='hagrid'){f.hagridPhase=age<54?'spellCharge':age<76?'spellBurst':'spellRecover';f.hagridTimer=Math.max(0,54-age);}
   if(kind==='timo'){f.baguetteReady=age<18;f.baguetteSwing=age>=18&&age<38;}
   animate(m,f,frame([f]));fx.update(frame([f]),world,{particles:24},models);
   m.root.traverse(o=>assert.ok([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()].every(Number.isFinite),kind));
   fx.root.traverse(o=>assert.ok([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()].every(Number.isFinite),kind));
  }
 }
 fx.clear();for(const list of fx.specials.buckets.values())assert.ok(list.every(o=>!o.visible));
 const count=fx.root.children.length;for(let i=0;i<100;i++)fx.update(frame([{...state('backu',55)}]),world,{particles:24},models);assert.ok(fx.root.children.length<=count+1);
});
test('original special props and milk zones are actual mesh geometry, pooled and reusable',()=>{
 for(const type of ['football','mischa','poland','goonmil','formula','fruit','cheese']){
  const model=projectileModel(type),box=new T.Box3().setFromObject(model);assert.ok(box.getSize(new T.Vector3()).length()>.35,type);
 }
 const fx=new Effects3D(new T.Scene()),f=frame([],[],[{x:450,radius:92,life:120}]);
 fx.update(f,world,{particles:24});const p=fx.areas.buckets.get('milk')[0];assert.ok(p.visible);assert.equal(p.scale.x,92/64);
 fx.update(frame([]),world,{particles:24});assert.ok(!p.visible);
});
test('online events produce short cosmetic phases for any player, without replay on reconnect',()=>{
 const events=[{type:'special_activated',ownerId:'a',tick:25},{type:'projectile_spawned',ownerId:'b',tick:30},{type:'enemy_special',bossId:'boss',tick:31}];
 assert.equal(eventVisualAge(events,'a',32),21);assert.equal(eventVisualAge(events,'b',32),6);assert.equal(eventVisualAge(events,'boss',32),3);
 assert.equal(eventVisualAge(events,'a',70),-1);assert.equal(eventVisualAge(events,'unknown',32),-1);
 const remote={...state('backu',150),visualSpecialAge:8};assert.equal(specialState(remote).phase,'charge');assert.equal(specialState({...remote,visualSpecialAge:19}).phase,'release');
 for(const kind of Object.keys(RELEASE)){const f=Object.freeze({...state(kind,150),visualSpecialAge:8});assert.ok(specialState(f));}
});
test('Lorenzo flips about his centre and stays above the floor during the aerial kick',()=>{
 const m=createCharacter('lorenzo');
 for(const dir of [-1,1])for(const a of [35,45,52,60,70,78,82,90,95,104,116]){
  const f=state('lorenzo',a,dir);m.root.position.set(0,0,0);
  for(let i=0;i<8;i++)animate(m,f,frame([f]));
  m.root.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(m.body);
  assert.ok(bounds.min.y>-.18,`floor clipping: ${a}, ${bounds.min.y}`);
 }
});

test('Lorenzo makes an authored backward bicycle kick, with ball close to the contact point and no duplicate network ball',()=>{
 for(const dir of [-1,1]){
  const m=createCharacter('lorenzo'),scene=new T.Scene(),fx=new Effects3D(scene),models=new Map([['lorenzo',m]]);
  scene.add(m.root);
  const prep=state('lorenzo',55,dir),strike=state('lorenzo',82,dir);
  const p=poseFor(prep,420,0),q=poseFor(strike,420,0);
  assert.ok(p.flip<-.9&&q.flip<-1.4&&q.flip>-1.8);
  assert.ok(p.legs[0][0]<p.legs[1][0]&&q.legs[1][0]<q.legs[0][0]);
  assert.ok(q.knees[1]<.2&&q.knees[0]>.9);
  const pre=state('lorenzo',81,dir),pt=world(pre.x,pre.y);m.root.position.set(pt.x,pt.y,0);
  animate(m,pre,{...frame([pre]),labScrub:true});fx.update(frame([pre]),world,{particles:50},models);
  const ball=fx.projectiles.buckets.get('football')[0],foot=m.legs[1][2].getWorldPosition(new T.Vector3());
  assert.ok(ball.visible&&ball.position.distanceTo(foot)<.4);
  animate(m,strike,{...frame([strike]),labScrub:true});
  const launch=world(strike.x+dir*24,strike.y-130),contact=m.legs[1][2].getWorldPosition(new T.Vector3());
  assert.ok(Math.hypot(launch.x-contact.x,launch.y-contact.y)<.50);
  const online={...pre,visualSpecialAge:6};fx.update(frame([online],[{kind:'football',x:pre.x+25*dir,y:260,vx:dir*6}]),world,{particles:50},models);
  assert.equal(fx.projectiles.buckets.get('football').filter(m=>m.visible).length,1);
 }
});
test('cinematic wind charge and actual Basile clone portals are pooled, timed and clear when the clones are gone',()=>{
 const scene=new T.Scene(),fx=new Effects3D(scene),f=state('backu',35);
 fx.update(frame([f]),world,{particles:50});
 assert.ok(fx.accents.buckets.get('charge:backu')[0].visible);
 const owner=state('basile',33),clones=[-1,1].map((s,i)=>({id:'clone'+i,kind:'basileClone',x:400+s*55,y:420,hp:20,dir:1,cloneLife:595}));
 fx.update(frame([owner,...clones]),world,{particles:24});
 const portals=fx.accents.buckets.get('portal:basile');
 assert.equal(portals.filter(m=>m.visible).length,2);
 assert.equal(portals[0].position.x,world(clones[0].x,420).x);
 assert.ok(portals[0].children.some(m=>m.name==='accent-halo'&&m.material.opacity>.1));
 for(let i=0;i<30;i++)fx.update(frame([owner,...clones]),world,{particles:24});
 assert.equal(portals.length,2);
 fx.update(frame([owner,...clones.map(c=>({...c,cloneLife:530}))]),world,{particles:24});
 assert.ok(portals.every(m=>!m.visible));
 fx.clear();assert.ok([...fx.accents.buckets.values()].flat().every(m=>!m.visible));
});
