import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import AR from '../arena-runtime.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].find(m=>!m[1].includes('src='))[2];
function harness(saved){
 const listeners=new Map(),data=new Map(),elements=new Map(),drawErrors=[];
 let now=1000;
 if(saved)data.set('legendsArenaProfileV1',JSON.stringify(saved));
 const gradient={addColorStop(){}};
 const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:()=>({width:32}),getTransform:()=>({a:1,d:1})},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)});
 function element(id=''){
  const classes=new Set(),events=new Map();
  return {id,dataset:{},style:{setProperty(k,v){this[k]=v;}},children:[],width:150,height:130,textContent:'',hidden:false,
   classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle(x,b){const on=b===undefined?!classes.has(x):b;if(on)classes.add(x);else classes.delete(x);return on;}},
   setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},append(...v){this.children.push(...v);},replaceChildren(...v){this.children=v;},remove(){},querySelector(){return null;},
   addEventListener(n,fn){events.set(n,fn);},emit(n,props={}){events.get(n)?.({preventDefault(){},...props});},click(){this.onclick?.({target:this});},getContext(){return ctx;},getBoundingClientRect(){return{left:0,top:0,width:100,height:100};},setPointerCapture(){}};
 }
 for(const m of html.matchAll(/\bid=["']([^"']+)["']/g))elements.set(m[1],element(m[1]));
 const picks=[...html.matchAll(/data-pick="([^"]+)"[\s\S]*?<strong>([^<]+)<\/strong>/g)].map(m=>{
  const el=element();el.dataset.pick=m[1];el.querySelector=q=>q==='strong'?{textContent:m[2]}:q==='.stats'?{textContent:'Special'}:null;return el;
 });
 const keys=[...html.matchAll(/data-key="([^"]+)"/g)].map(m=>{const el=element();el.dataset.key=m[1];return el;});
 const bossLabel=element();
 const doc={hidden:false,getElementById:id=>elements.get(id)||null,
  querySelector:q=>q==='.boss .label'?bossLabel:picks.find(p=>q.includes('"'+p.dataset.pick+'"'))||null,
  querySelectorAll:q=>q.includes('data-pick')?picks:q==='[data-key]'?keys:[],
  createElement:()=>element(),addEventListener:(n,fn)=>listeners.set(n,fn)};
 const c={ArenaRuntime:AR,document:doc,console:{log(){},error:(...a)=>drawErrors.push(a),warn(){}},location:{hostname:'example.test',search:'',href:'https://example.test/'},URLSearchParams,innerWidth:1180,innerHeight:820,devicePixelRatio:2,
  matchMedia:()=>({matches:false}),performance:{now:()=>now},Audio:class{play(){return Promise.resolve();}pause(){}},
  localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)},
  setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},addEventListener:(n,fn)=>listeners.set(n,fn)};
 c.window=c;c.globalThis=c;
 // Expose internals to this test only, without shipping test hooks to the live game.
 const instrumented=source.replace(/\}\)\(\);\s*$/, `globalThis.testArena={start,menu,loop,press,clearInputs,togglePause,resize,renderCharacterSelection,onlineEnterFight,onlineReceiveSnapshot,
  select:k=>{chosen=k;renderCharacterSelection()},setSession:id=>{oss={user:{id}}},getState:()=>({state,hero,ally,boss,level,trainingMode,paused,time,profile,keys,justPressed,onlineMatch,basileClones})};})();`);
 vm.createContext(c);vm.runInContext(instrumented,c,{filename:'arena-inline.js'});
 return {api:c.testArena,el:id=>elements.get(id),data,drawErrors,context:c,advance(ms=1000/60){now+=ms;c.testArena.loop(now);},emit(n,props){listeners.get(n)?.({preventDefault(){},...props});}};
}

test('frontend boots with a saved profile, and draws menu without runtime errors',()=>{
 const h=harness({xp:50,coins:1234,charOwned:['backu','lorenzo']});
 assert.equal(h.api.getState().profile.coins,1234);
 h.api.select('lorenzo');assert.equal(h.el('featureName').textContent,'LORENZO');assert.equal(h.el('debugCoins').hidden,true);
 assert.equal(h.drawErrors.length,0);
});
test('campaign starts, moves via the arrow alias, and attacks only once per tap',()=>{
 const h=harness();h.api.start();h.advance();const x=h.api.getState().hero.x;
 h.emit('keydown',{key:'ArrowRight',code:'ArrowRight'});for(let i=0;i<10;i++)h.advance();
 h.emit('keyup',{key:'ArrowRight',code:'ArrowRight'});assert.ok(h.api.getState().hero.x>x);
 h.api.press('j',true,'test');h.api.press('j',false,'test');h.advance();
 assert.equal(h.api.getState().hero.attackType,'j');assert.ok(h.api.getState().hero.attack>0);
 for(let i=0;i<40;i++)h.advance();
 assert.equal(h.api.getState().hero.attack,0);assert.equal(h.drawErrors.length,0);
});
test('pause freezes simulation and focus loss clears held movement',()=>{
 const h=harness();h.api.start();h.api.press('d',true,'test');h.advance();h.api.togglePause(true);
 const {time,hero}=h.api.getState();const x=hero.x;
 for(let i=0;i<12;i++)h.advance();
 assert.equal(h.api.getState().time,time);assert.equal(h.api.getState().hero.x,x);
 h.api.togglePause(false);h.advance();assert.ok(h.api.getState().time<time);assert.equal(h.api.getState().hero.x,x);
});
test('training uses the non-attacking target and never changes coins or timer',()=>{
 const h=harness({coins:321,charOwned:['backu']});h.api.start({training:true});
 const initial=h.api.getState();initial.boss.hp=0;
 for(let i=0;i<20;i++)h.advance();
 const s=h.api.getState();assert.equal(s.boss.kind,'trainingDummy');assert.equal(s.boss.hp,300);assert.equal(s.time,initial.time);assert.equal(s.profile.coins,321);assert.equal(s.level,1);
 h.api.menu();assert.equal(h.api.getState().state,'menu');assert.equal(JSON.parse(h.data.get('legendsArenaProfileV1')).coins,321);
});
test('online snapshot does not run offline AI or apply duplicate damage',()=>{
 const h=harness();h.api.setSession('me');
 const snap={type:'game_snapshot',matchId:null,seq:1,status:'running',mode:'duel',level:1,players:[
 {playerId:'me',character:'backu',entityId:'a',x:100,y:0,vx:0,vy:0,hp:120,maxHp:150,facing:1,connected:true},
 {playerId:'opponent',character:'lorenzo',entityId:'b',x:800,y:0,vx:0,vy:0,hp:130,maxHp:150,facing:-1,connected:true}],enemies:[],events:[],clones:[],hearts:[]};
 h.api.onlineEnterFight(snap);for(let i=0;i<12;i++)h.advance();
 const s=h.api.getState();assert.equal(s.hero.hp,120);assert.equal(s.ally.hp,130);assert.equal(s.boss.hp,0);assert.equal(s.onlineMatch.active,true);assert.equal(h.drawErrors.length,0);
});

