import { T,clamp } from './geometry.mjs';
import { specialState,smooth } from './special-state.mjs';
import {MotionTracker,damping,shortestAngle,attackCurve,locomotionPose,placeFoot} from './motion.mjs';
const TAU=Math.PI*2;
const wave=x=>Math.sin(Math.PI*clamp(x,0,1));
const mix=(a,b,t)=>a+(b-a)*t;
export function poseFor(f,ground,now,moving=0,motion=null){
 const air=ground-f.y>7,active=f.attack>0,progress=active?clamp(1-f.attack/Math.max(1,f.attackMax),0,1):0;
 const dead=f.hp<=0,stunned=(f.stun||0)>0||(f.benommenTimer||0)>0,attack=f.attackType;
 const speed=Math.abs(moving),run=speed>3.8||f.mbappeTimer>0;
 const stride=Math.sin(now*(run?14:10)+f.x*.035)*Math.min(1,speed*.55);
 const breath=Math.sin(now*2.55),sway=Math.sin(now*1.13);
 const base={state:'idle',bob:breath*.012,tilt:0,head:sway*.015,yaw:0,spineX:breath*.014,spineY:sway*.026,spineZ:sway*.012,
  arms:[[-.04,0,-.15],[-.30,0,.13]],elbows:[-.25,-.85],legs:[[0,0,-.075],[-.045,0,.075]],knees:[.09,.13]};
 if(f.kind==='sahur'){base.arms=[[-.04,0,-.23],[-.06,0,.22]];base.elbows=[-.14,-.35];}
 else if(f.kind==='hagrid'||f.kind==='meienberger'){base.arms=[[-.14,0,-.24],[-.22,0,.25]];base.elbows=[-.42,-.58];}
 else if(f.kind==='lorenzo'||f.kind==='hussein'){base.arms[0][0]=-.16;base.arms[1][0]=-.39;base.elbows[1]=-1.03;}
 else if(f.kind==='basile'||f.kind==='basileClone'){base.arms=[[-.09,0,-.12],[-.15,0,.12]];base.elbows=[-.42,-.53];}
 base.arms[0][0]+=breath*.022;base.arms[1][0]-=breath*.019;
 if(f.victory&&!dead){
  const up=.16*Math.sin(now*5);base.state='victory';base.bob=.045*(1+Math.sin(now*5));base.head=.06*Math.sin(now*2);
  if(f.kind==='basile'){base.arms=[[-.8,0,-.25],[-.8,0,.25]];base.elbows=[-1.35,-1.35];}
  else if(f.kind==='lorenzo'||f.kind==='hussein'){base.arms=[[-.4,0,.23],[-2.5+up,0,-.22]];base.elbows=[-.8,-.35];}
  else{base.arms=[[-2.4+up,0,.36],[-2.4-up,0,-.36]];base.elbows=[-.52,-.52];}
  return base;
 }
 if(dead){return {...base,state:'defeat',tilt:-1.48,arms:[[.18,0,.32],[.38,0,-.39]],elbows:[-.25,-.42],legs:[[.14,0,.10],[.08,0,-.15]],knees:[.20,.32]};}
 if(motion)locomotionPose(base,f,motion,now);
 else if(speed>.14){base.state=run?'sprint':'walk';base.bob=-.06+Math.abs(stride)*.03;base.spineX=run?.17:.08;
  base.legs[0][0]=stride*.60;base.legs[1][0]=-stride*.60;base.knees=[Math.max(0,-stride)*.62+.08,Math.max(0,stride)*.62+.08];
  base.arms[0][0]=-stride*.60;base.arms[1][0]=stride*.60;
 }
 if(air){const rise=clamp(-(f.vy||0)/10,0,1),fall=clamp((f.vy||0)/10,0,1);
  base.state=f.vy<0?'jump':'fall';base.bob=0;base.spineX=.12*rise-.08*fall;
  base.legs=[[-.24-.54*rise,0,.09],[.18-.18*fall,0,-.09]];
  base.knees=[.30+.94*rise,.35+.63*rise];base.arms=[[-.45-.55*rise,0,-.28],[-.45-.55*rise,0,.28]];base.elbows=[-.70,-.70];
 }
 if(motion?.getUp>.1&&!active&&!air){base.state='getUp';base.bob-=.12*motion.getUp;base.spineX=.25*motion.getUp;}
 if(f.block){base.state='guard';base.arms=[[-.75,0,.15],[-.75,0,-.15]];base.elbows=[-1.5,-1.5];}
 if(active&&!(f.kind==='hussein'&&f.mbappeTimer>0)){
  const strike=attackCurve(progress,attack),recover=wave(progress),wind=wave(progress/.28),side=motion?.attackSide??1,opposite=1-side,sign=side===1?1:-1;
  base.state=attack==='j'?'punch':attack==='k'?'kick':attack==='q'?'jumpKick':'special';
  if(attack==='j'){
   // Alternate the cosmetic arm, keeping the authoritative attack identical.
   const arc=motion?.attackVariant==='hook'?.32:0;
   base.arms[side]=[-.48-1.06*strike+.25*wind,sign*arc*wind,sign*(.10+.15*wind-.16*strike)];
   base.elbows[side]=-.88*(1-strike)-.12; base.arms[opposite]=[-.57,0,-sign*.15];base.elbows[opposite]=-1.28;
   base.spineY=sign*(.34*strike-.19*wind);base.spineX=.13*strike;base.spineZ=sign*.05*strike;base.head=-sign*.035*strike;base.bob-=.055*strike;
  }
  else if(attack==='k'||attack==='q'){
   const kickSide=side,other=opposite;
   base.legs[kickSide]=[-.40-.98*strike-.44*wind,0,sign*.07];base.knees[kickSide]=.20+1.06*wind*(1-strike)+.4*(1-strike);
   base.legs[other]=[-.12,0,-sign*.06];base.knees[other]=attack==='q'?.78:.20;
   base.arms=[[-.58,0,-.36],[-.58,0,.36]];base.arms[kickSide][0]=.25*strike;base.elbows=[-.82,-.82];
   base.spineX=-.16*strike;base.spineY=sign*.27*strike;base.bob-=attack==='q'?0:.06*wind;
  }
  else {
   base.arms=[[-.9*recover-.25,0,.5*recover+.12],[-1.4*recover,0,-.42*recover-.12]];base.elbows=[-.75,-.65];base.tilt=-.12*recover;
   if(f.kind==='lorenzo'){const kick=wave((progress-.28)*2);base.legs[1][0]=-2*kick;base.knees[1]=.23;base.yaw=.5*kick;}
   if(f.kind==='goonmil'){base.arms=[[-.5,0,-.20],[-.5,0,.20]];base.elbows=[-1.1,-1.1];}
   if(f.kind==='basile'||f.kind==='basileClone'){base.arms=[[-.73,0,-.25],[-.73,0,.25]];base.elbows=[-1.4,-1.4];}
   if(f.kind==='hussein'){base.arms[0][0]=.5;base.arms[1][0]=-.7;base.tilt=-.25*recover;}
   if(f.kind==='timo'){base.arms[1][0]=-1.8*recover;base.elbows[1]=-1.0*(1-recover);}
  }
 }
 const special=specialState(f);
 if(special&&special.phase!=='boost'&&special.phase!=='ready'&&f.kind!=='hagrid'&&!(f.kind==='hussein'&&f.mbappeTimer>0)){
  const {charge:c,impact:i,age:a,release:r}=special,eff=Math.max(c,i);
  base.state='special';
  switch(f.kind){
   case 'backu':case 'goldenBacku':
    base.tilt=.13*c-.19*i;base.head=.10*c-.07*i;base.arms=[[-.35-.5*c,0,-.27],[-.35-.5*c,0,.27]];base.elbows=[-1.1,-1.1];break;
   case 'lorenzo':{
    // Original arcade bicycle kick: a backward lean, scissoring legs,
    // a distinct ball-contact keyframe, then a controlled seated landing.
    // These are render-only poses; the existing frame-82 projectile stays authoritative.
    const keyframes=[
     // age, lift, backward angle, raised leg, strike leg, knees, arms
     [0,0,0,-.05,-.05,.10,.12,-.45,.25],
     [20,-.10,-.08,-.40,-.30,.75,.70,-.85,.40],
     [36,.36,-.35,-1.30,.22,.40,1.05,-1.25,.59],
     [55,.99,-1.05,-1.85,.18,.24,1.18,-.58,.72],
     [70,.92,-1.38,-1.65,-.35,.45,.90,-.32,.77],
     [82,.45,-1.57,-.30,-1.92,1.07,.08,-.22,.69],
     [94,.46,-1.44,.18,-.95,1.09,.72,-.18,.60],
     [110,.12,-1.10,-.50,-.38,1.20,1.16,-.40,.48],
     [124,.05,-.56,-.40,-.35,.84,.82,-.38,.32],
     [143,0,0,-.05,-.05,.10,.12,-.40,.25]
    ];
    let j=0;while(j<keyframes.length-2&&a>keyframes[j+1][0])j++;
    const lo=keyframes[j],hi=keyframes[j+1],u=smooth((a-lo[0])/(hi[0]-lo[0]));
    const v=lo.map((n,k)=>mix(n,hi[k],u));
    base.bob=v[1];base.flip=v[2];base.tilt=0;base.spineX=0;base.spineY=0;base.spineZ=0;
    base.legs=[[v[3],0,-.08],[v[4],0,.08]];base.knees=[v[5],v[6]];
    base.arms=[[v[7],0,-v[8]],[v[7],0,v[8]]];base.elbows=[-.70,-.70];break;}
   case 'wojciech':base.arms=[[-.5,0,-.36],[-1.35*c-1.42*i,0,.12]];base.elbows=[-.65,-1.35*c];base.yaw=.32*i;base.tilt=-.1*i;break;
   case 'mischa':base.arms=[[-.43,0,-.2],[-.8-1.35*i,0,.16]];base.elbows=[-.85,-1.42*c];base.yaw=.24*i;break;
   case 'goonmil':base.arms=[[-.55,0,-.22],[-.55,0,.22]];base.elbows=[-1.15+.29*Math.sin(a*.65)*c,-1.15-.29*Math.sin(a*.65)*c];base.tilt=-.12*i;base.bob+=.035*Math.sin(a*.6)*c;break;
   case 'basile':base.arms=[[-.65-1.4*i,0,-.30-.28*i],[-.65-1.4*i,0,.30+.28*i]];base.elbows=[-1.35*c,-1.35*c];base.bob+=.12*i;break;
   case 'hussein':if(!f.mbappeTimer){base.legs=[[-.32*c,0,-.09],[-.47*c,0,.09]];base.knees=[.55*c,.7*c];base.arms=[[-.7*c,0,-.3],[-.7*c,0,.3]];base.elbows=[-1.3,-1.3];base.bob-=.14*c;}break;
   case 'timo':base.arms=[[-.5,0,-.3],[-.5-1.4*i,0,.65*c-.65*i]];base.elbows=[-.75,-1.2*c];base.yaw=.48*i;break;
   case 'sahur':base.arms=[[-.3,0,-.3],[-2.2*c-1.25*i,0,.36-.42*i]];base.elbows=[-.48,-.42];base.tilt=.2*c-.25*i;break;
   case 'michelus':base.arms=[[-.6,0,-.2],[-.6-1.2*i,0,.15]];base.elbows=[-1.25,-1.25*c];base.yaw=.47*i;base.tilt=-.22*i;break;
   case 'meienberger':base.arms=[[-.7,0,-.24],[-1.5*eff,0,.3]];base.elbows=[-1.25,-1.25*c];base.yaw=.32*i;break;
   case 'siegenthaler':base.arms=[[-.8,0,-.32],[-1.4*c-1.25*i,0,.35]];base.elbows=[-1.0,-.9*c];base.tilt=-.16*i;break;
  }
 }
 if(stunned||motion?.hit>.28){const h=Math.max(motion?.hit||0,.45),force=motion?.hitStrength||.65;base.state='hit';base.spineX=-(.11+.20*force)*h;base.spineZ=.17*h*force;base.head=.14*h*force;base.arms=[[-.65,0,-.24],[-.51,0,.24]];base.elbows=[-.68,-.78];base.bob-=.05*h;}
 if(f.hagridPhase==='charge'){base.state='special';base.bob=-.23;base.tilt=.27;base.legs=[[-.65,0,0],[-.65,0,0]];base.knees=[1.2,1.2];base.arms=[[-.65,0,.24],[-.65,0,-.24]];base.elbows=[-1.2,-1.2];}
 if(f.hagridPhase==='roll'){base.state='roll';base.flip=(48-(f.hagridTimer||0))*.22;base.legs=[[-1,0,0],[-1,0,0]];base.knees=[1.6,1.6];base.arms=[[-1,0,.2],[-1,0,-.2]];base.elbows=[-1.2,-1.2];}
 if(f.hagridPhase==='spellCharge'||f.hagridPhase==='spellBurst'){base.state='special';base.arms=[[-1.9,0,.4],[-1.9,0,-.4]];base.elbows=[-.4,-.4];}
 return base;
}
export function animate(model,f,frame,{preview=false,angle=0}={}){
 const dt=clamp(frame.dt??16.67,0,100)/1000,t=frame.now*.001;
 const motion=model.motion||(model.motion=new MotionTracker());
 if(frame.paused&&!frame.labMotion&&!frame.winners&&!preview&&model.lastRenderedPose)return model.lastRenderedPose;
 motion.sample(f,frame,model.baseScale||1,{preview});
 if(frame.labMotion&&frame.labMotionOverride&&f.id===frame.marker?.id){
  const override=frame.labMotionOverride;
  Object.assign(motion,override);
  motion.cycle=override.cycle*(model.baseScale||1);
  if(frame.labScrub)motion.phase=(.08+override.travel/(64*motion.cycle))%1;
 }
 const desired=poseFor(frame.winners?.has(f)?{...f,victory:true}:f,frame.ground,t,preview?0:motion.speed,preview?null:motion);
 const s=frame.labScrub||f.kind==='lorenzo'&&desired.flip!==undefined?1:damping(dt,desired.state==='punch'||desired.state==='kick'||desired.state==='jumpKick'?37:22);
 const blend=(o,key,value)=>{o[key]=mix(o[key],value,s);};
 const spin=desired.flip!==undefined,locked=spin||['special','roll','punch','kick','jumpKick','guard'].includes(desired.state);
 const facing=preview?1:locked?(f.dir<0?-1:1):motion.facing;
 const targetYaw=preview?angle:frame.labScrub&&Number.isFinite(motion.displayYaw)?motion.displayYaw:facing*(.95+(desired.yaw||0));
 // Smooth the shortest arc. Physics facing is separate from visible facing.
 motion.yaw=preview||motion.yaw===null||frame.labScrub||spin?targetYaw:motion.yaw+shortestAngle(motion.yaw,targetYaw)*damping(dt,locked?32:19);
 model.root.rotation.order='ZYX';model.root.rotation.y=motion.yaw;
 model.root.rotation.z=preview?0:-facing*(desired.flip||0);
 model.lastRenderedPose=desired;
 if(model.dummy){model.body.rotation.z=(f.stun||f.flash||motion.hit)>0?Math.sin(t*24)*.08:0;return desired;}
 blend(model.body.rotation,'z',desired.tilt);
 const lift=desired.bob+(desired.state==='roll'?.22:0)+(desired.state==='defeat'?.29:0);
 // Rotate about the character's centre, never the planted foot. Counter
 // rotate the visual lift so an overhead kick cannot push the head below
 // the arena floor. The authoritative position stays unchanged.
 if(!preview&&desired.flip!==undefined){
  const center=(model.def.height||2.4)/(2*(model.baseScale||1));
  const offset=new T.Vector3(0,center+lift,0).applyQuaternion(model.root.quaternion.clone().invert());
  offset.y-=center;model.body.position.copy(offset);
 }else{
  model.body.position.x=0;model.body.position.z=0;
  blend(model.body.position,'y',lift);
 }
 if(model.pivot){blend(model.pivot.rotation,'x',desired.spineX||0);blend(model.pivot.rotation,'y',desired.spineY||0);blend(model.pivot.rotation,'z',desired.spineZ||0);}
 blend(model.faceAnchor.rotation,'z',desired.head);
 blend(model.faceAnchor.rotation,'y',preview?Math.sin(t*.7)*.07:-facing*.13);
 for(let i=0;i<2;i++){
  const [a,e]=model.arms[i], [l,k,foot]=model.legs[i];
  ['x','y','z'].forEach((axis,j)=>{blend(a.rotation,axis,desired.arms[i][j]);blend(l.rotation,axis,desired.legs[i][j]);});
  blend(e.rotation,'x',desired.elbows[i]);blend(k.rotation,'x',desired.knees[i]);blend(foot.rotation,'x',-(l.rotation.x+k.rotation.x)*.24);
 }
 // Solve planted feet after torso and root have been updated. Special flips,
 // airborne moves and knockdowns retain their authored poses.
 const groundPose=!preview&&!motion.air&&!spin&&f.hp>0&&!['special','roll','victory','defeat','jump','fall','jumpKick'].includes(desired.state);
 if(groundPose){
  model.body.updateWorldMatrix(true,false);
  for(let i=0;i<2;i++){
   if(desired.state==='kick'&&i===motion.attackSide)continue;
   placeFoot(model,i,frame,motion,desired.state==='kick'?.92:1,{stationary:['hit','guard','kick'].includes(desired.state)});
  }
 }else if(motion.footTargets){motion.footTargets[0]=motion.footTargets[1]=null;}
 const blink=(t+(model.def.height||0))%4.3;
 const hit=desired.state==='hit',defeat=desired.state==='defeat',victory=desired.state==='victory',strike=['punch','kick','jumpKick','special'].includes(desired.state);
 const open=model.def.eyeOpen||.8,blinkAmount=blink<.13?Math.sin(blink/.13*Math.PI):0;
 for(const lid of model.lids)blend(lid.scale,'y',Math.max(.001,.044*open*Math.max(blinkAmount,defeat?1:hit?.55:0)));
 for(let i=0;i<model.brows.length;i++){
  const sign=i===0?-1:1,brow=model.brows[i];
  blend(brow.rotation,'z',sign*(strike?.36:hit?-.28:victory?-.10:.11));
  blend(brow.position,'y',strike?.091:hit?.135:victory?.119:.102);
 }
 if(model.mouth){blend(model.mouth.scale,'x',victory?1.17:hit?.72:1);blend(model.mouth.scale,'y',hit?1.65:strike?.85:victory?1.3:1);blend(model.mouth.rotation,'z',victory?.09:0);}
 const sp=specialState(f),puff=(sp&&sp.phase==='charge'&&(f.kind==='backu'||f.kind==='goldenBacku'))?sp.charge:0;
 const breath=sp&&sp.phase==='release'&&(f.kind==='backu'||f.kind==='goldenBacku')?sp.impact:0;
 for(const cheek of model.cheeks||[]){cheek.visible=puff>.02;cheek.scale.set(1+.85*puff,1+.77*puff,1+.9*puff);}
 if(model.puffMouth){model.puffMouth.visible=puff>.04||breath>.02;model.smile.visible=model.lower.visible=!model.puffMouth.visible;if(model.puffMouth.visible)model.puffMouth.scale.set(1-.45*puff,1+breath*.65,1);}
 if(model.boostJersey){const boost=!!f.mbappeTimer&&!preview;model.boostJersey.visible=boost;model.normalDetails.visible=!boost;if(model.glasses)model.glasses.visible=!boost;for(const {o,original} of model.boostParts)o.material=boost?model.boostMaterial:original;}
 if(model.prop){blend(model.prop.rotation,'z',-.35-(strike?.6:0));}
 if(model.bread)model.bread.visible=!!(f.hp>0&&(f.baguetteReady||f.baguetteSwing||preview));
 if(model.aura){model.aura.visible=f.hp>0&&(model.def.kind==='goldenBacku'||f.mbappeTimer>0||sp?.phase==='charge');model.aura.rotation.z=t*1.3;model.aura.material.opacity=.55+.14*Math.sin(t*4);}
 // Ground the visible defeated rig, including differently sized bosses.
 // Cache geometry bounds and reuse the scratch objects; this runs only in defeat.
 if(defeat&&!preview){
  model.body.updateWorldMatrix(true,true);
  const scratch=model.defeatBounds||(model.defeatBounds={box:new T.Box3(),part:new T.Box3()});
  scratch.box.makeEmpty();
  model.body.traverseVisible(o=>{if(!o.isMesh||o===model.aura)return;if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();scratch.part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);scratch.box.union(scratch.part);});
  if(Number.isFinite(scratch.box.min.y)){
   const floor=model.root.position.y+.035;
   model.body.position.y+=(floor-scratch.box.min.y)/(model.baseScale||1);
  }
 }
 model.root.userData.animation=motion.land>.3&&desired.state==='idle'?'land':desired.state;
 return desired;
}
