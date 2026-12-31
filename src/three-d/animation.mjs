import { T,clamp } from './geometry.mjs';
import { specialState,smooth } from './special-state.mjs';
const TAU=Math.PI*2;
const wave=x=>Math.sin(Math.PI*clamp(x,0,1));
const mix=(a,b,t)=>a+(b-a)*t;
export function poseFor(f,ground,now,moving=0){
 const air=ground-f.y>7,active=f.attack>0,progress=active?clamp(1-f.attack/Math.max(1,f.attackMax),0,1):0;
 const dead=f.hp<=0,stunned=(f.stun||0)>0||(f.benommenTimer||0)>0,attack=f.attackType;
 const speed=Math.abs(moving),run=speed>3.8||f.mbappeTimer>0;
 const stride=Math.sin(now*(run?14:10)+f.x*.035)*Math.min(1,speed*.55);
 const base={state:'idle',bob:Math.sin(now*2.8)*.015,tilt:0,head:0,yaw:0,
  arms:[[-.04,0,-.15],[-.30,0,.13]],elbows:[-.25,-.85],legs:[[0,0,-.075],[-.045,0,.075]],knees:[.09,.13]};
 if(f.kind==='sahur'){base.arms=[[-.04,0,-.23],[-.06,0,.22]];base.elbows=[-.14,-.35];}
 else if(f.kind==='hagrid'||f.kind==='meienberger'){base.arms=[[-.14,0,-.24],[-.22,0,.25]];base.elbows=[-.42,-.58];}
 else if(f.kind==='lorenzo'||f.kind==='hussein'){base.arms[0][0]=-.16;base.arms[1][0]=-.39;base.elbows[1]=-1.03;}
 else if(f.kind==='basile'||f.kind==='basileClone'){base.arms=[[-.09,0,-.12],[-.15,0,.12]];base.elbows=[-.42,-.53];}
 if(f.victory&&!dead){
  const up=.16*Math.sin(now*5);base.state='victory';base.bob=.045*(1+Math.sin(now*5));base.head=.06*Math.sin(now*2);
  if(f.kind==='basile'){base.arms=[[-.8,0,-.25],[-.8,0,.25]];base.elbows=[-1.35,-1.35];}
  else if(f.kind==='lorenzo'||f.kind==='hussein'){base.arms=[[-.4,0,.23],[-2.5+up,0,-.22]];base.elbows=[-.8,-.35];}
  else{base.arms=[[-2.4+up,0,.36],[-2.4-up,0,-.36]];base.elbows=[-.52,-.52];}
  return base;
 }
 if(dead){return {...base,state:'defeat',tilt:-1.32,arms:[[.3,0,.5],[.5,0,-.7]],elbows:[-.1,-.3],legs:[[.2,0,.2],[.2,0,-.25]],knees:[.35,.38]};}
 if(speed>.14){base.state=run?'sprint':'walk';base.bob=Math.abs(stride)*.04;base.tilt=run?-.12:-.04;
  base.legs[0][0]=stride*.66;base.legs[1][0]=-stride*.66;base.knees=[Math.max(0,-stride)*.72+.08,Math.max(0,stride)*.72+.08];
  base.arms[0][0]=-stride*.60;base.arms[1][0]=stride*.60;
 }
 if(air){base.state=f.vy<0?'jump':'fall';base.bob=0;base.legs=[[-.72,0,.10],[.31,0,-.10]];base.knees=[1.04,.77];base.arms=[[-.68,0,.36],[-.68,0,-.36]];base.elbows=[-.8,-.8];}
 if(f.block){base.state='guard';base.arms=[[-.75,0,.15],[-.75,0,-.15]];base.elbows=[-1.5,-1.5];}
 if(active&&!(f.kind==='hussein'&&f.mbappeTimer>0)){
  const strike=wave(progress*1.65),recover=wave(progress);
  base.state=attack==='j'?'punch':attack==='k'?'kick':attack==='q'?'jumpKick':'special';
  if(attack==='j'){base.arms[1]=[-1.52*strike-.2,0,-.12];base.elbows[1]=-.88*(1-strike);base.yaw=.25*strike;base.tilt=-.12*strike;base.arms[0][0]=-.4;}
  else if(attack==='k'||attack==='q'){base.legs[1]=[-1.65*strike-.10,0,-.15];base.knees[1]=.13+.78*(1-strike);base.arms=[[-.4,0,.36],[-.26,0,-.65]];base.tilt=.15*strike;}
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
    // Original 2D overhead jump / spin / kick; online is a compact visual replay.
    const jump=a<34?smooth(a/34):a<52?1:a<116?1-smooth((a-52)/64):0;
    const spin=a<36?0:a<52?Math.PI/2*smooth((a-36)/16):a<95?Math.PI/2+Math.PI*1.5*smooth((a-52)/43):Math.PI*2;
    const kick=wave((a-65)/39);base.bob+=jump*1.48;base.flip=spin; 
    base.legs=[[-.55*jump,0,.12],[-.6*jump-1.35*kick,0,-.08]];base.knees=[.85*jump,.15+.7*jump*(1-kick)];
    base.arms=[[-.45,0,-.68*jump],[-.40,0,.68*jump]];base.elbows=[-.68,-.68];break;}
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
 if(stunned){base.state='hit';base.tilt=.18*Math.sin(now*20);base.head=.14*Math.sin(now*19);}
 if(f.hagridPhase==='charge'){base.state='special';base.bob=-.23;base.tilt=.27;base.legs=[[-.65,0,0],[-.65,0,0]];base.knees=[1.2,1.2];base.arms=[[-.65,0,.24],[-.65,0,-.24]];base.elbows=[-1.2,-1.2];}
 if(f.hagridPhase==='roll'){base.state='roll';base.flip=(48-(f.hagridTimer||0))*.22;base.legs=[[-1,0,0],[-1,0,0]];base.knees=[1.6,1.6];base.arms=[[-1,0,.2],[-1,0,-.2]];base.elbows=[-1.2,-1.2];}
 if(f.hagridPhase==='spellCharge'||f.hagridPhase==='spellBurst'){base.state='special';base.arms=[[-1.9,0,.4],[-1.9,0,-.4]];base.elbows=[-.4,-.4];}
 return base;
}
export function animate(model,f,frame,{preview=false,angle=0}={}){
 const t=frame.now*.001,dt=clamp(frame.dt||16.67,1,60)/1000;
 const dx=model.lastX==null?0:(f.x-model.lastX)*.01667/dt;model.lastX=f.x;
 const desired=poseFor(frame.winners?.has(f)?{...f,victory:true}:f,frame.ground,t,preview?0:dx),s=1-Math.exp(-dt*22);
 if(model.wasAir&&frame.ground-f.y<=7&&!preview)model.land=1;
 model.wasAir=frame.ground-f.y>7;model.land=Math.max(0,(model.land||0)-dt*6);
 const blend=(o,key,value)=>{o[key]=mix(o[key],value,s);};
 model.root.rotation.order='ZYX';
 model.root.rotation.y=preview?angle:(f.dir<0?-1:1)*(.95+desired.yaw);
 model.root.rotation.z=preview?0:-(f.dir<0?-1:1)*(desired.flip||0);
 if(model.dummy){model.body.rotation.z=(f.stun||f.flash)>0?Math.sin(t*24)*.08:0;return;}
 blend(model.body.rotation,'z',desired.tilt);
 const lift=desired.bob-(model.land||0)*.06+(desired.state==='roll'?.22:0)+(desired.state==='defeat'?.29:0);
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
 blend(model.faceAnchor.rotation,'z',desired.head);
 blend(model.faceAnchor.rotation,'y',preview?Math.sin(t*.7)*.07:-Math.sign(f.dir||1)*.21);
 for(let i=0;i<2;i++){
  const [a,e]=model.arms[i], [l,k,foot]=model.legs[i];
  ['x','y','z'].forEach((axis,j)=>{blend(a.rotation,axis,desired.arms[i][j]);blend(l.rotation,axis,desired.legs[i][j]);});
  blend(e.rotation,'x',desired.elbows[i]);blend(k.rotation,'x',desired.knees[i]);blend(foot.rotation,'x',-(l.rotation.x+k.rotation.x)*.24);
 }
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
 model.root.userData.animation=model.land>.3&&desired.state==='idle'?'land':desired.state;
}
