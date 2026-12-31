import { T,mat,geo,mesh,group,ell,ring,cyl,capsule,box,glow,clamp } from './geometry.mjs';
import { CHARACTERS } from './characters.mjs';

const colors={backu:0x73eaff,goldenBacku:0xffcc4d,lorenzo:0xffe7b0,wojciech:0xff875b,hussein:0x60b9ff,timo:0xffba63,mischa:0x96a7ff,goonmil:0xe5f8ff,basile:0x8ac7ff,sahur:0xd69b59,michelus:0xa8cee5,meienberger:0x77e5f5,siegenthaler:0xe7d08a,hagrid:0xad8dff};
const projectileColors={football:0xffe3a6,mischa:0x84b1fd,poland:0xff5d34,hussein:0x9288ff,goonmil:0xeefaff,formula:0x76ddf8,fruit:0xff984e,cheese:0xf7ce56};
function projectileModel(type){
 const g=new T.Group(),color=projectileColors[type]||0xaceeff;
 if(type==='football'){
  ell(g,mat(0xf0ece0,.62),0,0,0,.19,.19,.19);
  const black=mat(0x232b32);
  for(let i=0;i<9;i++){
   const phi=Math.acos(1-2*(i+.5)/9),theta=i*2.399963;
   const normal=new T.Vector3(Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta));
   const p=mesh(g,geo('pentagon',()=>new T.CircleGeometry(.075,5)),black,...normal.clone().multiplyScalar(.181).toArray());p.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal);
  }
 }else if(type==='cheese'){
  const wedge=mesh(g,geo('cheese',()=>new T.CylinderGeometry(.18,.18,.28,3)),mat(0xf1ce52),0,0,0);wedge.rotation.z=Math.PI/2;
 }else if(type==='fruit'){
  ell(g,mat(color,.5),0,0,0,.20,.19,.19);cyl(g,mat(0x508747),0,.19,0,.025,.14);
 }else if(type==='formula'){
  const edge=mat(color,.34,.16,.3);for(const s of [-1,1]){const x=box(g,edge,0,0,0,.30,.065,.065);x.rotation.z=s*.65;}
  ring(g,glow(color),0,0,0,.27,.05);
 }else if(type==='goonmil'){
  ell(g,mat(0xeaf9ff,.3,.04,.20),0,0,0,.21,.16,.16);
 }else{
  ell(g,mat(color,.3,.15,.52),0,0,0,.16,.16,.16);
  ring(g,glow(color),0,0,0,.24,.055);
  const r=ring(g,glow(0xffffff,.68),0,0,0,.19,.04);r.rotation.x=1.1;
 }
 return g;
}
class Pool{
 constructor(parent,factory){this.parent=parent;this.factory=factory;this.buckets=new Map();this.used=new Map();}
 begin(){this.used.clear();for(const list of this.buckets.values())for(const m of list)m.visible=false;}
 get(key){const list=this.buckets.get(key)||[];if(!this.buckets.has(key))this.buckets.set(key,list);const i=this.used.get(key)||0;this.used.set(key,i+1);if(!list[i]){list[i]=this.factory(key);this.parent.add(list[i]);}const m=list[i];m.visible=true;return m;}
}
const heartGeometry=(()=>{
 const s=new T.Shape();s.moveTo(0,-.2);s.bezierCurveTo(-.35,.03,-.25,.33,0,.16);s.bezierCurveTo(.25,.33,.35,.03,0,-.2);
 return new T.ExtrudeGeometry(s,{depth:.07,bevelEnabled:true,bevelThickness:.035,bevelSize:.022,bevelSegments:2,steps:1,curveSegments:12});
})();
function disc(color,opacity=.8){const g=new T.Group(),r=ring(g,glow(color,opacity),0,.018,0,1,.025);r.rotation.x=-Math.PI/2;return g;}
function fxModel(key){
 const g=new T.Group(),color=colors[key]||0x8efaff;
 const r=ring(g,glow(color,.65),0,0,0,1,.045);
 const r2=ring(g,glow(0xffffff,.6),0,0,0,1,.019);r2.rotation.x=1.05;
 if(key==='backu'||key==='goldenBacku'){
  const beam=mesh(g,geo('beam',()=>new T.CylinderGeometry(.18,.45,1,18,1,true)),glow(color,.38),1.85,0,0,.75,3.4,.75);beam.rotation.z=-Math.PI/2;
  const core=mesh(g,geo('beamcore',()=>new T.CylinderGeometry(.1,.20,1,14)),glow(color,.42),1.85,0,0,.66,3.4,.66);core.rotation.z=-Math.PI/2;
 }else if(key==='lorenzo'){g.add(projectileModel('football'));g.children.at(-1).position.x=.7;}
 else if(key==='goonmil'){const jet=capsule(g,glow(color,.48),.9,0,0,.12,1.8,.12);jet.rotation.z=-Math.PI/2;}
 else if(key==='basile'){for(const s of [-1,1])ring(g,glow(color),s*.75,0,0,.5,.05);}
 else if(key==='hagrid'){for(let i=0;i<3;i++){const orb=ell(g,glow(color,.48),Math.cos(i*2.1)*.6,Math.sin(i*2.1)*.6,0,.22,.22,.22);orb.rotation.z=i;}}
 return g;
}
export class Effects3D{
 constructor(scene){
  this.root=group(scene);this.projectiles=new Pool(this.root,projectileModel);this.specials=new Pool(this.root,fxModel);
  this.discs=new Pool(this.root,k=>disc(k==='hero'?0x75efdd:k==='hazard'?0xffbc58:k==='spell'?0xc18aff:k==='opponent'?0xffb575:0x88d3eb,k==='ally'||k==='opponent'?.39:.7));
  this.hearts=new Pool(this.root,()=>{const g=new T.Group();mesh(g,heartGeometry,mat(0xf75d83,.48,.05,.15));return g;});
  this.areas=new Pool(this.root,()=>{const g=new T.Group();ell(g,mat(0xe7f8ff,.34,.02,.08),0,.035,0,1,.026,.39);return g;});
  this.max=100;const g=new T.BufferGeometry(),positions=new Float32Array(this.max*3),colors=new Float32Array(this.max*3);
  g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setDrawRange(0,0);
  this.points=new T.Points(g,new T.PointsMaterial({size:.078,vertexColors:true,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));this.points.frustumCulled=false;this.root.add(this.points);this.color=new T.Color();
 }
 update(frame,toWorld,quality){
  for(const p of [this.projectiles,this.specials,this.discs,this.hearts,this.areas])p.begin();
  const set=(obj,x,y,z=0)=>{const w=toWorld(x,y);obj.position.set(w.x,w.y,z);};
  const now=frame.now*.001;
  for(const p of frame.projectiles.slice(0,40)){
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
   const kind=p.kind||p.type||'energy',o=this.projectiles.get(kind);set(o,p.x,p.y,.10);
   const radius=p.exploded?Math.max(.2,(p.r||30)/10):1;o.scale.setScalar(radius);o.rotation.set(now*3,now*4,now*2);
  }
  for(const a of frame.areas.slice(0,12)){const o=this.areas.get('milk');set(o,a.x,frame.ground);o.scale.setScalar(Math.max(.2,(a.radius||30)/64));}
  for(const h of frame.hearts.slice(0,8)){const o=this.hearts.get('heart');set(o,h.x,h.y+Math.sin(now*3)*4,.13);o.rotation.y=now*1.9;}
  if(frame.marker){const o=this.discs.get('hero');set(o,frame.marker.x,frame.ground);o.scale.set(.43,1,.70);}
  for(const f of frame.fighters)if(f.hp>0&&f!==frame.marker&&f.kind!=='trainingDummy'&&f.kind!=='basileClone'){
   const hostile=f.team==='boss'||frame.duel&&f.team==='remote',o=this.discs.get(hostile?'opponent':'ally');set(o,f.x,frame.ground);
   const r=f.team==='boss'?.60:.40;o.scale.set(r,1,r*1.6);
  }
  if(frame.hazard){const o=this.discs.get('hazard');set(o,frame.hazard.x,frame.ground);o.scale.set(.63+.15*Math.sin(now*10),1,1.05);}
  for(const f of frame.fighters){
   if(f.hp<=0)continue;
   const special=f.attackType==='l'&&f.attack>0,spell=f.hagridPhase==='spellCharge'||f.hagridPhase==='spellBurst';
   if(!special&&!spell&&!f.mbappeTimer)continue;
   const kind=CHARACTERS[f.kind]?f.kind:'backu',progress=spell?.5:clamp(1-f.attack/Math.max(1,f.attackMax),0,1),pulse=spell?.8:Math.sin(progress*Math.PI);
   if((kind==='backu'||kind==='goldenBacku')&&special&&(progress<.22||progress>.68))continue;
   const o=this.specials.get(kind),h=CHARACTERS[kind].height||2.4;set(o,f.x+(f.dir||1)*15,f.y-h*33,.16);
   o.rotation.set(0,f.dir<0?Math.PI:0,0);o.scale.setScalar(.42+.52*Math.max(.12,pulse));
   if(spell)for(const target of frame.fighters.filter(x=>x.team!=='boss'&&x.hp>0&&Math.abs(x.x-f.x)<430)){const r=this.discs.get('spell');set(r,target.x,frame.ground);r.scale.set(.65,1,1.05);}
  }
  const pos=this.points.geometry.attributes.position,col=this.points.geometry.attributes.color;
  const n=Math.min(quality.particles,this.max,frame.particles.length);
  for(let i=0;i<n;i++){const p=frame.particles[i],w=toWorld(p.x,p.y);pos.setXYZ(i,w.x,w.y,.25+Math.sin(i*2.3)*.22);this.color.set(p.color||0xffffff).multiplyScalar(clamp(p.life/36,.15,1));col.setXYZ(i,this.color.r,this.color.g,this.color.b);}
  pos.needsUpdate=true;col.needsUpdate=true;this.points.geometry.setDrawRange(0,n);
 }
 clear(){for(const p of [this.projectiles,this.specials,this.discs,this.hearts,this.areas])p.begin();this.points.geometry.setDrawRange(0,0);}
}
