import {T} from '../src/three-d/geometry.mjs';
import {createIslandFoliage,updateIslandFoliage} from '../src/free-arena/island-foliage.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {HEROES,LIMIT,HOUSES,HILL,makeMatch,step,blocked,surfaceHeight,route,interact,useItem,recharge,adaptSkill,unlocked,zoneRadius,saveResult,readHistory,drainEvents,lineOfSight} from '../src/free-arena/core.mjs';
const make=(o={})=>makeMatch({seed:17,id:'unit-test',...o});
function run(s,n,input={}){for(let i=0;i<n;i++)step(s,input,1/60);return s;}
function storage(data={}){const m=new Map(Object.entries(data));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
test('all fourteen existing character models can be selected as player or CPU',()=>{
 const p={charOwned:HEROES,coins:50};assert.deepEqual(unlocked(p),HEROES);assert.equal(HEROES.length,14);
 for(const kind of HEROES){const s=make({hero:kind,opponent:kind});assert.equal(s.player.kind,kind);assert.notEqual(s.cpu.kind,kind);assert.ok(HEROES.includes(s.cpu.kind));}
 assert.equal(p.coins,50);
});
test('player and CPU spawn on open ground facing one another and are visible',()=>{
 const s=make();assert.ok(Math.hypot(s.player.x-s.cpu.x,s.player.z-s.cpu.z)<22);
 assert.ok(!blocked(s,s.player.x,s.player.z,s.player.y));assert.ok(!blocked(s,s.cpu.x,s.cpu.z,s.cpu.y));
 assert.ok(lineOfSight(s,s.player,s.cpu));assert.ok(Math.abs(s.player.yaw-Math.PI/2)<.001);assert.ok(Math.abs(s.cpu.yaw+Math.PI/2)<.001);
});
test('adaptive difficulty responds gradually to completed matches and remains bounded',()=>{
 const average=adaptSkill([]),high=adaptSkill(Array(6).fill({won:true,tags:12,collected:5})),low=adaptSkill(Array(6).fill({won:false,tags:0,collected:0}));
 assert.ok(high>average&&low<average);assert.ok(high<=.86&&low>=.20);assert.equal(make({difficulty:'expert'}).skill,.88);
});
test('camera-relative movement and sprint use independent movement state',()=>{
 const s=make(),z=s.player.z;run(s,60,{x:1,z:0,yaw:Math.PI/2,aim:false});assert.ok(s.player.x> -7);assert.ok(Math.abs(s.player.z-z)<.1);
 const before=s.player.x;run(s,30,{x:1,z:0,yaw:Math.PI/2,sprint:true});assert.ok(s.player.x>before+3);
});
test('sprinting has a real stamina cost and recovers after stopping',()=>{
 const s=make(),a=s.player;run(s,60,{x:1,z:0,sprint:true});assert.ok(a.stamina<100);assert.equal(a.sprinting,true);
 const tired=a.stamina;run(s,60,{x:0,z:0});assert.equal(a.sprinting,false);assert.ok(a.stamina>tired);
 a.stamina=0;run(s,30,{x:1,z:0,sprint:true});assert.equal(a.sprinting,false);assert.ok(a.stamina>=0);
});
test('jump, release, landing and time advance are stable',()=>{
 const s=make();step(s,{jump:true});assert.ok(s.player.y>0);run(s,90);assert.equal(s.player.grounded,true);assert.equal(s.player.y,0);assert.ok(Math.abs(s.player.vz)<.05);assert.ok(s.elapsed>1.4);
});
test('buildings have solid walls and reachable open interiors',()=>{
 const s=make(),h=HOUSES[0];assert.ok(blocked(s,h.x-h.w/2,h.z));assert.equal(blocked(s,h.x,h.z+h.d/2),false);
 assert.ok(!blocked(s,h.x,h.z));const path=route(s,{x:h.x,z:h.z+7},{x:h.x,z:h.z});assert.ok(path.length&&path.every(p=>!blocked(s,p.x,p.z,0,.44)));
});
test('arena boundaries, walkable ramps and solid sports-court fencing',()=>{
 const s=make();assert.ok(blocked(s,LIMIT,0));assert.ok(surfaceHeight(s,HILL.x,HILL.z,2)>1.4);assert.equal(surfaceHeight(s,7,0,3),3);assert.equal(surfaceHeight(s,7,0,0),0);
 const a=s.player;a.x=7;a.z=-8.4;a.y=0;run(s,60,{x:0,z:1});assert.ok(a.y>2.7);assert.ok(a.z<-2.5);
 assert.ok(blocked(s,8.7,10));assert.equal(blocked(s,8.7,16),false);assert.ok(blocked(s,25.3,16));assert.ok(blocked(s,25.3,16,1.4));
 const path=route(s,{x:0,z:16},{x:17,z:16});assert.ok(path.length);assert.ok(path.some(p=>Math.abs(p.x-8)<2&&Math.abs(p.z-16)<3));
 assert.ok(path.every(p=>!blocked(s,p.x,p.z,surfaceHeight(s,p.x,p.z,1e6),.44)));
});
test('loot, crates and inventory are consumed once; healing, shielding and boost work',()=>{
 const s=make(),a=s.player,p=s.pickups.find(p=>p.kind==='heal');a.x=p.x;a.z=p.z;assert.equal(interact(s,a),true);assert.equal(p.active,false);assert.equal(a.inventory.heal,1);
 a.hp=50;assert.ok(useItem(s,a,'heal'));assert.equal(a.hp,78);assert.equal(a.inventory.heal,0);assert.equal(useItem(s,a,'heal'),false);
 a.inventory.shield=1;assert.ok(useItem(s,a,'shield'));assert.equal(a.shield,25);a.inventory.boost=1;assert.ok(useItem(s,a,'boost'));assert.ok(a.boost>0);
 const c=s.crates[0];a.x=c.x;a.z=c.z;assert.ok(interact(s,a));assert.ok(c.open);assert.equal(a.inventory.material,undefined);assert.equal(interact(s,a),false);assert.ok(s.pickups.every(p=>p.kind!=='material'));
});
test('energy blaster requires player input and consumes one charge',()=>{
 const s=make(),a=s.player;run(s,60,{});assert.equal(a.pulses,0);assert.equal(a.charge,6);step(s,{pulse:true,fireYaw:Math.PI/2,firePitch:0});assert.equal(a.pulses,1);assert.equal(a.charge,5);
 assert.ok(recharge(s,a));run(s,80);assert.equal(a.charge,6);
});
test('camera-centred firing hits a visible rival and registers a hit event',()=>{
 const s=make(),a=s.player,b=s.cpu;a.x=-8;a.z=0;a.yaw=Math.PI/2;b.x=8;b.z=0;b.hp=100;s.ai.nextThink=999;s.ai.goal={x:8,z:0};s.ai.action=999;s.skill=0;
 step(s,{pulse:true,aim:true,yaw:Math.PI/2,fireYaw:Math.PI/2,firePitch:0});run(s,45);
 assert.equal(a.tags,1);assert.ok(b.hp<100);assert.ok(drainEvents(s).some(e=>e.type==='tag'));
});
test('AI stays in bounds, uses its own movement and has no construction state',()=>{
 for(const difficulty of ['beginner','adaptive','expert']){
  const s=make({difficulty});for(let i=0;i<12000&&!s.finished;i++)step(s,{x:0,z:0});assert.ok(s.finished);assert.ok(Number.isFinite(s.cpu.x)&&Math.abs(s.cpu.x)<LIMIT);assert.ok(s.cpu.walk>1);assert.equal('materials' in s.cpu,false);assert.equal('builds' in s,false);
 }
});
test('pickup and step events remain deterministic',()=>{
 const s=make();run(s,60,{x:0,z:1,yaw:Math.PI/2});const steps=drainEvents(s).filter(e=>e.type==='step'&&e.actor===s.player);assert.ok(steps.length>=2);assert.ok(steps.every(e=>['gym','school','stadium','forest'].includes(e.surface)));
 s.elapsed=34.99;step(s);assert.equal(drainEvents(s).filter(e=>e.type==='zone').length,1);
});
test('zone shrinks, rounds end and rewards preserve existing profile data',()=>{
 const s=make();assert.ok(zoneRadius(0)>zoneRadius(180));s.player.hp=.01;s.player.x=29;s.player.z=29;step(s,{},.05);assert.ok(s.finished);assert.ok(s.result);
 const st=storage({'legendsArenaProfileV1':JSON.stringify({coins:81,xp:42,charOwned:['backu','lorenzo']})});assert.ok(saveResult(st,s));assert.equal(saveResult(st,s),false);const saved=JSON.parse(st.getItem('legendsArenaProfileV1'));assert.equal(saved.coins,81+s.result.coins);assert.equal(saved.xp,42);assert.deepEqual(saved.charOwned,['backu','lorenzo']);assert.equal(readHistory(st).length,1);
});

test('slide starts with retained momentum, steers smoothly and ends without a speed snap',()=>{
 const s=make(),a=s.player;run(s,45,{x:0,z:1,sprint:true});const before=Math.hypot(a.vx,a.vz);assert.ok(before>6);
 step(s,{x:0,z:1,sprint:true,slide:true});assert.equal(a.sliding,true);assert.ok(Math.hypot(a.vx,a.vz)>before*.8);
 run(s,135,{x:0,z:0});assert.equal(a.sliding,false);assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.z));
});
test('holding slide while stationary enters crouch and releases cleanly',()=>{
 const s=make(),a=s.player;step(s,{slide:true});assert.equal(a.crouching,true);assert.equal(a.moveState,'crouch');
 step(s,{slide:false});assert.equal(a.crouching,false);
});
test('holding slide before movement starts triggers when sprint speed is reached',()=>{
 const s=make(),a=s.player;run(s,50,{x:0,z:1,sprint:true,slide:true});
 assert.equal(a.sliding,true);assert.ok(a.slideTime>.1);assert.equal(a.slideTriggered,true);
});
test('downhill sliding gains more momentum than uphill sliding on the same hill',()=>{
 const runSlope=direction=>{
  const s=make(),a=s.player;a.x=3;a.z=-23;a.y=surfaceHeight(s,a.x,a.z,4);a.grounded=true;a.vx=direction*5.5;a.vz=0;a.sliding=true;a.slideDirX=direction;a.slideDirZ=0;
  run(s,24,{x:direction,z:0});return Math.hypot(a.vx,a.vz);
 };
 assert.ok(runSlope(1)>runSlope(-1)+.35);
});
test('jump automatically hurdles low obstacles and mantles suitable higher edges',()=>{
 const hurdle=make(),h=hurdle.player;h.x=-3;h.z=-9.2;h.y=0;h.grounded=true;
 step(hurdle,{x:0,z:1,jump:true});assert.equal(h.hurdling,true);run(hurdle,60,{x:0,z:1});assert.ok(h.z>-7.5);assert.equal(h.grounded,true);
 const mantle=make(),m=mantle.player;m.x=17;m.z=6.4;m.y=0;m.grounded=true;
 step(mantle,{x:0,z:1,jump:true});assert.equal(m.mantling,true);run(mantle,45,{x:0,z:1});assert.equal(m.mantling,false);assert.ok(m.z>7.7);assert.equal(m.grounded,true);
});
test('movement state distinguishes idle, sprint and jump',()=>{
 const s=make(),a=s.player;assert.equal(a.moveState,'idle');run(s,24,{x:0,z:1,sprint:true});assert.equal(a.moveState,'sprint');
 step(s,{x:0,z:1,jump:true,sprint:true});assert.equal(a.moveState,'jump-up');
});

