// Original 3D scene for Pulse Arena, using the existing game rigs and Three.js.
import {T,mat,box,cyl,ell,ring,mesh,group,geo,glow,seeded} from '../three-d/geometry.mjs';
import {createCharacter,CHARACTERS} from '../three-d/characters.mjs';
import {damping,shortestAngle,motionStyle} from '../three-d/motion.mjs';
import {LIMIT,HOUSES,TREES,STATIC_COLLIDERS,WALKWAY,HILL,physicalWalls,contains,surfaceHeight,lineOfSight,clamp} from './core.mjs';
import {buildIslandWorld} from './island-world.mjs';
import {addTerrain} from './island-terrain.mjs';
import {createIslandWater,updateIslandWater} from './island-water.mjs';
import {createIslandFoliage,updateIslandFoliage} from './island-foliage.mjs';
const color={heal:0xff727c,shield:0x6cb3ff,material:0xffce70,charge:0xa5ffca,boost:0xc89cff};
const dark=mat(0x233542,.72,.18),grass=mat(0x75a77a,.94,0,0,'fabric'),stone=mat(0xacc3bf,.92,0,0,'stone'),road=mat(0x626f82,.9,0,0,'stone'),wood=mat(0x9d6b48,.88,0,0,'wood'),white=mat(0xeaf2dc,.8),glass=mat(0x72c6db,.3,.20,.09);
const beam=mat(0x4d6170,.64,.26),cyan=mat(0x6df5ef,.32,.2,.7);
function staticBatch(root){
 root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),buckets=new Map();
 root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.userData.dynamic||Array.isArray(o.material))return;let p=o.parent;while(p&&p!==root){if(p.userData.dynamic)return;p=p.parent;}const key=o.geometry.uuid+':'+o.material.uuid;const a=buckets.get(key)||[];a.push(o);buckets.set(key,a);});
 for(const list of buckets.values())if(list.length>2){
  const inst=new T.InstancedMesh(list[0].geometry,list[0].material,list.length);
  list.forEach((o,i)=>{inst.setMatrixAt(i,inv.clone().multiply(o.matrixWorld));o.removeFromParent();});inst.computeBoundingSphere();inst.castShadow=false;inst.receiveShadow=true;root.add(inst);
 }
}
function bench(g,x,z){
 box(g,wood,x,.51,z,2.8,.16,.71);box(g,wood,x,.94,z-.31,2.8,.38,.10);
 for(const dx of [-1.0,1]){box(g,beam,x+dx,.26,z,.15,.52,.63);box(g,beam,x+dx,.72,z-.30,.11,.62,.11);}
}
function streetLamp(g,x,z){const pole=mat(0x344a58,.42,.48),light=glow(0xffd99a,.85);cyl(g,pole,x,1.75,z,.075,3.5,.075);cyl(g,pole,x+.42,3.42,z,.055,.9,.055).rotation.z=Math.PI/2;box(g,pole,x+.82,3.34,z,.8,.12,.30);ell(g,light,x+.82,3.20,z,.24,.12,.24);}
function shrub(g,x,z,rng){const m=mat(0x477d59,.96,0,0,'fabric');for(let i=0;i<4;i++){const a=i*1.57,s=.35+rng()*.18;ell(g,m,x+Math.cos(a)*.35,.32+(i%2)*.08,z+Math.sin(a)*.32,s,.38,s);}}
function fence(g,x,z,w,rotation=0){const part=group(g,x,0,z),rail=mat(0x526a72,.62,.25);part.rotation.y=rotation;for(let xx=-w/2;xx<=w/2+.01;xx+=1.5)cyl(part,rail,xx,.9,0,.045,1.8,.045);box(part,rail,0,.55,0,w,.07,.07);box(part,rail,0,1.55,0,w,.07,.07);}
function walkwayMesh(g,b){const part=group(g,b.x,b.base||0,b.z),m=mat(0x536b78,.72,.2);part.rotation.y=(b.rotation||0)*Math.PI/2;if(b.type==='floor')box(part,m,0,b.h/2,0,b.w,b.h,b.d);else{const len=Math.hypot(b.h,b.d),panel=box(part,m,0,b.h/2,0,b.w,.18,len);panel.rotation.x=-Math.atan2(b.h,b.d);for(const x of [-b.w/2+.08,b.w/2-.08]){const rail=box(part,mat(0x647f8d,.6,.2),x,b.h/2+.12,0,.12,.15,len);rail.rotation.x=-Math.atan2(b.h,b.d);}}return part;}
function tree(g,x,z,rng){
 const trunk=cyl(g,wood,x,1.35,z,.24,2.7,.11);trunk.rotation.z=(rng()-.5)*.1;
 const crown=group(g,x,2.65,z);crown.userData.dynamic=true;
 for(let i=0;i<5;i++){const a=i*2.4,sz=.8+rng()*.35;ell(crown,mat(i%2?0x51875e:0x609760,.87),Math.cos(a)*.65,.3+i*.27,Math.sin(a)*.58,sz,sz*.95,sz);}
 crown.castShadow=false;return crown;
}
function house(parent,h){
 const {x,z,w,d}=h,g=group(parent,x,0,z),wall=mat(h.color,.9,0,0,'stone'),foundation=mat(0xc2c6b9,.8),roofMat=mat(0x4c6875,.78,.12);
 box(g,foundation,0,.07,0,w+.3,.14,d+.3);box(g,wall,-w/2,1.5,0,.35,3,d);box(g,wall,w/2,1.5,0,.35,3,d);box(g,wall,0,1.5,-d/2,w,3,.35);
 for(const sign of [-1,1]){box(g,wall,sign*(w+2.6)/4,1.5,d/2,(w-2.6)/2,3,.35);box(g,roofMat,sign*(w+2.6)/4,.25,d/2+.20,(w-2.6)/2,.48,.09);}
 // The accessible doorway deliberately remains open.
 box(g,roofMat,0,2.75,d/2+.03,2.6,.5,.38);box(g,wood,0,.14,d/2+.45,2.8,.28,.8);
 for(const xx of [-w*.30,w*.30]){box(g,roofMat,xx,1.67,d/2+.20,1.45,1.28,.09);box(g,glass,xx,1.67,d/2+.26,1.24,1.07,.04);box(g,white,xx,1.67,d/2+.30,.05,1.07,.035);box(g,white,xx,1.67,d/2+.30,1.22,.05,.035);}
 for(const side of [-1,1])for(const zz of [-d*.25,d*.25]){box(g,roofMat,side*(w/2+.18),1.65,zz,.09,1.2,1.3);box(g,glass,side*(w/2+.23),1.65,zz,.04,1.02,1.1);}
 // Partial roof and visible rafters keep interiors readable in a third-person camera.
 const roof=group(g,0,3.15,0);roof.userData.dynamic=true;
 for(const side of [-1,1]){const panel=box(roof,roofMat,side*w*.25,.35,0,w*.55,.13,d+.65);panel.rotation.z=-side*.24;}
 box(roof,beam,0,.95,0,.24,.12,d+.6);
 for(const side of [-1,1]){box(g,wood,side*(w*.30),.38,-d*.25,1.1,.76,.8);box(g,white,side*w*.30,.80,-d*.25,1.15,.09,.85);}
 return {roof,x,z,w,d};
}
function token(g,p){
 const item=group(g,p.x,.50,p.z),m=mat(color[p.kind],.35,.2,.36);item.userData.dynamic=true;
 mesh(item,geo('pulse-token',()=>new T.OctahedronGeometry(.34)),m);
 ring(item,glow(color[p.kind],.7),0,-.20,0,.48,.045).rotation.x=-Math.PI/2;
 if(p.kind==='heal'){box(item,white,0,0,.26,.13,.42,.06);box(item,white,0,0,.26,.42,.13,.06);}
 else if(p.kind==='shield')box(item,white,0,0,.25,.26,.26,.05);
 return item;
}
function createDoor(parent,door){
 const hinge=group(parent,door.x-door.w/2,door.base,door.z);hinge.userData.dynamic=true;
 const panel=mat(0x805a3f,.78,0,0,'wood'),trim=mat(0x344c58,.6,.2),handle=mat(0xe4c17c,.38,.55);
 box(hinge,panel,door.w/2,door.h/2,0,door.w,door.h,.13);box(hinge,trim,door.w/2,door.h-.12,0,door.w,.16,.16);
 ell(hinge,handle,door.w-.20,door.h*.48,.10,.07,.07,.07);
 return hinge;
}
function crate(parent,c){
 const g=group(parent,c.x,0,c.z);g.userData.dynamic=true;
 box(g,dark,0,.36,0,1.25,.72,1.04);box(g,mat(0x497d98,.68,.24),0,.38,.53,1.20,.64,.11);
 for(const x of [-.45,.45])box(g,mat(0x8aa0ad,.44,.38),x,.36,.60,.12,.72,.06);
 box(g,cyan,0,.42,.62,.26,.12,.05);
 const lid=group(g,0,.75,-.52);box(lid,mat(0xc2924f,.55,.28),0,.08,.52,1.33,.18,1.10);box(lid,dark,0,.19,.52,.20,.04,1.09);
 return {g,lid};
}
// Soft contact shadows remain available even when expensive shadow maps are off.
function contactShadow(parent){
 const n=48,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=Math.hypot((x+.5-n/2)/(n/2),(y+.5-n/2)/(n/2)),p=(y*n+x)*4;data[p]=24;data[p+1]=42;data[p+2]=39;data[p+3]=Math.round(145*Math.pow(Math.max(0,1-r*r),2));}
 const tex=new T.DataTexture(data,n,n);tex.needsUpdate=true;
 const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.85,toneMapped:false});
 const shadow=mesh(parent,geo('pulse-contact-plane',()=>new T.PlaneGeometry(1,1)),m,0,.02,0,1.7,1.25,1);shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;shadow.receiveShadow=false;return shadow;
}
function makeEmitter(model){
 // A toy-like floating energy ring, not a representation of a firearm.
 const g=group(model.hands[1],0,-.05,.14),m=mat(0x21495a,.45,.38);
 ell(g,m,0,0,0,.15,.16,.16);ring(g,cyan,0,.01,.10,.16,.06);ell(g,mat(0xa0fff2,.28,.1,.8),0,.01,.11,.075,.07,.07);
 return g;
}
function createWeather(scene,mobile){
 const count=mobile?150:360,positions=new Float32Array(count*3),seed=seeded(904);
 for(let i=0;i<count;i++){positions[i*3]=(seed()-.5)*34;positions[i*3+1]=seed()*18;positions[i*3+2]=(seed()-.5)*34;}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(positions,3));
 const material=new T.PointsMaterial({color:0xeaf7ff,size:mobile ? .075 : .095,transparent:true,opacity:.68,depthWrite:false,sizeAttenuation:true});
 const points=new T.Points(geometry,material);points.frustumCulled=false;points.visible=false;scene.add(points);
 return {points,positions,count,mode:'clear'};
}
function updateWeather(weather,actor,now,dt){
 const snow=actor.x<-14&&actor.z<-13,rain=actor.x>14&&actor.z<-13,mode=snow?'snow':rain?'rain':'clear';
 weather.points.visible=mode!=='clear';if(mode==='clear'){weather.mode=mode;return;}
 if(weather.mode!==mode){weather.mode=mode;weather.points.material.color.setHex(snow?0xe7f3ff:0x91b9d0);weather.points.material.opacity=snow?.72:.48;weather.points.material.size=snow?.11:.075;}
 const p=weather.positions,fall=snow?2.0:13.5,drift=snow?.7:1.1;
 for(let i=0;i<weather.count;i++){
  const k=i*3;p[k]+=Math.sin(now*.7+i*.31)*dt*drift;p[k+1]-=dt*fall;p[k+2]+=Math.cos(now*.5+i*.23)*dt*drift*.45;
  if(p[k+1]<-.5){p[k]=(Math.sin(i*12.9898)*.5)*30;p[k+1]=15+(i%7)*.4;p[k+2]=(Math.cos(i*7.233)*.5)*30;}
  if(Math.abs(p[k])>18)p[k]*=.65;if(Math.abs(p[k+2])>18)p[k+2]*=.65;
 }
 weather.points.geometry.attributes.position.needsUpdate=true;
 weather.points.position.set(actor.x,0,actor.z);
}
function animateRig(m,a,dt,now){
 const speed=Math.hypot(a.vx,a.vz),run=clamp(speed/(a.sprinting?8.25:5.05),0,1),phase=a.walk*4.6*motionStyle(a.kind).stride*(a.sprinting?1.2:1),air=!a.grounded,sliding=!!a.sliding,crouching=!!a.crouching,mantling=!!a.mantling,swimming=!!a.swimming,pulse=a.lastPulse>0;
 const t=damping(dt,sliding?19:22),blend=(o,k,v)=>o[k]+=(v-o[k])*t;
 m.root.position.set(a.x,a.y,a.z);
 const yaw=m.root.rotation.y+shortestAngle(m.root.rotation.y,a.yaw)*damping(dt,22);m.root.rotation.y=yaw;
 blend(m.body.rotation,'z',a.defeated?-1.43:a.flash>0?.07*Math.sin(now*24):sliding?-.10:crouching?-.05:mantling?.06:0);
 blend(m.body.rotation,'x',a.defeated?-.3:swimming?(a.diving?.42:.12):mantling?-.28:sliding?.34:crouching?.18:a.aiming?-.10:a.sprinting?-.20:-.035*run);
 blend(m.body.position,'y',a.defeated?.45:swimming?Math.sin(phase*1.4)*.045:sliding?-.22:crouching?-.13:air?.04:-.06*run+Math.sin(phase*2)*.025*run);
 blend(m.pivot.rotation,'x',swimming?-.08:sliding?.22:crouching?.16:air?-.13:run*(a.sprinting?.18:.13));
 blend(m.pivot.rotation,'y',Math.sin(phase)*.08*run);
 for(let i=0;i<2;i++){
  const sign=i===0?-1:1,[shoulder,elbow]=m.arms[i],[hip,knee,foot]=m.legs[i],wave=Math.sin(phase+Math.PI*i),swing=a.sprinting?.88:.58;
  blend(shoulder.rotation,'x',a.defeated?-.4:swimming?(i===0?-.48-.22*Math.sin(phase):-.48+.22*Math.sin(phase)):mantling?(i===0?-1.72:-1.48):sliding?(i===0?-.92:-.58):crouching?-.58:i===1?(pulse?-1.6:a.aiming?-1.15:-.75):a.aiming?-.95:air?-.55:-wave*swing*run-.22);
  blend(shoulder.rotation,'z',sign*(a.defeated?.40:sliding?.24:mantling?.12:.13));
  blend(elbow.rotation,'x',mantling?-1.12:sliding?(i===0?-.88:-.58):crouching?-.48:i===1?(pulse?-.19:a.aiming?-.55:-.75):a.aiming?-.62:-.55-.25*run);
  blend(hip.rotation,'x',a.defeated?.16:swimming?Math.sin(phase+Math.PI*i)*.48:mantling?(i===0?-.58:.42):sliding?(i===0?1.05:-.68):crouching?.48:air?(i===0?-.40:.27):wave*(a.sprinting?.84:.55)*run);
  blend(knee.rotation,'x',a.defeated?.28:swimming?.38+Math.max(0,Math.sin(phase+Math.PI*i))*.34:mantling?.58:sliding?(i===0?1.36:.94):crouching?.82:air?.62:Math.max(0,-wave)*(a.sprinting?1:.73)*run+.06);
  blend(foot.rotation,'x',sliding?-.28:-(hip.rotation.x+knee.rotation.x)*.25);
 }
 const blink=(now+(m.def.height||0))%4.7;for(const l of m.lids)blend(l.scale,'y',Math.max(.001,blink<.14?.044*Math.sin(blink/.14*Math.PI):.001));
 if(m.aura)m.aura.visible=a.kind==='goldenBacku'&&!a.defeated;
 if(m.bread)m.bread.visible=false;
 m.emitter.scale.setScalar(pulse?1.22:1);
}export class ArenaView{
 constructor(canvas,quality='medium'){
  this.renderer=new T.WebGLRenderer({canvas,antialias:quality!=='low',alpha:false,powerPreference:'high-performance'});
  this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.22;
  this.scene=new T.Scene();this.scene.background=new T.Color(0x86b7c5);this.scene.fog=new T.Fog(0x86b7c5,48,118);this.daySky=new T.Color(0x86b7c5);this.nightSky=new T.Color(0x14253d);this.dayFog=new T.Color(0x86b7c5);this.nightFog=new T.Color(0x1b2c43);
  this.camera=new T.PerspectiveCamera(65,1,.1,130);this.camera.position.set(-23,5,17);
  this.hemi=new T.HemisphereLight(0xe8f7ff,0x748c65,2.35);this.scene.add(this.hemi);
  this.sun=new T.DirectionalLight(0xffe0ac,3.35);this.sun.position.set(-22,35,22);this.scene.add(this.sun,this.sun.target);
  this.sun.shadow.camera.left=-32;this.sun.shadow.camera.right=32;this.sun.shadow.camera.top=32;this.sun.shadow.camera.bottom=-32;this.sun.shadow.camera.far=85;this.sun.shadow.normalBias=.045;
  this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.setQuality(quality);
  this.world=group(this.scene);this.actors=group(this.scene);this.fx=group(this.scene);
  this.shadows=[contactShadow(this.actors),contactShadow(this.actors)];this.crowns=[];this.roofs=[];this.tokens=new Map();this.crates=new Map();this.doors=new Map();this.pulses=[];this.flashes=[];this.lastSize='';this.worldReady=false;
  this.enemyRing=ring(this.actors,glow(0xffa66f,.72),0,.08,0,1.05,.035);this.enemyRing.rotation.x=-Math.PI/2;this.enemyRing.visible=false;
  for(let i=0;i<24;i++){const p=group(this.fx);ell(p,glow(0x9effed,.95),0,0,0,.14,.14,.14);mesh(p,geo('pulse-streak',()=>new T.CylinderGeometry(.035,.055,1.05,8)),glow(0x77fff0,.85),0,0,-.48);p.visible=false;this.pulses.push(p);}
  for(let i=0;i<12;i++){const g=ring(this.fx,glow(0xffd280,.8),0,0,0,.4,.05);g.visible=false;this.flashes.push({g,age:1});}
  this.slideDust=Array.from({length:10},()=>{const d=ell(this.fx,glow(0xb9d0c2,.18),0,0,0,.12,.05,.12);d.visible=false;return d;});
  this.zone=mesh(this.scene,geo('pulse-zone-cylinder',()=>new T.CylinderGeometry(1,1,1,96,1,true)),new T.MeshBasicMaterial({color:0x59e2f0,side:T.DoubleSide,transparent:true,opacity:.12,depthWrite:false}),0,2,0,29,4,29);this.zone.castShadow=false;
  this.zoneRing=ring(this.scene,glow(0x8cf9ed,.85),0,.07,0,1,.012);this.zoneRing.rotation.x=-Math.PI/2;this.zoneRing.castShadow=false;
  this.makeMap();this.target=new T.Vector3();this.camGoal=new T.Vector3();this.camLook=new T.Vector3();this.weather=createWeather(this.scene,matchMedia('(pointer:coarse)').matches||/iPhone|iPod|Android/i.test(navigator.userAgent));
 }
 setQuality(q){this.quality=q;const mobile=matchMedia('(pointer:coarse)').matches||/iPhone|iPod|Android/i.test(navigator.userAgent);const requested=q==='ultra'?2:q==='high'?1.5:q==='medium'?1:.75;const mobileCap=q==='ultra'?1.35:q==='high'?1.2:q==='medium'?.9:.75;this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,mobile?mobileCap:requested));this.renderer.shadowMap.enabled=q!=='low';this.sun.castShadow=q!=='low';const map=mobile?(q==='ultra'?1024:q==='high'?768:q==='medium'?512:256):(q==='ultra'?2048:q==='high'?1536:q==='medium'?768:512);this.sun.shadow.mapSize.set(map,map);this.lastSize='';}
 makeMap(){
  const g=this.world,R=seeded(67);
  addTerrain(g,grass);box(g,road,0,.003,-7,59,.035,4.9);box(g,road,-5,.002,0,4.8,.035,58);
  // Distinct blocks: a park, a sports court, homes and elevated pedestrian bridge.
  box(g,stone,-17,.018,-7,13,.045,2.2);box(g,stone,17,.018,-7,13,.045,2.2);
  box(g,mat(0x498c92,.86),17,.025,16,17,.05,17);
  for(const x of [8.65,25.35])box(g,white,x,.064,16,.09,.03,16.65);
  for(const z of [7.65,24.35,16])box(g,white,17,.064,z,16.65,.03,.09);
  ring(g,mat(0xe5f4e6),17,.065,16,2.5,.018).rotation.x=-Math.PI/2;
  for(const x of [10,24]){box(g,beam,x,1.35,16,.10,2.7,.10);box(g,white,x,.16,16,1.15,.32,1.15);box(g,white,x,2.52,16,.08,.78,1.15);ring(g,mat(0xff9253),x+(x<17?.35:-.35),2.37,16,.34,.07).rotation.x=-Math.PI/2;}
  box(g,mat(0xc0a77a,.95,0,0,'stone'),-17,.024,17,14,.06,14);
  for(const [x,z] of TREES)this.crowns.push(tree(g,x,z,R));
  for(const h of HOUSES)this.roofs.push(house(g,h));
  for(const [x,z] of [[-3,-8],[11,13],[-11,24]])bench(g,x,z);
  for(const [x,z] of [[-24,-8],[-10,-16],[4,-14],[23,4],[-24,8]])streetLamp(g,x,z);
  for(const [x,z] of [[-24,14],[-20,18],[-12,22],[-7,20],[23,19],[26,11],[21,-22],[-22,-22]])shrub(g,x,z,R);
  fence(g,17,7.7,16);fence(g,17,24.3,16);
  fence(g,8.7,10.1,4.8,Math.PI/2);fence(g,8.7,21.9,4.8,Math.PI/2);fence(g,25.3,16,16.6,Math.PI/2);
  for(const x of [-7.6,-2.4])box(g,white,x,.12,-7,.12,.18,59);
  for(const z of [-9.4,-4.6])box(g,white,-5,.12,z,59,.18,.12);
  for(let z=-27;z<27;z+=5)box(g,mat(0xe2d9b8,.8),-5,.06,z,.12,.035,2.0);
  for(const b of WALKWAY)walkwayMesh(g,b);
  // The rounded hill uses the same mathematical surface as locomotion.
  const hillGeometry=geo('pulse-hill',()=>{const n=36,rings=12,verts=[],idx=[];
   for(let j=0;j<=rings;j++)for(let i=0;i<=n;i++){const radius=j/rings*HILL.r,a=i/n*Math.PI*2;verts.push(Math.cos(a)*radius,HILL.h*(.5+.5*Math.cos(Math.PI*radius/HILL.r)),Math.sin(a)*radius);}
   for(let j=0;j<rings;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;idx.push(a,a+1,b,b,a+1,b+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();return g;
  });
  mesh(g,hillGeometry,mat(0x7eaf82,.96),HILL.x,0,HILL.z);
  for(const z of [-3,3])for(const x of [5.3,8.7]){box(g,beam,x,1.5,z,.5,3,.9);box(g,stone,x,2.96,z,.7,.14,1.05);}
  for(const x of [-8,8,22,-22]){cyl(g,beam,x,.15,-4,.27,.3);cyl(g,beam,x,1.55,-4,.055,2.9);box(g,beam,x,3.02,-4,.6,.12,.50);box(g,cyan,x,2.92,-4,.45,.07,.38);}
  for(let i=0;i<30;i++){const x=R()*56-28,z=R()*56-28;if(Math.abs(x+5)<3||Math.abs(z+7)<3)continue;ell(g,mat(0x98b18c,.95),x,.07,z,.30+R()*.16,.09,.24);}
  // Layered grassy terrain beyond the arena boundary for natural depth.
  for(let i=0;i<18;i++){const a=i*Math.PI/9,x=Math.sin(a)*44,z=Math.cos(a)*44;ell(g,mat(i%2?0x78a999:0x91b1a0,.97),x,-1,z,7+R()*9,1+R()*5,8+R()*4);}
  for(let x=-28;x<30;x+=4){box(g,white,x,.042,-7,.95,.02,.08);box(g,white,-5,.042,x,.08,.02,.95);}
  this.islandWorld=buildIslandWorld(g);
  this.roofs.push(...(this.islandWorld.roofs||[]));
  this.islandWater=createIslandWater(g);
  const mobile=matchMedia('(pointer:coarse)').matches||/iPhone|iPod|Android/i.test(navigator.userAgent);
  this.islandFoliage=createIslandFoliage(g,{count:mobile?520:1320});
  staticBatch(g);this.worldReady=true;
 }
 load(s){
  for(const m of this.models||[]){m.root.removeFromParent();m.aura?.material.dispose();}for(const o of this.tokens.values())o.removeFromParent();for(const o of this.crates.values())o.g.removeFromParent();for(const o of this.doors.values())o.removeFromParent();this.tokens.clear();this.crates.clear();this.doors.clear();
  this.models=[s.player,s.cpu].map(a=>{const m=createCharacter(a.kind);m.emitter=makeEmitter(m);m.root.rotation.y=a.yaw;m.root.visible=true;this.actors.add(m.root);return m;});
  for(const p of s.pickups)this.tokens.set(p.id,token(this.actors,p));for(const c of s.crates)this.crates.set(c.id,crate(this.actors,c));for(const d of s.doors||[])this.doors.set(d.id,createDoor(this.world,d));
  this.enemyRing.visible=false;this.camera.position.set(s.player.x-Math.sin(s.player.yaw)*6.8,3.8,s.player.z-Math.cos(s.player.yaw)*6.8);this.camLook.set(s.player.x+Math.sin(s.player.yaw)*20,s.player.y+1.35,s.player.z+Math.cos(s.player.yaw)*20);this.camera.lookAt(this.camLook);this.camera.updateMatrixWorld(true);this.smoothYaw=s.player.yaw;
 }
 getAimAngles(actor){const dx=this.camLook.x-this.camera.position.x,dy=this.camLook.y-this.camera.position.y,dz=this.camLook.z-this.camera.position.z,len=Math.hypot(dx,dy,dz)||1,reach=30,tx=this.camera.position.x+dx/len*reach,ty=this.camera.position.y+dy/len*reach,tz=this.camera.position.z+dz/len*reach,mx=actor.x+Math.sin(actor.yaw)*.72,my=actor.y+1.38,mz=actor.z+Math.cos(actor.yaw)*.72,ax=tx-mx,ay=ty-my,az=tz-mz,h=Math.hypot(ax,az)||1;return {yaw:Math.atan2(ax,az),pitch:Math.atan2(ay,h)};}
 projectActor(a){const p=new T.Vector3(a.x,a.y+(CHARACTERS[a.kind]?.height||2.4)+.28,a.z).project(this.camera),w=this.renderer.domElement.clientWidth,h=this.renderer.domElement.clientHeight;return {x:(p.x*.5+.5)*w,y:(-.5*p.y+.5)*h,visible:p.z>-1&&p.z<1&&p.x>-.98&&p.x<.98&&p.y>-.98&&p.y<.98};}
 event(e){if(e.type==='tag'||e.type==='spark'){const f=this.flashes.find(v=>v.age>=.5)||this.flashes[0];f.age=0;f.g.position.set(e.x??e.actor.x,e.y??e.actor.y+1,e.z??e.actor.z);f.g.rotation.set(0,0,0);}}
 render(s,dt,now,yaw,pitch,zoom){
  const w=this.renderer.domElement.clientWidth,h=this.renderer.domElement.clientHeight;if(w<1||h<1)return;
  const key=w+'x'+h;if(key!==this.lastSize){this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.lastSize=key;}
  this.models.forEach((m,i)=>{const a=i?s.cpu:s.player;animateRig(m,a,dt,now);const sh=this.shadows[i],floor=surfaceHeight(s,a.x,a.z,a.y+.01),height=Math.max(0,a.y-floor);sh.position.set(a.x,floor+.036,a.z);sh.scale.set(1.65+height*.24,1.25+height*.18,1);sh.material.opacity=(this.quality==='high'?.55:.95)*Math.max(.2,1-height*.3);});
  for(const p of s.pickups){const g=this.tokens.get(p.id);g.visible=p.active;g.rotation.y=now*1.7;g.position.y=.58+Math.sin(now*2+p.x)*.10;}
  for(const c of s.crates){const o=this.crates.get(c.id);o.lid.rotation.x+=(-Number(c.open)*1.65-o.lid.rotation.x)*damping(dt,12);}
  for(const d of s.doors||[]){const hinge=this.doors.get(d.id);if(hinge)hinge.rotation.y+=(Number(d.open)*-1.32-hinge.rotation.y)*damping(dt,10);}
  this.pulses.forEach((o,i)=>{const p=s.pulses[i];o.visible=!!p;if(p){o.position.set(p.x,p.y,p.z);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(p.vx,p.vy,p.vz).normalize());}});
  for(const f of this.flashes){f.age+=dt;f.g.visible=f.age<.40;if(f.g.visible){f.g.scale.setScalar(.35+f.age*4);f.g.material.opacity=(1-f.age/.4)*.7;}}
  const actor=s.player;this.slideDust.forEach((d,i)=>{if(!actor.sliding){d.visible=false;return;}const p=(now*2.4+i/10)%1,side=(i%2?1:-1)*(.16+p*.34),back=.35+p*1.2;d.visible=true;d.position.set(actor.x-actor.slideDirX*back-actor.slideDirZ*side,surfaceHeight(s,actor.x,actor.z,actor.y+.1)+.06+p*.42,actor.z-actor.slideDirZ*back+actor.slideDirX*side);d.scale.setScalar(.55+p*1.35);d.material.opacity=(1-p)*.22;});
  this.zone.scale.set(s.zone,4,s.zone);this.zoneRing.scale.set(s.zone,s.zone,1);
  this.crowns.forEach((c,i)=>c.rotation.z=Math.sin(now*1.6+i)*.035);
  for(const h of this.roofs){if(!h?.roof)continue;h.roof.visible=!(Math.abs(s.player.x-h.x)<h.w*.65&&Math.abs(s.player.z-h.z)<h.d*.65);}
  this.enemyRing.visible=!s.cpu.defeated&&lineOfSight(s,s.player,s.cpu);this.enemyRing.position.set(s.cpu.x,surfaceHeight(s,s.cpu.x,s.cpu.z,s.cpu.y)+.07,s.cpu.z);this.enemyRing.scale.setScalar(1+Math.sin(now*4)*.045);
  const a=s.player,dist=a.swimming?4.65:zoom?4.0:a.sliding?4.55:a.sprinting?5.95:5.25,camHeight=a.swimming?(a.diving?.72:1.85):zoom?2.55:a.sliding?2.35:a.sprinting?3.30:2.95,side=zoom?.48:.72;
  this.target.set(a.x,a.y+(a.swimming?(a.diving?.55:1.0):a.sliding?.98:1.45),a.z);this.smoothYaw+=shortestAngle(this.smoothYaw,yaw)*damping(dt,22);
  const sy=Math.sin(this.smoothYaw),cy=Math.cos(this.smoothYaw);
  this.camGoal.set(a.x-sy*dist+cy*side,a.y+camHeight+pitch*2,a.z-cy*dist-sy*side);
  // Camera collision is a presentation-only ray along the desired camera path.
  for(let i=1;i<=12;i++){const t=i/12,x=this.target.x+(this.camGoal.x-this.target.x)*t,z=this.target.z+(this.camGoal.z-this.target.z)*t,y=this.target.y+(this.camGoal.y-this.target.y)*t;
   if(physicalWalls(s).some(b=>contains(b,x,z,.18)&&y<b.base+b.h+.15&&y>b.base)){this.camGoal.lerp(this.target,1-Math.max(.18,(i-1)/12));break;}
  }
  this.camera.position.lerp(this.camGoal,damping(dt,a.sliding?22:20));const desiredFov=zoom?58:a.sprinting?69:65;this.camera.fov+=(desiredFov-this.camera.fov)*damping(dt,8);this.camera.updateProjectionMatrix();this.camLook.set(a.x+sy*20,a.y+(a.swimming?(a.diving?.55:1.0):a.sliding?.98:1.35)+pitch*10,a.z+cy*20);this.camera.lookAt(this.camLook);this.camera.updateMatrixWorld(true);
  updateIslandWater(this.islandWater,now);
  updateIslandFoliage(this.islandFoliage,now);
  updateWeather(this.weather,a,now,dt);
  // A lightweight, continuous day cycle changes the sun, sky and fog together.
  const daylight=.25+.75*(.5+.5*Math.sin(now*.035));
  this.sun.position.set(Math.cos(now*.035)*34,8+daylight*38,Math.sin(now*.035)*34);
  this.sun.intensity=.35+daylight*2.9;this.hemi.intensity=.65+daylight*1.65;
  this.scene.background.copy(this.nightSky).lerp(this.daySky,daylight);
  this.scene.fog.color.copy(this.nightFog).lerp(this.dayFog,daylight);
  this.renderer.render(this.scene,this.camera);
 }
}
