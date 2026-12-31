import test from 'node:test';
import assert from 'node:assert/strict';
import {HEROES,LIMIT,HOUSES,HILL,makeMatch,step,blocked,surfaceHeight,buildPreview,placeBuild,route,interact,useItem,recharge,adaptSkill,unlocked,zoneRadius,saveResult,readHistory,drainEvents} from '../src/free-arena/core.mjs';
const make=(o={})=>makeMatch({seed:17,id:'unit-test',...o});
function run(s,n,input={}){for(let i=0;i<n;i++)step(s,input,1/60);return s;}
function storage(data={}){const m=new Map(Object.entries(data));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}
test('selects existing playable characters without changing original profile',()=>{
 const p={charOwned:['lorenzo','goldenBacku','invalid'],coins:50};assert.deepEqual(unlocked(p),['backu','lorenzo','goldenBacku']);
 for(const kind of HEROES){const s=make({hero:kind,opponent:kind});assert.equal(s.player.kind,kind);assert.notEqual(s.cpu.kind,kind);assert.ok(HEROES.includes(s.cpu.kind));}
 assert.equal(p.coins,50);
});
test('adaptive difficulty responds gradually to completed matches and remains bounded',()=>{
 const average=adaptSkill([]),high=adaptSkill(Array(6).fill({won:true,tags:12,collected:5})),low=adaptSkill(Array(6).fill({won:false,tags:0,collected:0}));
 assert.ok(high>average&&low<average);assert.ok(high<=.86&&low>=.20);assert.equal(make({difficulty:'expert'}).skill,.88);
});
test('keyboard movement, jump, release and time advance use independent state',()=>{
 const s=make();const z=s.player.z;run(s,60,{x:0,z:1});assert.ok(s.player.z>z+3);assert.ok(Math.abs(s.player.x+21)<.01);
 const a=s.player;step(s,{jump:true});assert.ok(a.y>0);run(s,90);assert.equal(a.grounded,true);assert.equal(a.y,0);assert.ok(Math.abs(a.vz)<.05);
 assert.ok(s.elapsed>2.4);
});
test('buildings have solid walls and reachable open interiors',()=>{
 const s=make(),h=HOUSES[0];assert.ok(blocked(s,h.x-h.w/2,h.z));assert.equal(blocked(s,h.x,h.z+h.d/2),false);
 assert.ok(!blocked(s,h.x,h.z));const path=route(s,{x:h.x,z:h.z+7},{x:h.x,z:h.z});assert.ok(path.length&&path.every(p=>!blocked(s,p.x,p.z,0,.44)));
});
test('arena boundaries and continuous hill/walkway elevations',()=>{
 const s=make();assert.ok(blocked(s,LIMIT,0));assert.ok(surfaceHeight(s,HILL.x,HILL.z,2)>1.4);assert.equal(surfaceHeight(s,7,0,3),3);assert.equal(surfaceHeight(s,7,0,0),0);
});
test('all four structures validate resource spending and block invalid duplicates',()=>{
 for(const type of ['wall','floor','ramp','roof']){
  const s=make(),a=s.player;a.x=0;a.z=0;a.yaw=0;const b=buildPreview(s,a,type,0);assert.ok(b.valid,type);assert.equal(placeBuild(s,a,type,0),true);assert.equal(a.materials,8-b.cost);assert.equal(s.builds.length,1);assert.equal(placeBuild(s,a,type,0),false);
 }
 const s=make(),a=s.player;a.materials=0;assert.equal(placeBuild(s,a,'wall',0),false);
});
test('loot, crates and inventory are consumed once; healing, shielding and boost work',()=>{
 const s=make(),a=s.player,p=s.pickups.find(p=>p.kind==='heal');a.x=p.x;a.z=p.z;assert.equal(interact(s,a),true);assert.equal(p.active,false);assert.equal(a.inventory.heal,1);
 a.hp=50;assert.ok(useItem(s,a,'heal'));assert.equal(a.hp,78);assert.equal(a.inventory.heal,0);assert.equal(useItem(s,a,'heal'),false);
 a.inventory.shield=1;assert.ok(useItem(s,a,'shield'));assert.equal(a.shield,25);a.inventory.boost=1;assert.ok(useItem(s,a,'boost'));assert.ok(a.boost>0);
 const c=s.crates[0];a.x=c.x;a.z=c.z;assert.ok(interact(s,a));assert.ok(c.open);assert.equal(interact(s,a),false);
});
test('an energy impulse requires player input and consumes one charge',()=>{
 const s=make(),a=s.player;run(s,60,{});assert.equal(a.pulses,0);assert.equal(a.charge,6);step(s,{pulse:true});assert.equal(a.pulses,1);assert.equal(a.charge,5);run(s,10,{pulse:true});assert.equal(a.pulses,1);
 assert.ok(recharge(s,a));run(s,80);assert.equal(a.charge,6);
});
test('energy tags and destructible walls are deterministic arcade effects',()=>{
 const s=make(),a=s.player,b=s.cpu;a.x=0;a.z=0;a.yaw=0;b.x=0;b.z=5;b.hp=100;s.ai.nextThink=999;s.ai.goal={x:0,z:5};s.ai.action=999;s.skill=0;
 step(s,{pulse:true,yaw:0});run(s,16);assert.equal(a.tags,1);assert.ok(b.hp<100);assert.ok(drainEvents(s).some(e=>e.type==='tag'));
 const v=make(),p=v.player;p.x=0;p.z=0;p.yaw=0;assert.ok(placeBuild(v,p,'wall',0));const first=v.builds[0];step(v,{pulse:true,yaw:0});run(v,15);assert.ok(first.hp<40);
});
test('zone shrinks monotonically, rounds end and rewards never duplicate or reset coins',()=>{
 const s=make();assert.ok(zoneRadius(0)>zoneRadius(180));s.player.hp=.01;s.player.x=29;s.player.z=29;step(s,{},.05);assert.ok(s.finished);assert.ok(s.result);
 const st=storage({'legendsArenaProfileV1':JSON.stringify({coins:81,xp:42,charOwned:['backu','lorenzo']})});assert.ok(saveResult(st,s));assert.equal(saveResult(st,s),false);const saved=JSON.parse(st.getItem('legendsArenaProfileV1'));assert.equal(saved.coins,81+s.result.coins);assert.equal(saved.xp,42);assert.deepEqual(saved.charOwned,['backu','lorenzo']);assert.equal(readHistory(st).length,1);
});
test('AI remains inside playable bounds, uses independent inputs and finishes matches',()=>{
 for(const difficulty of ['beginner','adaptive','expert']){
  const s=make({difficulty});for(let i=0;i<12000&&!s.finished;i++)step(s,{x:0,z:0});assert.ok(s.finished);assert.ok(Number.isFinite(s.cpu.x)&&Math.abs(s.cpu.x)<LIMIT);assert.equal(s.player.pulses,0);assert.ok(s.cpu.walk>1);assert.ok(s.builds.length<=80);
 }
});

test('foley steps follow movement and phase announcements are emitted once',()=>{
 const s=make();run(s,60,{z:1});const steps=drainEvents(s).filter(e=>e.type==='step'&&e.actor===s.player);assert.ok(steps.length>=2);assert.ok(steps.every(e=>['gym','school','stadium','forest'].includes(e.surface)));
 s.elapsed=34.99;step(s);step(s);assert.equal(drainEvents(s).filter(e=>e.type==='zone').length,1);
});