test('coastal water switches actors into swimming, diving and back onto land',()=>{
 const s=make(),a=s.player;
 a.x=26.2;a.z=3;a.y=0;a.grounded=true;
 for(let i=0;i<3;i++)step(s,{x:1,z:0},1/60);
 assert.equal(a.swimming,true);assert.equal(a.diving,false);assert.equal(a.moveState,'swimming');
 assert.ok(a.y>-.2&&a.y<.2);assert.ok(Math.hypot(a.vx,a.vz)<4);
 for(let i=0;i<18;i++)step(s,{x:0,z:1,slide:true},1/60);
 assert.equal(a.swimming,true);assert.equal(a.diving,true);assert.equal(a.moveState,'diving');
 assert.ok(a.y<-.2);
 a.x=23.8;a.z=3;a.vx=0;a.vz=0;
 step(s,{x:0,z:0},1/60);
 assert.equal(a.swimming,false);assert.equal(a.diving,false);assert.equal(a.moveState,'idle');
 assert.ok(Math.abs(a.y)<.8);
});

test('town storefronts have walkable interiors and solid exterior walls',()=>{
 const s=make();
 assert.equal(blocked(s,-10,-19),false);
 assert.ok(blocked(s,-10,-16.72));
 assert.equal(blocked(s,-10,-19),false);
 s.player.x=-10;s.player.z=-16.72;assert.equal(interact(s,s.player),true);
 assert.equal(s.doors.find(d=>d.id==='west-market-door').open,true);
 assert.equal(blocked(s,-10,-16.72),false);
 assert.ok(blocked(s,-12.48,-19));
 assert.equal(blocked(s,10,-19),false);
 s.player.x=10;s.player.z=-16.72;assert.equal(interact(s,s.player),true);
 assert.equal(blocked(s,10,-16.72),false);
 assert.ok(blocked(s,12.48,-19));
});

