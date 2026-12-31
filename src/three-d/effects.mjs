import { T,mat,geo,mesh,group,ell,ring,cyl,capsule,box,glow,clamp } from './geometry.mjs';
import { CHARACTERS } from './characters.mjs';
import { specialState,smooth } from './special-state.mjs';
import { loft,line,strand } from './character-sculpt.mjs';

const colors={backu:0x73eaff,goldenBacku:0xffcc4d,lorenzo:0xffe7b0,wojciech:0xff875b,hussein:0x60b9ff,timo:0xffba63,mischa:0x96a7ff,goonmil:0xe5f8ff,basile:0x8ac7ff,sahur:0xd69b59,michelus:0xa8cee5,meienberger:0x77e5f5,siegenthaler:0xe7d08a,hagrid:0xad8dff};
const projectileColors={football:0xffe3a6,mischa:0x84b1fd,poland:0xff5d34,hussein:0x9288ff,goonmil:0xeefaff,formula:0x76ddf8,fruit:0xff984e,cheese:0xf7ce56};
export function projectileModel(type){
 const g=new T.Group(),color=projectileColors[type]||0xaceeff;
 if(type==='football'){
  ell(g,mat(0xf0ece0,.62),0,0,0,.19,.19,.19);
  const black=mat(0x232b32);
  for(let i=0;i<9;i++){
   const phi=Math.acos(1-2*(i+.5)/9),theta=i*2.399963;
   const normal=new T.Vector3(Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta));
   const p=mesh(g,geo('pentagon',()=>new T.CircleGeometry(.075,5)),black,...normal.clone().multiplyScalar(.181).toArray());p.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal);
  }
 }else if(type==='mischa'){
  // Fictional glass bottle, faithfully based on drawMischaBottle.
  const glass=mat(0xa3d8f3,.24,.11),label=mat(0x234f86,.8),cap=mat(0x47769a,.65);
  loft(g,glass,'mischa-bottle',[[-.23,.001,.001],[-.216,.11,.075],[-.17,.145,.092],[.09,.145,.092],[.16,.08,.06],[.23,.052,.045],[.29,.052,.045],[.3,.001,.001]]);
  cyl(g,cap,0,.305,0,.065,.065);box(g,label,0,-.065,.087,.24,.16,.016);
  for(let i=0;i<3;i++)box(g,mat(0xd9eef9),0,-.01-i*.045,.1,.15-i*.018,.014,.008);
 }else if(type==='poland'){
  // Stylised red-and-white arcade power capsule, not a real-world device.
  ell(g,mat(0xe33f42,.52),0,0,0,.115,.25,.115);cyl(g,mat(0xffffff,.66),0,.015,0,.117,.105);
  ell(g,mat(0xffdc66,.32,.0,.5),0,-.23,0,.069,.10,.069);
 }else if(type==='cheese'){
  const wedge=mesh(g,geo('cheese',()=>new T.CylinderGeometry(.23,.23,.22,3)),mat(0xf1ce52),0,0,0);
  for(const [x,z,r] of [[-.07,.04,.035],[.055,.08,.045],[.01,-.11,.029]])ell(g,mat(0xb68b32,.89),x,.11,z,r,.009,r);
 
 }else if(type==='fruit'){
  ell(g,mat(color,.5),0,0,0,.20,.19,.19);cyl(g,mat(0x508747),0,.19,0,.025,.14);
 }else if(type==='formula'){
  const edge=mat(color,.34,.10,.75);
  // Raised equation x² + 3x, built from original geometric strokes.
  const glyphs=[
   [[-.48,-.11],[-.30,.11]], [[-.48,.11],[-.30,-.11]],
   [[-.28,.13],[-.26,.22],[-.17,.22],[-.17,.18],[-.28,.10],[-.16,.10]],
   [[-.10,0],[.09,0]], [[-.005,-.09],[-.005,.09]],
   [[.17,.11],[.32,.11],[.34,.07],[.27,0],[.34,-.06],[.30,-.11],[.17,-.11]],
   [[.39,-.11],[.55,.11]],[[.39,.11],[.55,-.11]]
  ];
  glyphs.forEach((points,i)=>line(g,edge,'formula-stroke'+i,points.map(([x,y])=>[x,y,0]),.019));
  const back=box(g,glow(0x11385a,.35),.035,0,-.025,1.15,.43,.025);back.castShadow=false;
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
// Every special has its own visual vocabulary. All meshes are pooled.
function fxModel(key){
 const g=new T.Group(),color=colors[key]||0x8efaff;
 const mkRing=(r,t=.035,c=color)=>ring(g,glow(c,.78),0,0,0,r,t);
 const slash=(r,angle,rotation,c=color,width=.045)=>{
  const arc=mesh(g,geo('fx-arc:'+r+':'+angle+':'+width,()=>new T.TorusGeometry(r,width,6,24,angle)),glow(c,.88),0,0,0);
  arc.rotation.z=rotation;return arc;
 };
 const shard=(x,y,z,s,c=color)=>mesh(g,geo('fx-shard',()=>new T.OctahedronGeometry(1)),glow(c,.82),x,y,z,s,s*.55,s*.38);
 if(key==='backu'||key==='goldenBacku'){
  // Air, not liquid: an open cone of thin, translucent airflow streaks
  // and travelling pressure arcs. No filled core or droplets.
  const gold=key==='goldenBacku',tint=gold?0xffe2a0:0xa0eaff;
  const gust=group(g);gust.name='air-flow';
  for(let i=0;i<9;i++){
   const angle=i*Math.PI*2/9,dy=Math.cos(angle),dz=Math.sin(angle);
   const points=[[0,dy*.018,dz*.018],[.23,dy*.045,dz*.04],[.85,dy*.14,dz*.10],[1.85,dy*.27,dz*.18],[3.45,dy*.52,dz*.32]];
   const streak=strand(gust,glow(i%3===0?0xf6fdff:tint,.38),'air-stream-'+i,points,[.004,.023,.028,.017,.001],.7,16,5);
   streak.name='air-streak';streak.userData.phase=i/9;
  }
  for(let i=0;i<5;i++){
   const pulse=mesh(g,geo('air-pressure-arc',()=>new T.TorusGeometry(1,.045,6,28,Math.PI*1.55)),glow(tint,.5));
   pulse.name='air-pressure-wave';pulse.rotation.y=Math.PI/2;pulse.userData.phase=i/5;
  }
 }else if(key==='lorenzo'){
  for(let i=0;i<5;i++){const s=shard(-.85+i*.37,-.22+i*.055,.09,.28,0xffe8bd);s.rotation.z=.30+i*.11;}
  for(let i=0;i<3;i++){const r=slash(.63+i*.12,1.7,-1.1+i*.10,0xffe5a6,.036);r.rotation.y=.42;}
 }else if(key==='wojciech'){
  for(let i=0;i<8;i++){const a=i*Math.PI/4;shard(Math.cos(a)*.65,Math.sin(a)*.65,0,.20,i%2?0xffffff:0xff4d55);}
  slash(.7,2.2,-.7,0xff6657);
 }else if(key==='mischa'){
  for(let i=0;i<8;i++){const a=i*Math.PI/4;const s=shard(Math.cos(a)*.58,Math.sin(a)*.58,.05,.14,i%2?0xbcecff:0xb9a7ff);s.rotation.z=a;}
  slash(.56,1.4,.9,0x99cbff,.029);
 }else if(key==='goonmil'){
  for(let i=0;i<8;i++){const a=i*Math.PI/4;ell(g,mat(0xf7fdff,.24,.02,.25),Math.cos(a)*.37,Math.sin(a)*.38,0,.075,.13,.07);}
 }else if(key==='basile'){
  for(const side of [-1,1]){
   const r=mkRing(.55,.055,0x91d9ff);r.position.x=side*.73;r.rotation.y=.45*side;
   for(let i=0;i<5;i++)shard(side*.73+Math.sin(i*2)*.35,Math.cos(i*2)*.48,0,.09,0xdaf7ff);
  }
 }else if(key==='hussein'){
  for(let i=0;i<3;i++){const r=mkRing(.64+i*.16,.035,[0x438aff,0xf9fcff,0xff4d5d][i]);r.rotation.x=.45+i*.48;r.rotation.y=.3+i*.19;}
  for(let i=0;i<6;i++){const s=shard(-.7+i*.24,.08*Math.sin(i*2),.15,.28,[0x286bff,0xffffff,0xff5360][i%3]);s.scale.x*=1.65;}
 }else if(key==='timo'){
  for(let i=0;i<7;i++){const a=-.7+i*.33;shard(Math.cos(a)*.8,Math.sin(a)*.8,0,.09,0xffcc82);}
  for(let i=0;i<2;i++){const r=slash(.65+i*.13,2.1,-.7,0xf4c477,.045);r.rotation.y=.34;}
 }else if(key==='sahur'){
  for(let i=0;i<6;i++){const a=i*.34-1.0;shard(Math.cos(a)*.72,Math.sin(a)*.72,0,.17,0xd9a56a);}
  slash(.84,2.5,-.8,0xffca83,.06).rotation.y=.34;
 }else if(key==='michelus'){
  for(let i=0;i<4;i++){const s=shard(.20+i*.22,.20-i*.1,0,.23,0xff8271);s.rotation.z=.20;}
  for(let i=0;i<3;i++)slash(.6+i*.1,1.4,-.7,0xffb39d,.045);
 }else if(key==='meienberger'){
  const equation=projectileModel('formula');g.add(equation);equation.position.y=.26;
  for(let i=0;i<4;i++)shard(Math.cos(i*Math.PI/2)*.68,Math.sin(i*Math.PI/2)*.68,0,.12,0x78e4ff);
 }else if(key==='siegenthaler'){
  for(let i=0;i<7;i++)shard(Math.cos(i*.9)*.65,Math.sin(i*.9)*.65,0,.14,0xffd87a);
  slash(.64,2.0,-.6,0xf9c766,.03);
 }else if(key==='hagrid'){
  for(let i=0;i<3;i++){const r=mkRing(.58+i*.24,.045,i%2?0xe9a1ff:0x9e65ff);r.rotation.x=i*.6;r.rotation.y=.6*i;}
  for(let i=0;i<8;i++)shard(Math.cos(i*Math.PI/4)*.85,Math.sin(i*Math.PI/4)*.85,0,.18,0xc48aff);
 }else if(key==='hit'){
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const s=shard(Math.cos(a)*.42,Math.sin(a)*.42,0,.13,0xffe5a6);s.rotation.z=a;}
 }
 g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});return g;
}
// Shared cinematic accents are small, world-space and non-blocking: orbiting
// charge streaks, expanding release crescents and airy portal fragments.
const accentHalo=(()=>{
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const r=Math.hypot((x-31.5)/32,(y-31.5)/32),i=(y*size+x)*4;
  data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(Math.max(0,1-r)**2*255);
 }
 const tex=new T.DataTexture(data,size,size);tex.needsUpdate=true;return tex;
})();
function accentModel(key){
 const g=new T.Group(),kind=key.split(':')[1],portal=key.startsWith('portal:'),color=colors[kind]||0x91d9ff;
 const halo=new T.Sprite(new T.SpriteMaterial({map:accentHalo,color,transparent:true,opacity:.25,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
 halo.name='accent-halo';g.add(halo);
 const n=portal?9:6;
 for(let i=0;i<n;i++){
  const arc=mesh(g,geo('accent-arc',()=>new T.TorusGeometry(1,.035,5,16,Math.PI*.50)),glow(i%3===0?0xf3fbff:color,.55));
  arc.name='accent-arc';arc.userData.phase=i/n;
 }
 for(let i=0;i<(portal?8:4);i++){
  const o=mesh(g,geo('accent-streak',()=>new T.OctahedronGeometry(1)),glow(color,.5));
  o.name='accent-spark';o.userData.phase=i/(portal?8:4);
 }
 // Branching 3D arcs are built once, never regenerated during the fight.
 // Wind, football and liquid effects retain their distinct visual identities.
 if(['hagrid','hussein','basile','meienberger','wojciech','sahur','michelus'].includes(kind)){
  for(let j=0;j<4;j++){
   const bolt=new T.Group();bolt.name='accent-bolt';bolt.userData.phase=j/4;g.add(bolt);
   const points=[[0,0,0],[.18,.18,.02],[.26,.09,.08],[.48,.32,-.035],[.65,.24,.06],[.83,.48,0]];
   const segments=points.slice(1).map((p,i)=>[points[i],p]).concat([[[.26,.09,.08],[.40,-.04,.10]],[[.48,.32,-.035],[.49,.48,.10]]]);
   const outer=glow(color,.45),inner=glow(0xf5fbff,.9);
   for(const [material,r] of [[outer,.034],[inner,.012]]){
    const pieces=new T.InstancedMesh(geo('bolt-segment',()=>new T.CylinderGeometry(1,1,1,5)),material,segments.length),o=new T.Object3D();
    const up=new T.Vector3(0,1,0);
    segments.forEach(([a,b],i)=>{const start=new T.Vector3(...a),end=new T.Vector3(...b),d=end.clone().sub(start);
     o.position.copy(start.add(end).multiplyScalar(.5));o.scale.set(r,d.length(),r);o.quaternion.setFromUnitVectors(up,d.normalize());o.updateMatrix();pieces.setMatrixAt(i,o.matrix);
    });pieces.computeBoundingSphere();bolt.add(pieces);
   }
   bolt.userData.outer=outer;bolt.userData.inner=inner;
  }
 }
 g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
 return g;
}
function updateAccent(g,age,energy,mode,dir=1,low=false){
 const portal=mode==='portal',charge=mode==='charge',phase=clamp(age,0,1);
 for(let i=0;i<g.children.length;i++){
  const o=g.children[i];if(o.name==='accent-halo'){const size=charge?.75+phase:portal?1+phase*1.7:1+phase*2;o.scale.set(size,size*(portal?1.35:.72),1);o.material.opacity=energy*.38;continue;}
  const p=o.userData.phase,a=p*Math.PI*2+phase*(charge?3.8:1.5),r=charge?1.12-.60*phase:portal?.28+1.0*phase:.16+1.35*phase;
  o.visible=!low||i%2===0;
  if(o.name==='accent-bolt'){
   o.visible=!low||i%2===0;
   o.position.set(Math.cos(a)*r*.32,Math.sin(a)*r*.30,.12);
   o.rotation.set(.45*Math.sin(a),.55*Math.cos(a),a);o.scale.setScalar((charge?.45+.45*phase:.65+phase*.58));
   o.userData.outer.opacity=energy*.54;o.userData.inner.opacity=energy*.92;
  }else if(o.name==='accent-arc'){
   o.position.set(0,0,portal?.02:0);o.rotation.set(portal?0:.32*Math.sin(a),portal?0:.45*Math.cos(a),a);
   o.scale.set(r,r*(portal?1.35:.78),r);o.material.opacity=energy*(.32+.17*Math.sin(a*2)**2);
  }else{
   o.position.set(Math.cos(a)*r,Math.sin(a)*r*(portal?1.35:.8),.05+.10*Math.sin(a*3));
   o.rotation.set(0,0,a);o.scale.set(.10+.10*phase,.018,.035);o.material.opacity=energy*.56;
  }
 }
 g.rotation.y=portal?0:dir*.22;
}
function puddleModel(){
 const g=new T.Group(),shape=new T.Shape(),N=64;
 for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,r=1+.07*Math.sin(a*5)+.04*Math.cos(a*9);const x=Math.cos(a)*r,y=Math.sin(a)*r*.39;i?shape.lineTo(x,y):shape.moveTo(x,y);}
 const p=mesh(g,geo('organic-milk-puddle',()=>new T.ShapeGeometry(shape,32)),mat(0xf1fbff,.28,.03,.12),0,.035,0);p.rotation.x=-Math.PI/2;p.castShadow=false;
 for(let i=0;i<6;i++){const a=i*2.3999;const r=.12+(i%3)*.07;const o=ring(g,glow(0xffffff,.52),Math.cos(a)*.55,.043,Math.sin(a)*.22,r,.035);o.rotation.x=-Math.PI/2;o.scale.y=.45;}
 return g;
}
export class Effects3D{
 constructor(scene){
  this.root=group(scene);this.projectiles=new Pool(this.root,projectileModel);this.specials=new Pool(this.root,fxModel);
  this.discs=new Pool(this.root,k=>disc(k==='hero'?0x75efdd:k==='hazard'?0xffbc58:k==='spell'?0xc18aff:k==='opponent'?0xffb575:0x88d3eb,k==='ally'||k==='opponent'?.39:.7));
  this.hearts=new Pool(this.root,()=>{const g=new T.Group();mesh(g,heartGeometry,mat(0xf75d83,.48,.05,.15));return g;});
  this.areas=new Pool(this.root,puddleModel);this.accents=new Pool(this.root,accentModel);
  this.max=100;const g=new T.BufferGeometry(),positions=new Float32Array(this.max*3),colors=new Float32Array(this.max*3);
  g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setDrawRange(0,0);
  this.points=new T.Points(g,new T.PointsMaterial({size:.078,vertexColors:true,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));this.points.frustumCulled=false;this.root.add(this.points);this.color=new T.Color();
 }
 update(frame,toWorld,quality,models=new Map()){
  for(const p of [this.projectiles,this.specials,this.discs,this.hearts,this.areas,this.accents])p.begin();
  const set=(obj,x,y,z=0)=>{const w=toWorld(x,y);obj.position.set(w.x,w.y,z);};
  const now=frame.now*.001,low=quality.particles<=24;
  for(const p of frame.projectiles.slice(0,40)){
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
   const kind=p.kind||p.type||'energy',o=this.projectiles.get(kind);set(o,p.x,p.y,.10);
   if(p.exploded){o.visible=false;const impact=this.specials.get(kind==='football'?'lorenzo':kind==='poland'?'wojciech':'hit');set(impact,p.x,p.y,.08);impact.scale.setScalar(Math.max(.5,(p.r||p.radius||62)/64));impact.rotation.z=now*2;continue;}
   o.scale.setScalar(1);o.rotation.set(kind==='formula'?0:now*2,kind==='formula'?0:now*4,kind==='formula'?0:now*3);
   if(kind==='football'||kind==='poland'||kind==='goonmil'){const tail=this.specials.get(kind==='poland'?'wojciech':'lorenzo');set(tail,p.x-Math.sign(p.vx||1)*25,p.y,.02);tail.scale.setScalar(.40);tail.rotation.set(0,p.vx<0?Math.PI:0,0);}
  }
  for(const a of frame.areas.slice(0,12)){const o=this.areas.get('milk');set(o,a.x,frame.ground);o.scale.setScalar(Math.max(.2,(a.radius||30)/64));o.rotation.y=0;for(let i=1;i<o.children.length;i++){const r=o.children[i],s=1+.11*Math.sin(now*4+i);const base=.12+((i-1)%3)*.07;r.scale.set(base*s,base*s*.45,base);}}
  for(const h of frame.hearts.slice(0,8)){const o=this.hearts.get('heart');set(o,h.x,h.y+Math.sin(now*3)*4,.13);o.rotation.y=now*1.9;}
  if(frame.marker){const o=this.discs.get('hero');set(o,frame.marker.x,frame.ground);o.scale.set(.43,1,.70);}
  for(const f of frame.fighters)if(f.hp>0&&f!==frame.marker&&f.kind!=='trainingDummy'&&f.kind!=='basileClone'){
   const hostile=f.team==='boss'||frame.duel&&f.team==='remote',o=this.discs.get(hostile?'opponent':'ally');set(o,f.x,frame.ground);
   const r=f.team==='boss'?.60:.40;o.scale.set(r,1,r*1.6);
  }
  if(frame.hazard){const o=this.discs.get('hazard');set(o,frame.hazard.x,frame.ground);o.scale.set(.63+.15*Math.sin(now*10),1,1.05);}
  for(const f of frame.fighters){
   if(f.hp<=0)continue;
   const sp=specialState(f),kind=f.kind,h=CHARACTERS[kind]?.height||2.4,dir=f.dir<0?-1:1;
   const m=models.get(f.playerId||f.entityId||f.id||f),origin=new T.Vector3();
   if((f.stun||f.flash)>0&&(f.stun||f.flash)<10){const hit=this.specials.get('hit');set(hit,f.x,f.y-h*32,.42);hit.rotation.z=0;hit.scale.setScalar(.55+((f.stun||f.flash)/10)*.35);}
   if(f.kind==='basileClone'&&f.cloneLife>565){
    const age=clamp((600-f.cloneLife)/35,0,1),portal=this.accents.get('portal:basile');
    set(portal,f.x,f.y-65,.30);portal.scale.set(1.05,1.05,1);updateAccent(portal,age,1-smooth(age),'portal',dir,low);
   }
   if((f.benommenTimer||f.stun)>26){const dizzy=this.specials.get('mischa');set(dizzy,f.x,f.y-h*59,.20);dizzy.scale.setScalar(.38);dizzy.rotation.set(0,now*2,.4);}
   if(!sp)continue;
   if(kind!=='goonmil'&&sp.phase!=='ready'&&sp.phase!=='recover'){
    const charge=sp.phase==='charge'||sp.phase==='spellCharge';
    const impact=sp.phase==='release'||sp.phase==='spellBurst'||sp.phase==='roll'||sp.phase==='boost';
    if(charge||impact){
     const energy=charge?smooth(sp.charge)*.75:sp.impact*.70;
     if(energy>.035){
      const accent=this.accents.get((charge?'charge:':'release:')+kind);
      if((kind==='backu'||kind==='goldenBacku')&&m?.mouth&&charge){m.mouth.getWorldPosition(origin);accent.position.copy(origin);accent.position.z+=.22;accent.scale.setScalar(.64);}
      else if(kind==='lorenzo'&&m&&impact){m.legs[1][2].getWorldPosition(origin);accent.position.copy(origin);accent.position.z+=.22;accent.scale.setScalar(.72);}
      else{set(accent,f.x,f.y-h*28,.18);accent.scale.setScalar(kind==='hagrid'?1.4:.95);}
      updateAccent(accent,charge?sp.charge:clamp((sp.age-(sp.release||0))/30,0,1),energy,charge?'charge':'release',dir,low);
     }
    }
   }
   // Charge objects are attached to the actual rig, rather than floating at
   // a hard-coded screen position.
   if(sp.phase==='charge'){
    const propKind={lorenzo:'football',wojciech:'poland',mischa:'mischa',goonmil:'goonmil',meienberger:'formula',siegenthaler:'cheese'}[kind];
    if(propKind&&(kind!=='lorenzo'||sp.age>12&&!sp.online)){
     const prop=this.projectiles.get(propKind);
     if(kind==='lorenzo'){
      const t=smooth((sp.age-12)/70);
      set(prop,f.x+dir*(18+6*t),f.y-58-72*t-39*Math.sin(Math.PI*t),.10);
      if(m&&sp.age>72){m.legs[1][2].getWorldPosition(origin);origin.x+=dir*.16;origin.z+=.16;prop.position.lerp(origin,smooth((sp.age-72)/10));}
     }else if(m){m.hands[1].getWorldPosition(origin);prop.position.copy(origin);prop.position.x+=dir*.20;prop.position.y+=.28;prop.position.z+=.17;}
     else set(prop,f.x+dir*25,f.y-h*35,.22);
     prop.rotation.set(0,0,kind==='formula'?0:Math.sin(sp.age*.08)*.25);prop.scale.setScalar(kind==='mischa'?.80:1);
    }
   }
   if(kind==='backu'||kind==='goldenBacku'){
    if(sp.phase!=='release'||sp.impact<=.02)continue;
    const o=this.specials.get(kind);
    if(m?.mouth){m.mouth.getWorldPosition(origin);o.position.copy(origin);o.position.x+=dir*.10;}
    else set(o,f.x+dir*20,f.y-h*48,.2);
    o.rotation.set(0,dir<0?Math.PI:0,0);o.scale.set(.30+.88*sp.impact,.42+.74*sp.impact,.65+.40*sp.impact);
    const age=Math.max(0,sp.age-sp.release);
    o.children[0].rotation.x=age*.045;
    for(const streak of o.children[0].children){const u=(age*.075+streak.userData.phase)%1;streak.scale.x=.76+.24*u;streak.material.opacity=sp.impact*(.24+.28*Math.sin(Math.PI*u));}
    for(const pulse of o.children.slice(1)){
     const u=(age*.065+pulse.userData.phase)%1,r=.075+.47*u;
     pulse.position.x=.13+3.27*u;pulse.scale.set(r,r*.68,r);pulse.rotation.x=age*.09+pulse.userData.phase*6.28;
     pulse.material.opacity=sp.impact*.62*Math.sin(Math.PI*u);
    }
    continue;
   }
   if(kind==='hagrid'){
    if(['spellCharge','spellBurst','charge','roll'].includes(sp.phase)){
     const o=this.specials.get(kind);set(o,f.x,f.y-h*31,.20);o.scale.setScalar(.65+sp.charge*.95+sp.impact*.8);o.rotation.set(0,now*1.8,now*.9);
     if(sp.phase==='spellCharge'||sp.phase==='spellBurst')for(const target of frame.fighters.filter(x=>x.team!=='boss'&&x.hp>0&&Math.abs(x.x-f.x)<430)){
      const r=this.discs.get('spell');set(r,target.x,frame.ground);r.scale.set(.65+sp.impact*.32,1,1.05+sp.impact*.3);
      if(sp.phase==='spellBurst'){const burst=this.specials.get('hagrid');set(burst,target.x,target.y-65,.27);burst.scale.setScalar(.52+sp.progress*.7);burst.rotation.set(0,now*2,now);}
     }
    }continue;
   }
   if(sp.phase==='ready')continue;
   if(sp.phase==='boost'||(kind==='hussein'&&f.mbappeTimer>0)){
    if(kind!=='hussein')continue;
    const o=this.specials.get(kind);set(o,f.x-dir*30,f.y-h*27,.05);o.rotation.set(0,dir<0?Math.PI:0,now*.45);o.scale.setScalar(f.mbappeTimer>270?1.1:.55);continue;
   }
   const strength=Math.max(sp.charge*.6,sp.impact);
   if(strength>.03){
    const o=this.specials.get(kind);set(o,f.x+dir*(kind==='basile'?0:22),f.y-h*(kind==='basile'?26:32),.35);o.rotation.set(0,dir<0?Math.PI:0,now*.3);
    if(m&&['timo','sahur','michelus','mischa','wojciech','siegenthaler','meienberger'].includes(kind)){
     m.hands[1].getWorldPosition(origin);o.position.copy(origin);o.position.x+=dir*.20;o.position.z+=.14;
    }
    o.scale.setScalar(.35+.85*strength);
   }
  }
  const pos=this.points.geometry.attributes.position,col=this.points.geometry.attributes.color;
  const n=Math.min(quality.particles,this.max,frame.particles.length);
  for(let i=0;i<n;i++){const p=frame.particles[i],w=toWorld(p.x,p.y);pos.setXYZ(i,w.x,w.y,.25+Math.sin(i*2.3)*.22);this.color.set(p.color||0xffffff).multiplyScalar(clamp(p.life/36,.15,1));col.setXYZ(i,this.color.r,this.color.g,this.color.b);}
  pos.needsUpdate=true;col.needsUpdate=true;this.points.geometry.setDrawRange(0,n);
 }
 clear(){for(const p of [this.projectiles,this.specials,this.discs,this.hearts,this.areas,this.accents])p.begin();this.points.geometry.setDrawRange(0,0);}
}