test('render bridge receives all four online players and never alters server-authoritative health',()=>{
 const h=harness();h.api.setSession('me');let received;
 h.context.Arena3D={battle(frame){received=frame;return {x:frame.width/2,y:frame.height/2,zoom:1};}};
 const snap={type:'game_snapshot',matchId:null,seq:1,status:'running',mode:'teams',level:1,players:[
 {playerId:'me',character:'backu',entityId:'a',x:100,y:0,vx:0,vy:0,hp:120,maxHp:150,facing:1,connected:true},
 {playerId:'p2',character:'lorenzo',entityId:'b',x:250,y:0,vx:0,vy:0,hp:110,maxHp:150,facing:1,connected:true},
 {playerId:'p3',character:'mischa',entityId:'c',x:400,y:0,vx:0,vy:0,hp:100,maxHp:150,facing:1,connected:true},
 {playerId:'p4',character:'timo',entityId:'d',x:600,y:0,vx:0,vy:0,hp:90,maxHp:150,facing:1,connected:true}],
 enemies:[{id:'enemy',kind:'sahur',x:900,y:0,hp:240,maxHp:260,facing:-1}],projectiles:[{id:'projectile',type:'football',x:800,y:100}],areaEffects:[],events:[],clones:[],hearts:[]};
 h.api.onlineEnterFight(snap);h.advance();assert.ok(received);assert.equal(received.fighters.length,5);
 assert.equal(received.projectiles[0].kind,'football');assert.equal(h.api.getState().hero.hp,120);assert.equal(h.api.getState().boss.hp,240);
});

test('offline accepted attack plays a swish, confirmed damage alone plays the separate impact',()=>{
 const h=harness(),sounds=[];
 h.context.ArenaAudio={setEnabled(){},unlock(){},reset(){},stop(){},play:(type)=>sounds.push(type),observe2D(){}};
 h.api.start({training:true});h.advance();
 h.api.press('j',true,'test');h.api.press('j',false,'test');
 for(let i=0;i<30;i++)h.advance();
 assert.equal(sounds.filter(s=>s==='box').length,1);assert.equal(sounds.filter(s=>s==='hit').length,0);
 const s=h.api.getState();s.hero.x=s.boss.x-25;
 h.api.press('j',true,'test');h.api.press('j',false,'test');
 for(let i=0;i<30;i++)h.advance();
 assert.equal(sounds.filter(s=>s==='box').length,2);
 assert.equal(sounds.filter(s=>s==='hit').length,1);
 assert.ok(s.boss.hp<300);
});
test('online sound events follow fresh server IDs, without double sounds from repeat snapshots',()=>{
 const h=harness(),sounds=[];h.api.setSession('me');
 h.context.ArenaAudio={setEnabled(){},unlock(){},reset(){},stop(){},play:(type)=>sounds.push(type),observe2D(){}};
 const snap={type:'game_snapshot',matchId:null,seq:1,tick:50,status:'running',mode:'duel',level:1,players:[
 {playerId:'me',character:'backu',entityId:'a',x:100,y:0,vx:0,vy:0,hp:120,maxHp:150,facing:1,connected:true},
 {playerId:'opponent',character:'lorenzo',entityId:'b',x:800,y:0,vx:0,vy:0,hp:130,maxHp:150,facing:-1,connected:true}],enemies:[],events:[],clones:[],hearts:[]};
 h.api.onlineEnterFight(snap);h.advance();
 const events=[{id:1,tick:51,type:'attack_started',ownerId:'me',character:'backu',attackType:'box'},
  {id:2,tick:51,type:'combat_event',event:'hit',attackerId:'me',targetId:'opponent',attackType:'box',damage:9,targetHp:121}];
 h.api.onlineReceiveSnapshot({...snap,seq:2,tick:51,events});for(let i=0;i<10;i++)h.advance();
 h.api.onlineReceiveSnapshot({...snap,seq:3,tick:52,events});for(let i=0;i<10;i++)h.advance();
 assert.equal(sounds.filter(s=>s==='box').length,1);
 assert.equal(sounds.filter(s=>s==='hit').length,1);
 // Replayed old events after reconnect are not fresh audio.
 h.api.onlineReceiveSnapshot({...snap,seq:4,tick:80,events:[...events,{id:3,tick:60,type:'attack_started',ownerId:'me',character:'backu',attackType:'box'}]});h.advance();
 assert.equal(sounds.filter(s=>s==='box').length,1);
});
