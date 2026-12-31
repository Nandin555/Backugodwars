import test from 'node:test';
import assert from 'node:assert/strict';
import {T} from '../src/three-d/geometry.mjs';
import {ARENAS,createArena} from '../src/three-d/arenas.mjs';
import {dressArena,updateDressing,ImpactBursts} from '../src/three-d/world-polish.mjs';
import {createCharacter,CHARACTERS} from '../src/three-d/characters.mjs';
import {animate} from '../src/three-d/animation.mjs';
import {Effects3D} from '../src/three-d/effects.mjs';
import {worldPoint} from '../src/three-d/camera.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),audio=require('../arena-audio.js');
const world=(x,y)=>worldPoint(x,y,900,425);
const quality={particles:50};
const actor=(kind,hp=150)=>({id:kind,kind,x:300,y:425,hp,dir:1,attack:0,attackMax:0,team:'team'});
const frame=(fighters,extra={})=>({fighters,now:1000,dt:16.67,width:900,height:510,ground:425,particles:[],projectiles:[],areas:[],hearts:[],...extra});
for(const key of Object.keys(ARENAS))test('arena dressing: '+key,()=>{
 const a=createArena(key,24),d=dressArena(a.root,key,24),count=d.root.children.length;
 assert.ok(d.animated.length>0);const fighters=[actor('hagrid')];fighters[0].hagridPhase='spellBurst';fighters[0].hagridTimer=12;
 updateDressing(d,frame(fighters));updateDressing(d,frame(fighters,{now:1200}));assert.equal(d.root.children.length,count);
 d.root.traverse(o=>assert.ok(o.matrix.elements.every(Number.isFinite)));
 assert.ok(d.animated.some(v=>v.o.rotation.length!==0||v.type==='signal'));
});
test('impact is created only by actual HP loss; clears and remains bounded',()=>{
 const b=new ImpactBursts(new T.Scene(),3),f=actor('backu');
 b.update(frame([f]),world,quality);assert.equal(b.active.length,0);
 f.attack=20;b.update(frame([f]),world,quality);assert.equal(b.active.length,0);
 f.hp=130;b.update(frame([f]),world,quality);assert.equal(b.active.length,1);
 b.update(frame([f]),world,quality);assert.equal(b.active.length,1);
 for(let i=0;i<7;i++){f.hp--;b.update(frame([f]),world,quality);}assert.equal(b.active.length,3);
 for(let i=0;i<9;i++)b.update(frame([f],{dt:50}),world,quality);assert.equal(b.active.length,0);
 b.clear();assert.equal(b.hp.size,0);
});
test('lab impact is deterministic on seeking backwards',()=>{
 const b=new ImpactBursts(new T.Scene()),f=actor('backu');f.labImpactAge=8;
 b.update(frame([f],{labMotion:true}),world,quality);assert.equal(b.active.length,1);
 f.labImpactAge=-1;b.update(frame([f],{labMotion:true}),world,quality);assert.equal(b.active.length,0);
});
const kinds=Object.keys(CHARACTERS).filter(k=>!['trainingDummy','basileClone'].includes(k));
for(const kind of kinds)test('defeat and special effects: '+kind,()=>{
 const f=actor(kind,0),scene=new T.Scene(),model=createCharacter(kind);scene.add(model.root);
 for(const dir of [-1,1]){
  f.dir=dir;animate(model,f,frame([f],{labScrub:true}));model.root.updateWorldMatrix(true,true);
  if(!model.dummy){
   const b=new T.Box3(),part=new T.Box3();model.body.traverseVisible(o=>{if(o.isMesh&&o!==model.aura){o.geometry.computeBoundingBox();b.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));}});
   assert.ok(b.min.y>=-.005,kind+' below ground: '+b.min.y);assert.ok(b.min.y<.12,kind+' floating: '+b.min.y);
  }
  f.hp=150;f.attackType='l';f.attack=100;f.attackMax=150;f.specialAnim=20;
  if(kind==='hagrid'){f.hagridPhase='spellCharge';f.hagridTimer=20;}
  animate(model,f,frame([f],{labScrub:true}));
  const fx=new Effects3D(scene);fx.update(frame([f]),world,quality,new Map([[f.id,model]]));
  f.specialAnim=90;if(kind==='hagrid')f.hagridPhase='spellBurst';fx.update(frame([f]),world,quality,new Map([[f.id,model]]));fx.clear();
  f.hp=0;f.attack=0;delete f.hagridPhase;
 }
});
test('original nonmusical audio samples remain normalized and finite',()=>{
 for(const type of Object.keys(audio.groups))for(const character of ['backu','lorenzo','hussein','hagrid','goonmil']){
  const a=audio.sample(type,{character,variant:1});assert.ok(a.length>20);assert.ok(a.every(v=>Number.isFinite(v)&&Math.abs(v)<=.84));
 }
});
