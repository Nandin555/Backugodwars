// Original, cosmetic-only world dressing. Nothing here participates in collision.
import { T,box,cyl,ell,ring,group,mat,geo,mesh,seeded,clamp,glow } from './geometry.mjs';
import { specialState } from './special-state.mjs';
const steel=mat(0x354759,.61,.35), trim=mat(0x8199a5,.47,.24), rubber=mat(0x162637,.87),wood=mat(0x98714e,.83,0,0,'wood');
const colors={school:0x7cd5ff,gym:0xffcf8b,science:0x66eaff,forest:0xc5dd88,final:0xc49aff,training:0x78ebd8,rooftop:0x9ebfff,stadium:0xffd18a};
export function dressArena(root,key,width){
 const g=group(root),animated=[],rng=seeded(36+key.length),accent=mat(colors[key]||0x9ce6ff,.32,.15,.65);
 g.name='world-dressing';
 const outdoor=['school','forest','rooftop','final'].includes(key);
 const react=(o,type,phase=0)=>{animated.push({o,type,phase,x:o.position.x,y:o.position.y,z:o.position.z});return o;};
 const span=Math.min(24,width);
 for(let x=-span/2+1;x<span/2;x+=5.5){
  if(outdoor){
   const post=group(g,x,0,-3.85);cyl(post,steel,0,.18,0,.20,.36);cyl(post,steel,0,1.42,0,.068,2.6);
   box(post,trim,0,2.72,0,.44,.15,.45);box(post,accent,0,2.60,0,.34,.12,.34);
   if(key==='forest'||key==='school'){
    const plant=group(g,x+1.35,0,-3.60);cyl(plant,mat(0x596a64),0,.16,0,.34,.32,.40);
    const leaves=react(group(plant,0,.35,0),'plant',rng()*6.28);
    for(let i=0;i<5;i++){const a=i*2.4;const leaf=ell(leaves,mat(i%2?0x638c52:0x456e47,.95),Math.cos(a)*.19,.24+i*.055,Math.sin(a)*.17,.12,.44,.075);leaf.rotation.z=Math.cos(a)*.59;}
   }else{
    const beacon=react(group(g,x+1.3,.7,-4.0),'signal',rng()*6.28);box(beacon,steel,0,0,0,.67,1.4,.55);box(beacon,accent,0,.30,.29,.51,.12,.025);
   }
  }else{
   // Real casings, louvers, rails and animated fan blades on the rear wall.
   const rack=group(g,x,1.5,-4.9);
   box(rack,rubber,0,0,0,1.45,2.15,.55);box(rack,steel,0,.03,.29,1.34,2.02,.08);
   box(rack,accent,0,.72,.35,1.04,.055,.04);
   const fan=react(group(rack,0,.1,.36),'fan',rng()*6.28);
   ring(rack,trim,0,.1,.4,.46,.045);
   cyl(fan,trim,0,0,.04,.11,.1).rotation.x=Math.PI/2;
   for(let i=0;i<4;i++){const blade=group(fan);blade.rotation.z=i*Math.PI/2;box(blade,steel,0,.23,0,.15,.29,.055).rotation.z=.16;}
   for(let i=0;i<3;i++)box(rack,trim,0,-.47-i*.11,.35,.86,.028,.035);
  }
 }
 // Extruded kerb blocks, utility studs and floor seams outside playable lane.
 const entries=[];
 for(let x=-span/2;x<span/2;x+=.8)entries.push([x,.05,-2.36,.62,.09,.28]);
 const inst=new T.InstancedMesh(geo('box',()=>new T.BoxGeometry()),key==='forest'?wood:steel,entries.length);
 const o=new T.Object3D();entries.forEach(([x,y,z,sx,sy,sz],i)=>{o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.updateMatrix();inst.setMatrixAt(i,o.matrix);});g.add(inst);inst.receiveShadow=true;
 if(key==='stadium'||key==='gym'){
  for(const x of [-span*.32,span*.32]){
   const flag=group(g,x,2.2,-4.0);cyl(flag,steel,0,0,0,.044,3.8);
   const banner=react(group(flag,0,1.55,0),'banner',rng()*6.28);box(banner,accent,.32,-.22,0,.64,.53,.035);box(banner,trim,.32,-.42,.026,.64,.07,.025);
  }
 }
 // Decorative objects never cast expensive moving shadows.
 g.updateWorldMatrix(true,true);
 const moving=new Set(animated.map(v=>v.o)),buckets=new Map(),inverse=g.matrixWorld.clone().invert();
 function collect(node){
  if(moving.has(node))return;
  if(node.isMesh&&!node.isInstancedMesh){const k=node.geometry.uuid+':'+node.material.uuid;const list=buckets.get(k)||[];list.push(node);buckets.set(k,list);}
  else for(const child of node.children)collect(child);
 }
 collect(g);
 for(const list of buckets.values())if(list.length>1){
  const batch=new T.InstancedMesh(list[0].geometry,list[0].material,list.length);
  list.forEach((node,i)=>{batch.setMatrixAt(i,inverse.clone().multiply(node.matrixWorld));node.removeFromParent();});
  batch.computeBoundingSphere();batch.receiveShadow=true;g.add(batch);
 }
 g.traverse(o=>{if(o.isMesh)o.castShadow=false;});
 return {root:g,animated};
}
export function updateDressing(dressing,frame){
 if(!dressing)return;
 const t=frame.now*.001, reduce=frame.reducedMotion&&!frame.labMotion;
 let energy=0;for(const f of frame.fighters){const sp=specialState(f);if(sp)energy=Math.max(energy,sp.impact||0);}
 for(const {o,type,phase,y} of dressing.animated){
  if(type==='fan')o.rotation.z=reduce?0:t*2.7+phase;
  else if(type==='plant')o.rotation.z=reduce?0:.07*Math.sin(t*1.9+phase)+.12*energy*Math.sin(t*7+phase);
  else if(type==='banner')o.rotation.y=reduce?0:.14*Math.sin(t*2+phase)+energy*.15;
  else if(type==='signal')o.position.y=y+(reduce?0:energy*.035*Math.sin(t*6+phase));
 }
}
const tone=[0xff8566,0xffc578,0xfff3cf];
// Each slot is allocated once; events are derived from actual HP changes,
// not attack attempts. Scrubbing the lab uses an explicit visual timestamp.
export class ImpactBursts {
 constructor(parent,max=8){
  this.root=group(parent);this.hp=new Map();this.slots=[];this.clock=0;this.active=[];
  for(let i=0;i<max;i++){
   const g=group(this.root),wave=ring(g,glow(0xffa45e,.5),0,0,0,1,.028),core=ell(g,glow(0xfff2c2,.8),0,0,0,.3,.3,.075),sparks=[];
   for(let j=0;j<8;j++){const s=mesh(g,geo('impact-diamond',()=>new T.OctahedronGeometry(1)),glow(tone[j%3],.8));sparks.push(s);}
   g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
   g.visible=false;this.slots.push({g,wave,core,sparks});
  }
 }
 clear(){this.hp.clear();this.active=[];this.clock=0;for(const s of this.slots)s.g.visible=false;}
 update(frame,toWorld,quality){
  const lab=frame.labMotion,dt=frame.paused&&!lab?0:clamp(frame.dt||0,0,50);this.clock+=dt;
  const seen=new Set();
  if(lab){
   this.active=[];for(const f of frame.fighters){if(Number.isFinite(f.labImpactAge)&&f.labImpactAge>=0&&f.labImpactAge<22)this.active.push({x:f.x,y:f.y-65,dmg:f.labImpactDamage||15,at:this.clock-f.labImpactAge*1000/60});}
  }else for(const f of frame.fighters){
   const id=f.playerId||f.entityId||f.id||f;seen.add(id);
   const previous=this.hp.get(id);if(Number.isFinite(previous)&&f.hp<previous)this.active.push({x:f.x,y:f.y-65,dmg:previous-f.hp,at:this.clock});
   this.hp.set(id,f.hp);
  }
  for(const id of this.hp.keys())if(!seen.has(id))this.hp.delete(id);
  this.active=this.active.filter(e=>this.clock-e.at<340).slice(-this.slots.length);
  for(let i=0;i<this.slots.length;i++){
   const s=this.slots[i],e=this.active[i];s.g.visible=!!e;if(!e)continue;
   const age=clamp((this.clock-e.at)/340,0,1),strength=e.dmg>=28?1.35:e.dmg>=16?1.05:.72,p=toWorld(e.x,e.y);
   s.g.position.set(p.x,p.y,.55);s.g.scale.setScalar(strength);s.wave.scale.setScalar(.20+age*1.2);s.wave.material.opacity=(1-age)*.65;
   s.core.scale.set(.38*(1-age),.38*(1-age),.07);s.core.material.opacity=(1-age)**3*.8;
   s.sparks.forEach((v,j)=>{const angle=j*Math.PI/4+.28,dist=.19+age*(.58+(j%3)*.12);v.visible=quality.particles>24||j%2===0;v.position.set(Math.cos(angle)*dist,Math.sin(angle)*dist,.08+Math.sin(j)*.12);v.rotation.z=angle;v.scale.set((.21-.12*age),.055*(1-age),.065*(1-age));v.material.opacity=(1-age)*.85;});
  }
 }
}
