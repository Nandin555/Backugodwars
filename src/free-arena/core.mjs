// Independent, non-realistic pulse-tag arena rules. No changes to career/online core.
export const HEROES=['backu','goldenBacku','lorenzo','wojciech','hussein','timo','mischa','goonmil','basile','sahur','michelus','meienberger','siegenthaler','hagrid'];
export const LIMIT=30, ROUND_TIME=180;
export const DIFFICULTIES={beginner:.22,normal:.43,hard:.68,expert:.88};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
import {terrainHeight} from './island-terrain.mjs';
import {ISLAND_COLLIDERS} from './island-collision.mjs';
import {isIslandWater,WATER_SURFACE} from './island-water.mjs';
const TAU=2*Math.PI,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),angle=a=>Math.atan2(a.x,a.z);
export const rectangle=(x,z,w,d,h=3,base=0)=>({x,z,w,d,h,base});
export const HOUSES=[{x:-17,z:-14,w:9,d:8,color:0xf5c58d},{x:17,z:-15,w:9,d:8,color:0x9ed2df},{x:-17,z:3,w:8,d:7,color:0xdeb7a1}];
export const TREES=[[-23,13],[-18,16],[-12,19],[-23,22],[-8,24],[-25,-24],[-9,-24],[23,20],[26,8],[22,-24],[-24,-3],[8,25]];
export const STATIC_COLLIDERS=[
 ...ISLAND_COLLIDERS,
 ...HOUSES.flatMap(h=>{const {x,z,w,d}=h;return[
  rectangle(x-w/2,z,.35,d),rectangle(x+w/2,z,.35,d),rectangle(x,z-d/2,w,.35),
  rectangle(x-(w+2.6)/4,z+d/2,(w-2.6)/2,.35),rectangle(x+(w+2.6)/4,z+d/2,(w-2.6)/2,.35)
 ];}),
 ...TREES.map(([x,z])=>rectangle(x,z,.85,.85,4)),
 // The sports court has solid rails and one clearly open entrance on its west side.
 rectangle(17,7.7,16,.24,1.8),rectangle(17,24.3,16,.24,1.8),
 rectangle(8.7,10.1,.24,4.8,1.8),rectangle(8.7,21.9,.24,4.8,1.8),
 rectangle(25.3,16,.24,16.6,1.8),
 rectangle(5.3,-3,.5,.9,3),rectangle(8.7,-3,.5,.9,3),rectangle(5.3,3,.5,.9,3),rectangle(8.7,3,.5,.9,3),
 rectangle(-3,-8,3,1,1),rectangle(11,13,3,1,1),rectangle(-11,24,3,1,1)
];
// Elevated recreational walkway, with open passage beneath it.
export const HILL={x:1,z:-23,r:5.6,h:1.6};
export const WALKWAY=[{type:'floor',x:7,z:0,w:4,d:7,h:3,rotation:0,permanent:true},{type:'ramp',x:7,z:-6,w:4,d:5,h:3,rotation:0,permanent:true},{type:'ramp',x:7,z:6,w:4,d:5,h:3,rotation:2,permanent:true}];
export const PICKUP_PLAN=[
 [-23,4,'charge'],[-17,-13,'shield'],[-16,-10,'heal'],[17,-14,'charge'],[17,-11,'boost'],
 [-17,5,'boost'],[-9,14,'heal'],[-24,18,'charge'],[12,20,'shield'],[21,15,'heal'],
 [23,-4,'boost'],[0,-23,'charge'],[1,10,'charge'],[12,-9,'shield'],[-5,-6,'heal']
];
export const CRATE_PLAN=[[-20,-19],[21,-20],[-20,9],[18,9],[0,24],[2,-18]];
export const DOOR_PLAN=[
 {id:'west-market-door',x:-10,z:-16.72,w:1.4,d:.16,h:2.5,base:0},
 {id:'east-market-door',x:10,z:-16.72,w:1.4,d:.16,h:2.5,base:0},
 {id:'farm-shed-door',x:-2,z:24.92,w:1.4,d:.16,h:2.5,base:0}
];
export function adaptSkill(history=[]){
 const recent=history.slice(-6);if(!recent.length)return .43;
 const result=recent.reduce((sum,m)=>sum+(m.won?.18:-.13)+clamp((Number(m.tags)||0)/12,0,1)*.13+((Number(m.collected)||0)>=4?.03:0),0)/recent.length;
 return clamp(.43+result*1.8,.20,.86);
}
export function unlocked(profile){return [...new Set(['backu',...(Array.isArray(profile?.charOwned)?profile.charOwned:[])])].filter(k=>HEROES.includes(k));}
export function readProfile(storage){try{const p=JSON.parse(storage.getItem('legendsArenaProfileV1')||'{}');return p&&typeof p==='object'&&!Array.isArray(p)?p:{};}catch{return {};}}
export function readHistory(storage){try{const a=JSON.parse(storage.getItem('legendsPulseHistoryV1')||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x==='object').slice(-10):[];}catch{return [];}}
function rng(seed){let n=seed>>>0;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
const randKind=(r)=>['heal','shield','charge','boost'][Math.floor(r()*4)];
export function makeMatch({hero='backu',opponent,difficulty='adaptive',history=[],seed=Date.now(),id=String(seed)}={}){
 const random=rng(seed),player=HEROES.includes(hero)?hero:'backu',choices=HEROES.filter(x=>x!==player);
 const other=choices.includes(opponent)?opponent:choices[Math.floor(random()*choices.length)];
 const make=(kind,x,z,yaw)=>({kind,x,z,y:0,vy:0,yaw,vx:0,vz:0,hp:100,shield:0,charge:6,charging:0,inventory:{heal:0,shield:0,boost:0},boost:0,stamina:100,sprintRegenDelay:0,cool:0,flash:0,tags:0,pulses:0,collected:0,itemsUsed:0,grounded:true,walk:0,stepDistance:0,lastPulse:0,aiming:false,sprinting:false,sliding:false,crouching:false,swimming:false,diving:false,slideTime:0,slideWasHeld:false,slideTriggered:false,slideDirX:0,slideDirZ:1,mantling:false,mantleTime:0,mantleDuration:.5,mantleFromX:0,mantleFromZ:0,mantleFromY:0,mantleTargetX:0,mantleTargetZ:0,mantleTargetY:0,mantleArc:0,hurdling:false,hurdleTime:0,landing:0,moveState:'idle',defeated:false});
 return {id,random,elapsed:0,finished:false,result:null,skill:difficulty==='adaptive'?adaptSkill(history):(DIFFICULTIES[difficulty]??.43),difficulty,
  player:make(player,-10,0,Math.PI/2),cpu:make(other,10,0,-Math.PI/2),pickups:PICKUP_PLAN.map(([x,z,kind],i)=>({id:'p'+i,x,z,kind,active:true})),
  crates:CRATE_PLAN.map(([x,z],i)=>({id:'c'+i,x,z,kind:randKind(random),open:false})),
  doors:DOOR_PLAN.map(d=>({...d,open:false})),pulses:[],events:[],zone:28,
  ai:{goal:null,path:[],nextThink:0,action:0,lastSeen:null,patrol:0,stuckTime:0,lastX:10,lastZ:0},serial:0};
}
export function zoneRadius(time){
 const phases=[[0,29],[35,29],[65,22],[95,16],[130,11],[165,5],[180,5]];
 for(let i=1;i<phases.length;i++){const [b,r]=phases[i];if(time<=b){const [a,p]=phases[i-1];return p+(r-p)*clamp((time-a)/(b-a),0,1);}}return 5;
}
function emit(s,type,actor,data={}){s.events.push({id:++s.serial,type,actor,...data});if(s.events.length>80)s.events.shift();}
export const drainEvents=s=>s.events.splice(0);
export function contains(o,x,z,r=0){return Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r;}
function orientedBounds(b){const [w,d]=b.rotation%2?[b.d,b.w]:[b.w,b.d];return {...b,w,d,base:b.base||0};}
export function physicalWalls(){return STATIC_COLLIDERS;}
export function surfaceHeight(s,x,z,y){
 const hillDistance=Math.hypot(x-HILL.x,z-HILL.z);let h=terrainHeight(x,z);if(hillDistance<HILL.r)h=Math.max(h,HILL.h*(.5+.5*Math.cos(Math.PI*hillDistance/HILL.r)));
 for(const b of WALKWAY){
  const bb=orientedBounds(b);if(!contains(bb,x,z))continue;
  let top=b.h+(b.base||0);
  if(b.type==='ramp'){
   const a=b.rotation*Math.PI/2,local=(x-b.x)*Math.sin(a)+(z-b.z)*Math.cos(a);
   top=(b.base||0)+clamp(local/b.d+.5,0,1)*b.h;
  }
  if(b.type==='roof')top=(b.base||0)+b.h;
  if(top<=y+.46)h=Math.max(h,top);
 }
 return h;
}
export function blocked(s,x,z,y=0,r=.36,height=1.85){
 if(Math.abs(x)>LIMIT-r||Math.abs(z)>LIMIT-r)return true;
 return physicalWalls(s).some(o=>contains(o,x,z,r)&&y<o.base+o.h-.06&&y+height>o.base)||(s.doors||[]).some(o=>!o.open&&contains(o,x,z,r)&&y<o.base+o.h-.06&&y+height>o.base);
}
function obstacleAhead(s,a,dx,dz){
 const size=Math.hypot(dx,dz);if(size<.05)return null;
 const nx=dx/size,nz=dz/size,x=a.x+nx*.92,z=a.z+nz*.92;
 return physicalWalls().filter(o=>contains(o,x,z,.34)&&a.y<o.base+o.h-.05&&a.y+1.9>o.base).sort((p,q)=>p.h-q.h)[0]||null;
}
function beginMantle(s,a,o,nx,nz){
 const top=o.base+o.h,height=top-a.y;
 if(height<1.12||height>2.12)return false;
 const projection=(o.x-a.x)*nx+(o.z-a.z)*nz;
 const half=Math.abs(nx)*o.w/2+Math.abs(nz)*o.d/2;
 const travel=Math.max(.82,projection+half+.68);
 const tx=clamp(a.x+nx*travel,-LIMIT+.4,LIMIT-.4),tz=clamp(a.z+nz*travel,-LIMIT+.4,LIMIT-.4);
 if(blocked(s,tx,tz,0,.32,1.75))return false;
 a.mantling=true;a.mantleTime=0;a.mantleDuration=clamp(.44+height*.045,.48,.58);
 a.mantleFromX=a.x;a.mantleFromZ=a.z;a.mantleFromY=a.y;
 a.mantleTargetX=tx;a.mantleTargetZ=tz;a.mantleTargetY=surfaceHeight(s,tx,tz,4);
 a.mantleArc=Math.max(1.55,height+.48);a.vx=0;a.vz=0;a.vy=0;a.grounded=false;a.sliding=false;a.crouching=false;a.sprinting=false;
 emit(s,'mantle',a);return true;
}
function updateMantle(s,a,dt){
 a.mantleTime+=dt;const p=clamp(a.mantleTime/a.mantleDuration,0,1),ease=p*p*(3-2*p);
 a.x=a.mantleFromX+(a.mantleTargetX-a.mantleFromX)*ease;
 a.z=a.mantleFromZ+(a.mantleTargetZ-a.mantleFromZ)*ease;
 a.y=a.mantleFromY+(a.mantleTargetY-a.mantleFromY)*ease+Math.sin(Math.PI*p)*a.mantleArc;
 a.vx=(a.mantleTargetX-a.mantleFromX)/a.mantleDuration;
 a.vz=(a.mantleTargetZ-a.mantleFromZ)/a.mantleDuration;
 if(p>=1){a.mantling=false;a.y=a.mantleTargetY;a.vx*=.34;a.vz*=.34;a.vy=0;a.grounded=true;a.landing=.18;emit(s,'land',a,{mantle:true});}
 a.walk+=Math.hypot(a.vx,a.vz)*dt;
 a.moveState=a.mantling?'mantling':'landing';
}
function updateMovementState(a){
 const speed=Math.hypot(a.vx,a.vz);
 if(a.swimming)a.moveState=a.diving?'diving':'swimming';
 else if(a.mantling)a.moveState='mantling';
 else if(a.sliding)a.moveState='sliding';
 else if(a.crouching)a.moveState='crouch';
 else if(!a.grounded)a.moveState=a.hurdling?'hurdling':a.vy>0?'jump-up':'falling';
 else if(a.landing>0)a.moveState='landing';
 else if(speed<.16)a.moveState='idle';
 else if(a.sprinting)a.moveState='sprint';
 else if(speed<3.05)a.moveState='walk';
 else a.moveState='jog';
}
function move(s,a,input,dt){
 const size=Math.hypot(input.x||0,input.z||0),scale=size>1?1/size:1;
 const ix=(input.x||0)*scale,iz=(input.z||0)*scale;
 a.landing=Math.max(0,a.landing-dt);a.hurdleTime=Math.max(0,a.hurdleTime-dt);
 // Coastal water is a real movement surface: entering it switches to buoyant
 // locomotion, while the existing slide input controls diving below the surface.
 if(a.swimming||isIslandWater(a.x,a.z)){
  if(isIslandWater(a.x,a.z)){
   a.swimming=true;a.sliding=false;a.crouching=false;a.mantling=false;a.sprinting=false;
   a.diving=!!input.slide;
   const speed=a.diving?2.35:3.45,targetX=ix*speed,targetZ=iz*speed,t=1-Math.exp(-dt*5.5);
   a.vx+=(targetX-a.vx)*t;a.vz+=(targetZ-a.vz)*t;
   const steps=Math.max(1,Math.ceil(Math.hypot(a.vx,a.vz)*dt/.16));
   for(let i=0;i<steps;i++){
    const nx=a.x+a.vx*dt/steps,nz=a.z+a.vz*dt/steps;
    if(isIslandWater(nx,nz)||!blocked(s,nx,a.z,0,.30,1.2))a.x=nx;else a.vx=0;
    if(isIslandWater(a.x,nz)||!blocked(s,a.x,nz,0,.30,1.2))a.z=nz;else a.vz=0;
   }
   const targetY=WATER_SURFACE-(a.diving?2.25:.12);
   a.y+=(targetY-a.y)*(1-Math.exp(-dt*7));a.vy=0;a.grounded=true;
   if(size>.05)a.yaw=Math.atan2(a.vx||ix,a.vz||iz);
   a.stamina=Math.min(100,a.stamina+12*dt);a.stepDistance=0;a.walk+=Math.hypot(a.vx,a.vz)*dt;
   updateMovementState(a);return;
  }
  a.swimming=false;a.diving=false;a.y=surfaceHeight(s,a.x,a.z,4);a.vy=0;a.grounded=true;
 }
 if(a.mantling){updateMantle(s,a,dt);updateMovementState(a);return;}
 if(input.jump&&a.sliding){
  a.sliding=false;a.crouching=false;a.vy=input.sprint?8.25:7.35;a.grounded=false;emit(s,'slide',a,{phase:'end'});emit(s,'jump',a);
 }else if(input.jump&&a.grounded){
  const obstacle=obstacleAhead(s,a,ix,iz);
  if(obstacle){
   const height=obstacle.base+obstacle.h-a.y;
   if(height>.18&&height<=1.12){a.hurdling=true;a.hurdleTime=.46;a.vy=8.15;a.grounded=false;emit(s,'hurdle',a);}
   else if(beginMantle(s,a,obstacle,ix,iz)){a.slideTriggered=!!input.slide;updateMantle(s,a,dt);updateMovementState(a);return;}
   else{a.vy=a.sprinting||input.sprint?8.25:7.35;a.grounded=false;emit(s,'jump',a);}
  }else{a.vy=a.sprinting||input.sprint?8.25:7.35;a.grounded=false;emit(s,'jump',a);}
 }
 const currentSpeed=Math.hypot(a.vx,a.vz);
 if(!input.slide)a.slideTriggered=false;
 if(input.slide&&!a.slideTriggered&&a.grounded&&!a.sliding&&currentSpeed>=3.0){
  a.sliding=true;a.crouching=false;a.slideTime=0;a.slideTriggered=true;
  const inv=currentSpeed>0.1?1/currentSpeed:1;a.slideDirX=a.vx*inv;a.slideDirZ=a.vz*inv;
  emit(s,'slide',a,{phase:'start'});
 }
 if(a.sliding&&input.sprint&&!input.slide){a.sliding=false;emit(s,'slide',a,{phase:'end'});}
 a.crouching=!!input.slide&&a.grounded&&!a.sliding&&size<.08&&currentSpeed<3.0;
 let wantsSprint=false;
 if(a.sliding){
  a.slideTime+=dt;
  if(size>.08){
   const steer=1-Math.exp(-dt*2.7);a.slideDirX+=(ix-a.slideDirX)*steer;a.slideDirZ+=(iz-a.slideDirZ)*steer;
   const n=Math.hypot(a.slideDirX,a.slideDirZ)||1;a.slideDirX/=n;a.slideDirZ/=n;
  }
  const slopeX=(surfaceHeight(s,a.x+.35,a.z,4)-surfaceHeight(s,a.x-.35,a.z,4))/.7;
  const slopeZ=(surfaceHeight(s,a.x,a.z+.35,4)-surfaceHeight(s,a.x,a.z-.35,4))/.7;
  const downhill=-(slopeX*a.slideDirX+slopeZ*a.slideDirZ);
  let slideSpeed=Math.hypot(a.vx,a.vz);
  slideSpeed=clamp((slideSpeed+downhill*9.5*dt)*Math.exp(-dt*.72),0,10.2);
  a.vx=a.slideDirX*slideSpeed;a.vz=a.slideDirZ*slideSpeed;
  if(slideSpeed<1.65||a.slideTime>2.1){a.sliding=false;emit(s,'slide',a,{phase:'end'});}
 }else{
  wantsSprint=!!input.sprint&&size>.08&&(a.grounded||a.sprinting)&&a.stamina>.5;
  const speed=(wantsSprint?8.25:5.05)*(a.boost>0?1.20:1);
  const dx=ix*speed,dz=iz*speed,t=1-Math.exp(-dt*(a.grounded?18:5.4));
  a.vx+=(dx-a.vx)*t;a.vz+=(dz-a.vz)*t;
 }
 const radius=a.sliding?.29:.36,height=a.sliding||a.crouching?1.0:1.85;
 const steps=Math.max(1,Math.ceil(Math.hypot(a.vx,a.vz)*dt/.18));
 for(let i=0;i<steps;i++){
  const nx=a.x+a.vx*dt/steps,nz=a.z+a.vz*dt/steps;
  if(!blocked(s,nx,a.z,a.y,radius,height))a.x=nx;else a.vx=0;
  if(!blocked(s,a.x,nz,a.y,radius,height))a.z=nz;else a.vz=0;
 }
 if(input.aim&&Number.isFinite(input.yaw))a.yaw=input.yaw;
 else if(a.sliding&&Math.hypot(a.vx,a.vz)>.1)a.yaw=Math.atan2(a.slideDirX,a.slideDirZ);
 else if(size>.05)a.yaw=Math.atan2(a.vx||ix,a.vz||iz);
 if(!a.grounded){
  a.vy-=18*dt;a.y+=a.vy*dt;
  const floor=surfaceHeight(s,a.x,a.z,a.y+.46);
  if(a.y<=floor){a.y=floor;a.vy=0;a.grounded=true;a.hurdling=false;a.landing=.20;emit(s,'land',a);}
 }else{
  const floor=surfaceHeight(s,a.x,a.z,a.y+.46);
  if(floor>=a.y-.08&&floor-a.y<=.55){a.y=floor;a.vy=0;}
  else{a.grounded=false;a.vy=0;}
 }
 a.sprinting=wantsSprint&&!a.sliding&&Math.hypot(a.vx,a.vz)>1.2;
 if(a.sprinting){a.stamina=Math.max(0,a.stamina-27*dt);a.sprintRegenDelay=.85;}
 else{a.sprintRegenDelay=Math.max(0,a.sprintRegenDelay-dt);if(a.sprintRegenDelay<=0)a.stamina=Math.min(100,a.stamina+22*dt);}
 const walked=Math.hypot(a.vx,a.vz)*dt;a.walk+=walked;
 if(a.grounded&&!a.sliding&&!a.mantling&&walked>.008){
  a.stepDistance+=walked;
  if(a.stepDistance>=.88){a.stepDistance%=.88;const surface=HOUSES.some(h=>contains(h,a.x,a.z))?'gym':Math.abs(a.x+5)<2.4||Math.abs(a.z+7)<2.5?'school':a.x>8.5&&a.z>7.5&&a.z<24.5?'stadium':'forest';emit(s,'step',a,{surface});}
 }else if(!a.grounded)a.stepDistance=0;
 updateMovementState(a);
}function applyPickup(s,a,kind){
 if(kind==='charge')a.charge=6;
 else a.inventory[kind]=Math.min(3,(a.inventory[kind]||0)+1);
 a.collected++;emit(s,'pickup',a,{kind});
}
export function interact(s,a){
 const door=(s.doors||[]).find(d=>dist(a,d)<2.4);
 if(door){if(a===s.cpu){if(door.open)return false;door.open=true;}else{if(door.open&&contains(door,a.x,a.z,.55))return false;door.open=!door.open;}emit(s,'door',a,{doorId:door.id,open:door.open});return true;}
 const c=s.crates.find(c=>!c.open&&dist(a,c)<2.4);
 if(c){c.open=true;applyPickup(s,a,c.kind);emit(s,'crate',a,{crateId:c.id});return true;}
 const p=s.pickups.find(p=>p.active&&dist(a,p)<1.9);
 if(p){p.active=false;applyPickup(s,a,p.kind);return true;}return false;
}
export function useItem(s,a,kind){
 if(!(a.inventory[kind]>0)||!['heal','shield','boost'].includes(kind))return false;
 if(kind==='heal'&&a.hp>=100||kind==='shield'&&a.shield>=50)return false;
 a.inventory[kind]--;a.itemsUsed++;
 if(kind==='heal')a.hp=Math.min(100,a.hp+28);else if(kind==='shield')a.shield=Math.min(50,a.shield+25);else a.boost=8;
 emit(s,'item',a,{kind});return true;
}
export function recharge(s,a){if(a.charge<6&&a.charging<=0){a.charging=1.2;emit(s,'charge',a);return true;}return false;}
function pulse(s,a,pitch=0,yaw=a.yaw){
 if(a.cool>0||a.charge<=0||a.charging>0)return false;
 a.cool=.32;a.charge--;a.pulses++;a.lastPulse=.20;
 const p=clamp(pitch,-.38,.34),direction=Number.isFinite(yaw)?yaw:a.yaw,v=29;
 s.pulses.push({id:'e'+(++s.serial),x:a.x+Math.sin(direction)*.72,z:a.z+Math.cos(direction)*.72,y:a.y+1.38,vx:Math.sin(direction)*v*Math.cos(p),vz:Math.cos(direction)*v*Math.cos(p),vy:Math.sin(p)*v,owner:a,ttl:1.25});emit(s,'pulse',a);return true;
}
function tag(s,source,target,value){
 const absorbed=Math.min(target.shield,value);target.shield-=absorbed;target.hp=Math.max(0,target.hp-(value-absorbed));target.flash=.26;source.tags++;
 emit(s,'tag',target,{source:source.kind,value});if(!target.hp)target.defeated=true;
}
function stepPulses(s,dt){
 for(const p of s.pulses){
  p.ttl-=dt;if(p.ttl<=0)continue;
  const ox=p.x,oy=p.y,oz=p.z;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;
  if(STATIC_COLLIDERS.some(o=>contains(o,p.x,p.z,.10)&&p.y>=o.base&&p.y<=o.base+o.h)||p.y<0||Math.abs(p.x)>LIMIT||Math.abs(p.z)>LIMIT){p.ttl=0;continue;}
  const a=p.owner===s.player?s.cpu:s.player;
  const steps=Math.max(1,Math.ceil(Math.hypot(p.x-ox,p.y-oy,p.z-oz)/.22));let hit=false;
  for(let i=1;i<=steps;i++){const t=i/steps,x=ox+(p.x-ox)*t,y=oy+(p.y-oy)*t,z=oz+(p.z-oz)*t;if(!a.defeated&&Math.hypot(a.x-x,a.z-z)<.78&&Math.abs(a.y+1.1-y)<1.25){p.x=x;p.y=y;p.z=z;p.ttl=0;tag(s,p.owner,a,16);hit=true;break;}}
  if(hit)continue;
 }
 s.pulses=s.pulses.filter(p=>p.ttl>0);
}
// Grid routing for a fictional game character. No real-world tactics or simulation.
export function route(s,start,goal){
 const size=2,grid=29,idx=(v)=>clamp(Math.round((v+28)/size),0,grid-1),point=(i)=>({x:(i%grid)*size-28,z:Math.floor(i/grid)*size-28});
 const first=idx(start.z)*grid+idx(start.x),last=idx(goal.z)*grid+idx(goal.x),queue=[first],parent=new Int16Array(grid*grid).fill(-1);parent[first]=first;
 const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],height=p=>surfaceHeight(s,p.x,p.z,1e6);
 let end=first,best=dist(point(first),goal);
 for(let i=0;i<queue.length;i++){const u=queue[i],p=point(u),dd=dist(p,goal);if(dd<best){best=dd;end=u;}if(u===last){end=u;break;}
  for(const [dx,dz] of dirs){
   const x=u%grid+dx,z=Math.floor(u/grid)+dz;if(x<0||z<0||x>=grid||z>=grid)continue;
   const j=z*grid+x,n=point(j);if(parent[j]>=0)continue;
   const h=height(n);if(Math.abs(h-height(p))>1.25||blocked(s,n.x,n.z,h,.44))continue;
   if(dx&&dz){const sideX={x:p.x+dx*size,z:p.z},sideZ={x:p.x,z:p.z+dz*size};if(blocked(s,sideX.x,sideX.z,height(sideX),.44)||blocked(s,sideZ.x,sideZ.z,height(sideZ),.44))continue;}
   parent[j]=u;queue.push(j);
  }
 }
 const path=[];for(let i=end;i!==first;i=parent[i])path.unshift(point(i));return path;
}
export function lineOfSight(s,a,b){const n=Math.ceil(dist(a,b)/.45);for(let i=1;i<n;i++){const t=i/n;if(blocked(s,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,1.1,.02))return false;}return true;}
function aiInput(s,dt){
 const a=s.cpu,p=s.player,ai=s.ai,d=dist(a,p),see=d<26&&lineOfSight(s,a,p);ai.nextThink-=dt;ai.action-=dt;
 if(see)ai.lastSeen={x:p.x,z:p.z,until:s.elapsed+4};
 const moved=Math.hypot(a.x-ai.lastX,a.z-ai.lastZ);ai.lastX=a.x;ai.lastZ=a.z;
 if(!see&&dist(a,ai.goal||p)>2&&Math.hypot(a.vx,a.vz)<.28&&moved<.035)ai.stuckTime+=dt;else ai.stuckTime=0;
 if(ai.stuckTime>1.15){ai.stuckTime=0;ai.nextThink=0;ai.lastSeen=null;ai.patrol++;}
 if(ai.nextThink<=0){
  ai.nextThink=.25+(1-s.skill)*.55;
  const loot=[...s.pickups.filter(v=>v.active),...s.crates.filter(v=>!v.open)].filter(v=>Math.hypot(v.x,v.z)<s.zone-1).sort((x,y)=>dist(a,x)-dist(a,y));
  const patrol=[{x:-20,z:-18},{x:20,z:-18},{x:-22,z:3},{x:23,z:3},{x:-2,z:23},{x:0,z:-2}].filter(v=>Math.hypot(v.x,v.z)<s.zone-3);
  if(!patrol.length)patrol.push({x:0,z:0});ai.patrol%=patrol.length;
  if(dist(a,patrol[ai.patrol])<2)ai.patrol=(ai.patrol+1)%patrol.length;
  ai.goal=Math.hypot(a.x,a.z)>s.zone-2?{x:0,z:0}:see?{x:p.x,z:p.z}:ai.lastSeen?.until>s.elapsed?ai.lastSeen:loot.length&&dist(a,loot[0])<13?loot[0]:patrol[ai.patrol];
  ai.path=route(s,a,ai.goal);
 }
 if(ai.path.length&&dist(a,ai.path[0])<.8)ai.path.shift();
 const goal=ai.path[0]||ai.goal||p,dd=dist(a,goal),yaw=angle({x:p.x-a.x,z:p.z-a.z});
 const inRange=see&&d<19,point=inRange&&d<6?{x:0,z:0}:{x:(goal.x-a.x)/Math.max(dd,1),z:(goal.z-a.z)/Math.max(dd,1)};
 if(ai.action<=0){
  ai.action=.45+(1-s.skill)*.8;
  if(a.hp<70)useItem(s,a,'heal');if(a.shield<25)useItem(s,a,'shield');
  if(a.charge===0)recharge(s,a);interact(s,a);
 }
 const goalDistance=dist(a,ai.goal||p);
 return {...point,yaw:inRange?yaw+(1-s.skill)*.22*Math.sin(s.elapsed*2.6):angle(point),sprint:goalDistance>7&&!inRange,pulse:inRange&&s.random()<dt*(1.5+3*s.skill),pitch:0,aim:inRange,jump:false};
}
function tickActor(s,a,input,dt){
 a.cool=Math.max(0,a.cool-dt);a.flash=Math.max(0,a.flash-dt);a.lastPulse=Math.max(0,a.lastPulse-dt);a.boost=Math.max(0,a.boost-dt);a.aiming=!!input.aim;
 if(a.charging>0){a.charging-=dt;if(a.charging<=0){a.charging=0;a.charge=6;emit(s,'ready',a);}}
 move(s,a,input,dt);
 if(input.interact)interact(s,a);if(input.use)useItem(s,a,input.use);if(input.recharge)recharge(s,a);
 if(input.pulse)pulse(s,a,input.firePitch??input.pitch,input.fireYaw??a.yaw);
 for(const p of s.pickups)if(p.active&&dist(a,p)<.85){p.active=false;applyPickup(s,a,p.kind);}
 if(Math.hypot(a.x,a.z)>s.zone){a.hp=Math.max(0,a.hp-dt*6);if(a.hp===0)a.defeated=true;}
}
export function step(s,input={},dt=1/60){
 if(s.finished)return s;dt=clamp(Number(dt)||0,0,.05);const before=s.elapsed;s.elapsed+=dt;s.zone=zoneRadius(s.elapsed);for(const phase of [35,65,95,130,165])if(before<phase&&s.elapsed>=phase)emit(s,'zone',s.player,{phase});
 tickActor(s,s.player,input,dt);tickActor(s,s.cpu,aiInput(s,dt),dt);stepPulses(s,dt);
 if(s.player.hp<=0||s.cpu.hp<=0||s.elapsed>=ROUND_TIME){
  s.finished=true;const playerScore=s.player.hp+s.player.shield,cpuScore=s.cpu.hp+s.cpu.shield;
  const won=s.player.hp>0&&(s.cpu.hp<=0||playerScore>cpuScore),draw=s.player.hp===s.cpu.hp&&playerScore===cpuScore;
  s.result={won,draw,elapsed:s.elapsed,tags:s.player.tags,pulses:s.player.pulses,collected:s.player.collected,itemsUsed:s.player.itemsUsed,hp:Math.ceil(s.player.hp),coins:won?35:draw?18:12,skill:s.skill};
  emit(s,'finish',s.player,{won,draw});
 }
 return s;
}
// Idempotent local reward; never overwrites unrelated account fields.
export function saveResult(storage,s){
 if(!s.finished||!s.result)return false;
 try{const p=readProfile(storage),claimed=Array.isArray(p.pulseArenaClaims)?p.pulseArenaClaims:[];
  if(claimed.includes(s.id))return false;
  const coins=Math.max(0,Math.floor(Number(p.coins)||0));storage.setItem('legendsArenaProfileV1',JSON.stringify({...p,coins:coins+s.result.coins,pulseArenaClaims:[...claimed,s.id].slice(-50)}));
  try{storage.setItem('legendsPulseHistoryV1',JSON.stringify([...readHistory(storage),{...s.result,id:s.id}].slice(-10)));}catch{}
  return true;
 }catch{return false;}
}
