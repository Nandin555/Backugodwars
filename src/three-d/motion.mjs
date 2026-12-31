// Cosmetic locomotion. Never writes to a simulation entity, never triggers attacks.
import { T,clamp } from './geometry.mjs';
import {smooth} from './special-state.mjs';
export const mix=(a,b,t)=>a+(b-a)*t;
export const damping=(dt,rate)=>1-Math.exp(-Math.max(0,dt)*rate);
const TAU=Math.PI*2,UNIT=64;
const mod=(x,n=1)=>((x%n)+n)%n;
const style={
 backu:[1,.95,1],goldenBacku:[1.04,.84,1.15],lorenzo:[1.10,1.10,.92],
 wojciech:[1.02,.95,1],hussein:[1.16,1.20,.84],timo:[1.03,1.04,.82],
 mischa:[.98,.89,1.05],goonmil:[.97,.99,.97],basile:[.91,1.12,.69],
 basileClone:[.91,1.12,.69],sahur:[.86,.72,1.24],michelus:[.94,.78,1.12],
 meienberger:[.85,.74,1.19],siegenthaler:[.9,.81,1.12],hagrid:[.83,.68,1.36]
};
export function shortestAngle(from,to){return mod(to-from+Math.PI,TAU)-Math.PI;}
export function motionStyle(kind){const [stride,lift,weight]=style[kind]||[1,1,1];return{stride,lift,weight};}
export class MotionTracker{
 constructor(){this.x=null;this.y=null;this.ground=null;this.width=null;this.speed=0;this.raw=0;this.lastTravelSpeed=0;this.sinceMove=0;this.moving=false;this.phase=.08;this.weight=0;this.facing=1;this.travelDir=1;this.turn=0;this.stop=0;this.land=0;this.hit=0;this.hitStrength=.65;this.air=false;this.attackSide=1;this.attackSerial=0;this.attackVariant='';this.getUp=0;this.attackAge=-1;this.attackType='';this.lastHp=null;this.yaw=null;this.contacts=[];this.footTargets=[null,null];}
 sample(f,frame,scale=1,{preview=false}={}){
  const dt=clamp((frame.dt??16.67)/1000,0,.1),isPaused=frame.paused&&!frame.labMotion;
  const dx=this.x==null?0:f.x-this.x,air=frame.ground-f.y>2.5;
  const discontinuity=this.x==null||this.width!==frame.width||this.ground!==frame.ground||Math.abs(dx)>Math.max(45,dt*930);
  const oldWeight=this.weight,oldDir=this.travelDir;
  this.contacts.length=0;
  if(discontinuity){this.speed=0;this.weight=0;this.phase=.08;this.air=air;this.facing=f.dir<0?-1:1;this.travelDir=this.facing;this.turn=0;this.stop=0;this.land=0;this.hit=0;this.yaw=null;this.footTargets=[null,null];this.raw=0;this.lastTravelSpeed=0;this.sinceMove=0;this.moving=false;this.attackAge=-1;this.attackType='';this.lastHp=f.hp;}
  this.x=f.x;this.y=f.y;this.ground=frame.ground;this.width=frame.width;
  if(preview||isPaused)return this;
  // The game simulation is fixed at 60 Hz. A 120 Hz screen can see the
  // same position on alternate render frames. Treat short gaps as a held
  // velocity estimate, not a new stop, and only advance stance by real dx.
  const moved=!discontinuity&&Math.abs(dx)>.025&&dt>0;
  this.sinceMove+=discontinuity?0:dt;
  const oldMoving=this.moving;
  if(moved){const interval=Math.max(dt,Math.min(this.sinceMove,Math.max(dt,.034)));this.lastTravelSpeed=dx/(interval*60);this.sinceMove=0;this.moving=true;}
  else if(this.sinceMove>=.055)this.moving=false;
  const raw=this.moving?this.lastTravelSpeed:0;
  const nowDir=Math.abs(raw)>.22?Math.sign(raw):this.travelDir;
  if(!discontinuity&&moved&&nowDir!==oldDir&&oldWeight>.22){this.turn=1;this.phase=.08;if(!air&&f.hp>0&&!f.stun&&!f.hagridPhase)this.contacts.push({type:'turn',weight:.78});}
  if(!discontinuity&&oldMoving&&!this.moving){this.stop=1;if(!air&&f.hp>0&&!f.stun&&!f.hagridPhase)this.contacts.push({type:'turn',weight:.62});}
  this.raw=raw;this.travelDir=nowDir;
  this.speed=mix(this.speed,raw,damping(dt,raw?18:23));
  this.weight=mix(this.weight,Math.min(1,Math.abs(raw)/1.15),damping(dt,raw?14:20));
  this.turn=Math.max(0,this.turn-dt*6.5);this.stop=Math.max(0,this.stop-dt*7);
  if(this.air&&!air&&!discontinuity){this.land=1;this.contacts.push({type:'land',weight:1});}
  if(!this.air&&air&&!discontinuity){this.contacts.push({type:'jump',weight:1});}
  this.air=air;this.land=Math.max(0,this.land-dt*5);
  if(this.lastHp!==null&&f.hp<this.lastHp){this.hit=1;this.hitStrength=clamp(.35+(this.lastHp-f.hp)/35,.45,1);}
  if(this.lastHp!==null&&this.lastHp<=0&&f.hp>0)this.getUp=1;this.getUp=Math.max(0,this.getUp-dt*4);
  this.lastHp=f.hp;this.hit=Math.max(0,this.hit-dt*5);
  const active=f.attack>0&&['j','k','q'].includes(f.attackType),age=active?Math.max(0,(f.attackMax||0)-f.attack):-1;
  if(active&&(this.attackAge<0||age<this.attackAge-.5||f.attackType!==this.attackType)){this.attackSide=1-this.attackSide;this.attackSerial++;this.attackVariant=this.attackSerial%3===0?'hook':'';}
  if(f.baguetteSwing||f.kind==='sahur'||f.kind==='siegenthaler')this.attackSide=1;
  this.attackAge=age;this.attackType=active?f.attackType:'';
  const locked=active||f.attackType==='l'&&f.attack>0||f.block||f.hagridPhase==='roll'||f.hagridPhase==='charge'||f.hagridPhase==='spellCharge'||f.visualSpecialAge>=0;
  if(locked)this.facing=f.hagridPhase==='roll'?(f.hagridDir||f.dir||1):(f.dir<0?-1:1);
  else if(Math.abs(raw)>.22&&f.hp>0&&!f.stun)this.facing=nowDir;
  const p=motionStyle(f.kind),cycle=(1.10+Math.min(1,Math.abs(raw)/7)*.43)*p.stride*scale;
  // Advance by traversed distance, not by wall time. Each stance foot can
  // stay at a fixed world X while the root moves across it.
  this.cycle=cycle;
  const before=this.phase,advance=(!air&&f.hp>0&&!f.stun&&!f.hagridPhase&&moved&&Math.abs(raw)>.12)?Math.abs(dx)/(UNIT*cycle):0;
  this.phase=mod(before+advance);
  if(advance>0&&advance<.9&&this.weight>.24&&!(locked&&f.attackType==='l')){
   for(const side of [0,1]){const n=before+side*.5;if(Math.floor(n+advance)>Math.floor(n))this.contacts.push({type:'step',side,weight:p.weight*(.55+Math.min(1,Math.abs(raw)/4)*.45)});}
  }
  return this;
 }
}
export function gaitFoot(phase,cycle,dir=1,lift=1){
 const t=mod(phase),stance=.58,half=cycle*stance*.5;
 if(t<stance)return{x:dir*(half-cycle*t),y:0,plant:true};
 const s=(t-stance)/(1-stance);
 return{x:dir*mix(-half,half,smooth(s)),y:Math.sin(Math.PI*s)*.16*lift,plant:false};
}
// Analytic, two-segment leg placement on the visual rig. This is purely
// geometric animation, independent of the collision box and movement engine.
const vTarget=new T.Vector3(),vKnee=new T.Vector3(),vUpper=new T.Vector3(),vLower=new T.Vector3(),vBend=new T.Vector3(),vDown=new T.Vector3(0,-1,0),qHip=new T.Quaternion(),qKnee=new T.Quaternion(),qFoot=new T.Quaternion(),qRelative=new T.Quaternion();
export function placeFoot(model,index,frame,tracker,blend=1,{stationary=false}={}){
 const [hip,knee,foot]=model.legs[index],scale=model.baseScale||1;
 const upper=Math.abs(knee.position.y),lower=Math.abs(foot.position.y),root=model.root,body=model.body;
 // World-space foot target follows neutral track width, not the rotating torso.
 const yaw=root.rotation.y,neutralX=hip.position.x*scale,sole=model.def.style==='wood'?.084:.105;
 const gait=gaitFoot(tracker.phase+index*.5,tracker.cycle||1,tracker.travelDir,motionStyle(model.kind||model.def.kind).lift*scale);
 const amount=stationary?0:tracker.weight;
 vTarget.set(root.position.x+Math.cos(yaw)*neutralX+gait.x*amount,root.position.y+sole*scale+gait.y*amount,root.position.z-Math.sin(yaw)*neutralX);
 // In a reversal the next stride may be on a different foot. Crossfade
 // actual foot targets over the short pivot instead of teleporting a shoe.
 const targets=tracker.footTargets||(tracker.footTargets=[null,null]);
 let prior=targets[index];if(!prior)prior=targets[index]=vTarget.clone();
 const pivot=(!frame.labScrub&&tracker.turn>.01)?damping((frame.dt??16.67)/1000,24):1;
 prior.lerp(vTarget,pivot);vTarget.copy(prior);
 body.worldToLocal(vTarget);vTarget.sub(hip.position);
 const distance=clamp(vTarget.length(),Math.abs(upper-lower)+.01,upper+lower-.003);
 if(vTarget.lengthSq()<.000001)vTarget.copy(vDown);
 vTarget.normalize();
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
 vBend.set(0,0,1).addScaledVector(vTarget,-vTarget.z).normalize();
 if(vBend.lengthSq()<.01)vBend.set(1,0,0);
 vKnee.copy(vTarget).multiplyScalar(along).addScaledVector(vBend,bend);
 vUpper.copy(vKnee).normalize();vLower.copy(vTarget).multiplyScalar(distance).sub(vKnee).normalize();
 qHip.setFromUnitVectors(vDown,vUpper);qKnee.setFromUnitVectors(vDown,vLower);
 qRelative.copy(qHip).invert().multiply(qKnee);
 hip.quaternion.slerp(qHip,blend);knee.quaternion.slerp(qRelative,blend);
 // Keep the shoe level by cancelling the current hip/knee orientation.
 qFoot.copy(hip.quaternion).multiply(knee.quaternion).invert();foot.quaternion.slerp(qFoot,blend);
}
export function attackCurve(p,type){
 // Keyed anticipation / accent / follow-through; no added simulation frames.
 const peak=type==='j'?.43:type==='k'?.43:.46;
 return p<peak?smooth(p/peak):1-smooth((p-peak)/(1-peak));
}
export function locomotionPose(base,f,m,now){
 const p=motionStyle(f.kind),w=m.weight,cycle=m.phase*TAU,arm=Math.sin(cycle)*w,run=Math.abs(m.speed)>3.8||f.mbappeTimer>0;
 if(w>.08){
  base.state=run?'sprint':Math.abs(m.raw)<.12?'stop':m.turn>.28?'turn':'walk';
  base.bob=-.095*w+Math.cos(cycle*2)*.035*w;
  base.spineX=(run?.23:.10)*w*p.weight; base.spineY=-arm*.13;base.spineZ=arm*.045;
  base.head=-arm*.025;
  base.arms=[[-.23-arm*(run?.76:.53),0,-.13],[-.23+arm*(run?.76:.53),0,.13]];
  base.elbows=[-.72-.40*Math.max(0,-arm),-.72-.40*Math.max(0,arm)];
 }
 if(m.turn>0){base.spineY+=(m.travelDir*m.turn)*.23;base.spineX-=m.turn*.13;}
 if(m.stop>0){base.spineX-=m.stop*.17;base.bob-=m.stop*.035;}
 if(m.land>0){base.bob-=.14*m.land;base.spineX+=.14*m.land;}
 return base;
}
