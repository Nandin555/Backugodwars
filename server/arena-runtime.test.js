import test from 'node:test';
import assert from 'node:assert/strict';
import runtime from '../arena-runtime.js';

test('keyboard aliases support the advertised arrows and spacebar',()=>{
  assert.deepEqual(['ArrowLeft','ArrowRight','ArrowUp',' '].map(runtime.key),['a','d','w','w']);
});
test('joystick direction maps to rotated portrait canvas axes',()=>{
  assert.equal(runtime.joystick(60,0,false,40).direction,1);
  assert.equal(runtime.joystick(0,60,true,40).direction,1);
  assert.equal(runtime.joystick(0,-60,true,40).direction,-1);
  assert.equal(runtime.joystick(0,2,true,40).direction,0);
  assert.equal(runtime.joystick(60,0,true,40).direction,0);
});
test('joystick clamps the knob to its circular radius',()=>{
  const p=runtime.joystick(60,80,false,40);
  assert.ok(Math.abs(Math.hypot(p.x,p.y)-40)<1e-8);
});
test('fixed clock produces equal simulation ticks on 30, 60 and 120 Hz displays',()=>{
  for(const hz of [30,60,120]){
    let ticks=0;const clock=runtime.fixedClock();
    for(let i=0;i<hz*5;i++)clock.advance(1000/hz,()=>ticks++);
    assert.equal(ticks,300,'refresh rate '+hz);
  }
});
test('a suspended tab cannot cause a massive catch-up simulation',()=>{
  const clock=runtime.fixedClock();let n=0;
  clock.advance(30_000,()=>n++);
  assert.equal(n,5);
  clock.reset();clock.advance(8,()=>n++);
  assert.equal(n,5);
});
test('a completed round stops the fixed tick loop immediately',()=>{
 const clock=runtime.fixedClock();let n=0;
 clock.advance(100,()=>{n++;return false});
 assert.equal(n,1);
});
test('online actions preserve rapid taps in order and are cleared on disconnect',()=>{
 const q=runtime.actionQueue();q.push('jump');q.push('kick');q.push('special');
 assert.equal(q.shift(),'jump');assert.equal(q.shift(),'kick');q.clear();assert.equal(q.shift(),null);
});
test('online action backlog is bounded',()=>{
 const q=runtime.actionQueue(2);q.push('jump');q.push('box');q.push('kick');
 assert.deepEqual([q.shift(),q.shift(),q.shift()],['jump','box',null]);
});
test('portrait uses landscape coordinates and pixel density is capped',()=>{
 const p=runtime.viewport(768,1024,3);
 assert.equal(p.rotated,true);assert.equal(p.cssWidth,1024);assert.equal(p.cssHeight,768);assert.equal(p.dpr,1.75);
 assert.ok(Math.abs(p.width/p.height-1024/768)<1e-9);
 const l=runtime.viewport(1024,768,2);assert.equal(l.width,p.width);assert.equal(l.height,p.height);
});