test('farm shed has a walkable interior and open front entrance',()=>{
 const s=make();
 assert.equal(blocked(s,-2,23),false);
 assert.ok(blocked(s,-2,25));
 s.player.x=-2;s.player.z=24.92;assert.equal(interact(s,s.player),true);
 assert.equal(blocked(s,-2,25),false);
 assert.ok(blocked(s,-4.42,23));
 assert.ok(blocked(s,-2,21.08));
});

test('shared island routing can reach all six district approaches',()=>{
 const s=make(),destinations=[[-20,-18],[15,-22],[-22,3],[24,3],[-2,23],[0,-2]];
 for(const [x,z] of destinations){
  const path=route(s,{x:0,z:0},{x,z});
  assert.ok(path.length>0,'expected a route to '+x+','+z);
  assert.ok(path.every(p=>!blocked(s,p.x,p.z,surfaceHeight(s,p.x,p.z,1e6),.44)));
 }
});

test('CPU can open a closed district door without toggling it shut again',()=>{
 const s=make(),a=s.cpu,door=s.doors.find(d=>d.id==='west-market-door');
 a.x=-10;a.z=-14.5;
 assert.ok(blocked(s,-10,-16.72));
 assert.equal(interact(s,a),true);assert.equal(door.open,true);
 assert.equal(blocked(s,-10,-16.72),false);
 assert.equal(interact(s,a),false);assert.equal(door.open,true);
});


test('island foliage uses a single deterministic instanced mesh and advances its wind shader',()=>{
 const root=new T.Group(),foliage=createIslandFoliage(root);
 assert.equal(foliage.mesh.name,'pulse-wind-grass');
 assert.ok(foliage.placed>=1000);
 assert.equal(root.children.includes(foliage.mesh),true);
 const shader={uniforms:{uPulseTime:{value:0}}};foliage.material.userData.shader=shader;
 updateIslandFoliage(foliage,12.5);
 assert.equal(shader.uniforms.uPulseTime.value,12.5);
});
