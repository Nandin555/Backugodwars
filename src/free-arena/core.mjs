// Independent, non-realistic pulse-tag arena rules. No changes to career/online core.
export const HEROES=['backu','goldenBacku','basile','goonmil','mischa','lorenzo','wojciech','hussein','timo'];
export const LIMIT=30, ROUND_TIME=180;
export const DIFFICULTIES={beginner:.22,normal:.43,hard:.68,expert:.88};
export const BUILD_TYPES=['wall','floor','ramp','roof'];
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TAU=2*Math.PI,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),angle=a=>Math.atan2(a.x,a.z);
export const rectangle=(x,z,w,d,h=3,base=0)=>({x,z,w,d,h,base});
export const HOUSES=[{x:-17,z:-14,w:9,d:8,color:0xf5c58d},{x:17,z:-15,w:9,d:8,color:0x9ed2df},{x:-17,z:3,w:8,d:7,color:0xdeb7a1}];
export const TREES=[[-23,13],[-18,16],[-12,19],[-23,22],[-8,24],[-25,-24],[-9,-24],[23,20],[26,8],[22,-24],[-24,-3],[8,25]];
export const STATIC_COLLIDERS=[
 ...HOUSES.flatMap(h=>{const {x,z,w,d}=h;return[
  rectangle(x-w/2,z,.35,d),rectangle(x+w/2,z,.35,d),rectangle(x,z-d/2,w,.35),
  rectangle(x-(w+2.6)/4,z+d/2,(w-2.6)/2,.35),rectangle(x+(w+2.6)/4,z+d/2,(w-2.6)/2,.35)
 ];}),
 ...TREES.map(([x,z])=>rectangle(x,z,.85,.85,4)),
 rectangle(7,-3,1.4,1.4,3),rectangle(7,3,1.4,1.4,3),
 rectangle(-3,-8,3,1,1),rectangle(11,13,3,1,1),rectangle(-11,24,3,1,1)
];
// Elevated recreational walkway, with open passage beneath it.
export const HILL={x:1,z:-23,r:5.6,h:1.6};
export const WALKWAY=[{type:'floor',x:7,z:0,w:4,d:7,h:3,rotation:0,permanent:true},{type:'ramp',x:7,z:-6,w:4,d:5,h:3,rotation:0,permanent:true},{type:'ramp',x:7,z:6,w:4,d:5,h:3,rotation:2,permanent:true}];
export const PICKUP_PLAN=[
 [-23,4,'material'],[-17,-13,'shield'],[-16,-10,'heal'],[17,-14,'charge'],[17,-11,'material'],
 [-17,5,'boost'],[-9,14,'heal'],[-24,18,'charge'],[12,20,'shield'],[21,15,'material'],
 [23,-4,'boost'],[0,-23,'material'],[1,10,'charge'],[12,-9,'shield'],[-5,-6,'heal']
];
export const CRATE_PLAN=[[-20,-19],[21,-20],[-20,9],[18,9],[0,24],[2,-18]];
export function adaptSkill(history=[]){
 const recent=history.slice(-6);if(!recent.length)return .43;
 const result=recent.reduce((sum,m)=>sum+(m.won?.18:-.13)+clamp((Number(m.tags)||0)/12,0,1)*.13+((Number(m.collected)||0)>=4?.03:0),0)/recent.length;
 return clamp(.43+result*1.8,.20,.86);
}
export function unlocked(profile){return [...new Set(['backu',...(Array.isArray(profile?.charOwned)?profile.charOwned:[])])].filter(k=>HEROES.includes(k));}
export function readProfile(storage){try{const p=JSON.parse(storage.getItem('legendsArenaProfileV1')||'{}');return p&&typeof p==='object'&&!Array.isArray(p)?p:{};}catch{return {};}}
export function readHistory(storage){try{const a=JSON.parse(storage.getItem('legendsPulseHistoryV1')||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x==='object').slice(-10):[];}catch{return [];}}
function rng(seed){let n=seed>>>0;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
const randKind=(r)=>['heal','shield','material','charge','boost'][Math.floor(r()*5)];
export function makeMatch({hero='backu',opponent,difficulty='adaptive',history=[],seed=Date.now(),id=String(seed)}={}){
 const random=rng(seed),player=HEROES.includes(hero)?hero:'backu',choices=HEROES.filter(x=>x!==player);
 const other=choices.includes(opponent)?opponent:choices[Math.floor(random()*choices.length)];
 const make=(kind,x,z,yaw)=>({kind,x,z,y:0,vy:0,yaw,vx:0,vz:0,hp:100,shield:0,charge:6,charging:0,materials:8,inventory:{heal:0,shield:0,boost:0},boost:0,cool:0,flash:0,tags:0,pulses:0,collected:0,materialCollected:0,itemsUsed:0,built:0,grounded:true,walk:0,stepDistance:0,lastPulse:0,defeated:false});
 return {id,random,elapsed:0,finished:false,result:null,skill:difficulty==='adaptive'?adaptSkill(history):(DIFFICULTIES[difficulty]??.43),difficulty,
  player:make(player,-21,10,Math.PI/2),cpu:make(other,23,-10,-Math.PI/2),pickups:PICKUP_PLAN.map(([x,z,kind],i)=>({id:'p'+i,x,z,kind,active:true})),
  crates:CRATE_PLAN.map(([x,z],i)=>({id:'c'+i,x,z,kind:randKind(random),open:false})),builds:[],pulses:[],events:[],zone:28,
  ai:{goal:null,path:[],nextThink:0,action:0,lastSeen:null,patrol:0},serial:0};
}
export function zoneRadius(time){
 const phases=[[0,29],[35,29],[65,22],[95,16],[130,11],[165,5],[180,5]];
 for(let i=1;i<phases.length;i++){const [b,r]=phases[i];if(time<=b){const [a,p]=phases[i-1];return p+(r-p)*clamp((time-a)/(b-a),0,1);}}return 5;
}
function emit(s,type,actor,data={}){s.events.push({id:++s.serial,type,actor,...data});if(s.events.length>80)s.events.shift();}
export const drainEvents=s=>s.events.splice(0);
export function contains(o,x,z,r=0){return Math.abs(x-o.x)<o.w/2+r&&Math.abs(z-o.z)<o.d/2+r;}
function axes(b){return b.rotation%2?[b.d,b.w]:[b.w,b.d];}
export function buildBounds(b){const [w,d]=axes(b);return {...b,w,d,base:b.base||0};}
export function physicalWalls(s){return [...STATIC_COLLIDERS,...s.builds.filter(b=>b.type==='wall').map(buildBounds)];}
export function surfaceHeight(s,x,z,y){
 const hillDistance=Math.hypot(x-HILL.x,z-HILL.z);let h=hillDistance<HILL.r?HILL.h*(.5+.5*Math.cos(Math.PI*hillDistance/HILL.r)):0;
 for(const b of [...WALKWAY,...s.builds]){
  if(b.type==='wall')continue;
  const bb=buildBounds(b);if(!contains(bb,x,z))continue;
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
export function blocked(s,x,z,y=0,r=.36){
 if(Math.abs(x)>LIMIT-r||Math.abs(z)>LIMIT-r)return true;
 return physicalWalls(s).some(o=>contains(o,x,z,r)&&y<o.base+o.h-.06&&y+1.4>o.base);
}
function move(s,a,input,dt){
 const speed=(input.sprint?7.0:4.6)*(a.boost>0?1.22:1),size=Math.hypot(input.x||0,input.z||0),scale=size>1?1/size:1;
 const dx=(input.x||0)*scale*speed,dz=(input.z||0)*scale*speed,t=1-Math.exp(-dt*17);
 a.vx+=(dx-a.vx)*t;a.vz+=(dz-a.vz)*t;
 if(Number.isFinite(input.yaw))a.yaw=input.yaw;else if(size>.05)a.yaw=angle({x:dx,z:dz});
 let x=clamp(a.x+a.vx*dt,-LIMIT+.36,LIMIT-.36),z=clamp(a.z+a.vz*dt,-LIMIT+.36,LIMIT-.36);
 if(!blocked(s,x,a.z,a.y))a.x=x;else a.vx=0;
 if(!blocked(s,a.x,z,a.y))a.z=z;else a.vz=0;
 const floor=surfaceHeight(s,a.x,a.z,a.y);
 if(a.grounded&&input.jump){a.vy=7;a.grounded=false;emit(s,'jump',a);}
 a.vy-=18*dt;a.y+=a.vy*dt;
 if(a.y<=floor){if(!a.grounded)emit(s,'land',a);a.y=floor;a.vy=0;a.grounded=true;}else a.grounded=false;
 const walked=Math.hypot(a.vx,a.vz)*dt;a.walk+=walked;
 if(a.grounded&&walked>.008){a.stepDistance+=walked;if(a.stepDistance>=.88){a.stepDistance%=.88;const surface=HOUSES.some(h=>contains(h,a.x,a.z))?'gym':Math.abs(a.x+5)<2.4||Math.abs(a.z+7)<2.5?'school':a.x>8.5&&a.z>7.5&&a.z<24.5?'stadium':'forest';emit(s,'step',a,{surface});}}else if(!a.grounded)a.stepDistance=0;
}
function applyPickup(s,a,kind){
 if(kind==='material'){const before=a.materials;a.materials=Math.min(40,a.materials+5);a.materialCollected+=a.materials-before;}
 else if(kind==='charge')a.charge=6;
 else a.inventory[kind]=Math.min(3,(a.inventory[kind]||0)+1);
 a.collected++;emit(s,'pickup',a,{kind});
}
export function interact(s,a){
 const c=s.crates.find(c=>!c.open&&dist(a,c)<2.4);
 if(c){c.open=true;applyPickup(s,a,c.kind);applyPickup(s,a,'material');emit(s,'crate',a,{crateId:c.id});return true;}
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
export function buildPreview(s,a,type='wall',rotation=0){
 if(!BUILD_TYPES.includes(type))type='wall';rotation=((Math.round(rotation)%4)+4)%4;
 const x=Math.round((a.x+Math.sin(a.yaw)*3)/2)*2,z=Math.round((a.z+Math.cos(a.yaw)*3)/2)*2;
 const specs={wall:[3.8,.35,2.7],floor:[3.8,3.8,.22],ramp:[3.8,3.8,2.7],roof:[3.8,3.8,2.7]};
 const [w,d,h]=specs[type],cost=type==='floor'?1:2;
 const b={type,x,z,w,d,h,rotation,base:Math.max(0,Math.round(a.y*4)/4),cost};const bb=buildBounds(b);
 const overlap=physicalWalls(s).some(o=>contains(o,x,z,Math.min(bb.w,bb.d)*.35)&&Math.abs(o.base-b.base)<2);
 const duplicate=s.builds.some(o=>o.type===type&&o.x===x&&o.z===z&&o.rotation===rotation&&Math.abs(o.base-b.base)<.3);
 const occupied=type==='wall'&&[s.player,s.cpu].some(p=>contains(bb,p.x,p.z,.45)&&Math.abs(p.y-b.base)<1.5);
 return {...b,valid:a.materials>=cost&&s.builds.length<80&&Math.abs(x)+bb.w/2<LIMIT&&Math.abs(z)+bb.d/2<LIMIT&&!overlap&&!duplicate&&!occupied};
}
export function placeBuild(s,a,type,rotation){
 const b=buildPreview(s,a,type,rotation);if(!b.valid)return false;
 a.materials-=b.cost;a.built++;s.builds.push({...b,id:'b'+(++s.serial),hp:40,owner:a.kind});emit(s,'build',a,{buildId:s.builds.at(-1).id});return true;
}
function pulse(s,a,pitch=0){
 if(a.cool>0||a.charge<=0||a.charging>0)return false;
 a.cool=.38;a.charge--;a.pulses++;a.lastPulse=.18;
 const p=clamp(pitch,-.32,.30),v=24;
 s.pulses.push({id:'e'+(++s.serial),x:a.x+Math.sin(a.yaw)*.65,z:a.z+Math.cos(a.yaw)*.65,y:a.y+1.30,vx:Math.sin(a.yaw)*v*Math.cos(p),vz:Math.cos(a.yaw)*v*Math.cos(p),vy:Math.sin(p)*v,owner:a,ttl:1.1});emit(s,'pulse',a);return true;
}
function tag(s,source,target,value){
 const absorbed=Math.min(target.shield,value);target.shield-=absorbed;target.hp=Math.max(0,target.hp-(value-absorbed));target.flash=.26;source.tags++;
 emit(s,'tag',target,{source:source.kind,value});if(!target.hp)target.defeated=true;
}
function stepPulses(s,dt){
 for(const p of s.pulses){
  p.ttl-=dt;if(p.ttl<=0)continue;
  p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;
  const b=s.builds.find(o=>o.type==='wall'&&contains(buildBounds(o),p.x,p.z,.12)&&p.y>=o.base&&p.y<=o.base+o.h);
  if(b){p.ttl=0;b.hp-=16;emit(s,'spark',p.owner,{x:p.x,z:p.z,y:p.y});continue;}
  if(STATIC_COLLIDERS.some(o=>contains(o,p.x,p.z,.10)&&p.y>=o.base&&p.y<=o.base+o.h)||p.y<0||Math.abs(p.x)>LIMIT||Math.abs(p.z)>LIMIT){p.ttl=0;continue;}
  const a=p.owner===s.player?s.cpu:s.player;
  if(!a.defeated&&Math.hypot(a.x-p.x,a.z-p.z)<.60&&Math.abs(a.y+1.1-p.y)<1.05){p.ttl=0;tag(s,p.owner,a,16);}
 }
 s.pulses=s.pulses.filter(p=>p.ttl>0);s.builds=s.builds.filter(b=>b.hp>0);
}
// Grid routing for a fictional game character. No real-world tactics or simulation.
export function route(s,start,goal){
 const size=2,grid=29,idx=(v)=>clamp(Math.round((v+28)/size),0,grid-1),point=(i)=>({x:(i%grid)*size-28,z:Math.floor(i/grid)*size-28});
 const first=idx(start.z)*grid+idx(start.x),last=idx(goal.z)*grid+idx(goal.x),queue=[first],parent=new Int16Array(grid*grid).fill(-1);parent[first]=first;
 let end=first,best=dist(point(first),goal);
 for(let i=0;i<queue.length;i++){const u=queue[i],p=point(u),dd=dist(p,goal);if(dd<best){best=dd;end=u;}if(u===last){end=u;break;}
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=u%grid+dx,z=Math.floor(u/grid)+dz;if(x<0||z<0||x>=grid||z>=grid)continue;const j=z*grid+x,n=point(j);if(parent[j]>=0||blocked(s,n.x,n.z,0,.44))continue;parent[j]=u;queue.push(j);}
 }
 const path=[];for(let i=end;i!==first;i=parent[i])path.unshift(point(i));return path;
}
function clearLine(s,a,b){const n=Math.ceil(dist(a,b)/.6);for(let i=1;i<n;i++){const t=i/n;if(blocked(s,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,1.1,.02))return false;}return true;}
function aiInput(s,dt){
 const a=s.cpu,p=s.player,ai=s.ai,d=dist(a,p),see=d<20&&clearLine(s,a,p);ai.nextThink-=dt;ai.action-=dt;
 if(see)ai.lastSeen={x:p.x,z:p.z,until:s.elapsed+4};
 if(ai.nextThink<=0){
  ai.nextThink=.25+(1-s.skill)*.55;
  const loot=[...s.pickups.filter(v=>v.active),...s.crates.filter(v=>!v.open)].filter(v=>Math.hypot(v.x,v.z)<s.zone-1).sort((x,y)=>dist(a,x)-dist(a,y));
  const patrol=[{x:0,z:8},{x:12,z:-6},{x:-8,z:-7},{x:-10,z:12}];if(dist(a,patrol[ai.patrol])<2)ai.patrol=(ai.patrol+1)%patrol.length;
  ai.goal=Math.hypot(a.x,a.z)>s.zone-2?{x:0,z:0}:see?{x:p.x,z:p.z}:ai.lastSeen?.until>s.elapsed?ai.lastSeen:loot.length&&dist(a,loot[0])<13?loot[0]:patrol[ai.patrol];
  ai.path=route(s,a,ai.goal);
 }
 if(ai.path.length&&dist(a,ai.path[0])<.8)ai.path.shift();
 const goal=ai.path[0]||ai.goal||p,dd=dist(a,goal),yaw=angle({x:p.x-a.x,z:p.z-a.z});
 const inRange=see&&d<14,point=inRange&&d<5?{x:0,z:0}:{x:(goal.x-a.x)/Math.max(dd,1),z:(goal.z-a.z)/Math.max(dd,1)};
 if(ai.action<=0){
  ai.action=.45+(1-s.skill)*.8;
  if(a.hp<70)useItem(s,a,'heal');if(a.shield<25)useItem(s,a,'shield');
  if(a.charge===0)recharge(s,a);interact(s,a);
  // The rival may place a playful platform when collecting resources.
  if(!inRange&&a.materials>5&&s.random()<s.skill*.25)placeBuild(s,a,['floor','ramp'][s.random()<.5?0:1],Math.round(a.yaw/(Math.PI/2)));
 }
 return {...point,yaw:inRange?yaw+(1-s.skill)*.30*Math.sin(s.elapsed*2.6):angle(point),sprint:dd>6,pulse:inRange&&s.random()<dt*(1.5+3*s.skill),pitch:0,jump:false};
}
function tickActor(s,a,input,dt){
 a.cool=Math.max(0,a.cool-dt);a.flash=Math.max(0,a.flash-dt);a.lastPulse=Math.max(0,a.lastPulse-dt);a.boost=Math.max(0,a.boost-dt);
 if(a.charging>0){a.charging-=dt;if(a.charging<=0){a.charging=0;a.charge=6;emit(s,'ready',a);}}
 move(s,a,input,dt);
 if(input.interact)interact(s,a);if(input.use)useItem(s,a,input.use);if(input.recharge)recharge(s,a);
 if(input.build)placeBuild(s,a,input.build,input.rotation||0);if(input.pulse)pulse(s,a,input.pitch);
 for(const p of s.pickups)if(p.active&&dist(a,p)<.85){p.active=false;applyPickup(s,a,p.kind);}
 if(Math.hypot(a.x,a.z)>s.zone){a.hp=Math.max(0,a.hp-dt*6);if(a.hp===0)a.defeated=true;}
}
export function step(s,input={},dt=1/60){
 if(s.finished)return s;dt=clamp(Number(dt)||0,0,.05);const before=s.elapsed;s.elapsed+=dt;s.zone=zoneRadius(s.elapsed);for(const phase of [35,65,95,130,165])if(before<phase&&s.elapsed>=phase)emit(s,'zone',s.player,{phase});
 tickActor(s,s.player,input,dt);tickActor(s,s.cpu,aiInput(s,dt),dt);stepPulses(s,dt);
 if(s.player.hp<=0||s.cpu.hp<=0||s.elapsed>=ROUND_TIME){
  s.finished=true;const playerScore=s.player.hp+s.player.shield,cpuScore=s.cpu.hp+s.cpu.shield;
  const won=s.player.hp>0&&(s.cpu.hp<=0||playerScore>cpuScore),draw=s.player.hp===s.cpu.hp&&playerScore===cpuScore;
  s.result={won,draw,elapsed:s.elapsed,tags:s.player.tags,pulses:s.player.pulses,collected:s.player.collected,materialCollected:s.player.materialCollected,itemsUsed:s.player.itemsUsed,built:s.player.built,hp:Math.ceil(s.player.hp),coins:won?35:draw?18:12,skill:s.skill};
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
