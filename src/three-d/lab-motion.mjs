// Pure preview timelines. No simulation authority, rewards or input changes.
import {clamp} from './geometry.mjs';
import {smooth} from './special-state.mjs';
import {motionStyle} from './motion.mjs';
export const LAB_MODES={idle:150,walk:130,run:105,turn:130,stop:115,jump:115,left:78,right:78,combo:110,kick:80,jumpKick:110,hit:85,victory:135,defeat:130};
export function labMotion(kind,mode,t,dir,ground=425){
 const start=dir===1?275:625,dur=LAB_MODES[mode]||105;
 let offset=0,raw=0,travelDir=dir,facing=dir,weight=0,turn=0,stop=0,air=false,land=0,hit=0,side=1,attackVariant='',travel=0,displayYaw=null;
 const f={id:'lab-main',kind,x:start,y:ground,hp:150,max:150,dir,vy:0,attack:0,attackMax:0,attackType:'',team:'team'};
 const move=(speed,end=dur-22)=>{
  const elapsed=clamp(t-9,0,end),ramp=8;
  const distance=elapsed<ramp?speed*elapsed*elapsed/(2*ramp):speed*(elapsed-ramp/2);
  offset=distance;travel=distance;raw=t<9||elapsed>=end?0:speed*Math.min(1,elapsed/ramp);weight=raw?Math.min(1,raw/1.15):1-smooth((t-9-end)/9);
  if(!raw&&elapsed>=end)stop=1-smooth((t-9-end)/11);
 };
 const attack=(start,duration,type,arm=1)=>{
  if(t>=start&&t<start+duration){f.attack=duration-(t-start);f.attackMax=duration;f.attackType=type;side=arm;}
 };
 switch(mode){
  case'walk':move(2.35);break;
  case'run':move(4.5,70);break;
  case'stop':move(4.1,48);break;
  case'turn':{
   const e=clamp(t-9,0,105),forward=Math.min(e,49),back=Math.max(0,e-49);
   offset=forward*3.7-back*3.7;travel=(forward+back)*3.7;
   raw=t<9||e>=105?0:e<49?3.7:-3.7;travelDir=e<49?dir:-dir;facing=travelDir;
   weight=raw?1:0;turn=1-smooth(Math.abs(e-49)/10);displayYaw=.95*dir*(1-2*smooth((e-49)/12));break;}
  case'jump':case'jumpKick':{
   const a=clamp(t-12,0,55),rise=Math.sin(Math.PI*a/55);
   f.y=ground-106*rise;f.vy=-6*Math.cos(Math.PI*a/55);air=a>0&&a<55;
   offset=a*2.7;raw=air?2.7:0;travel=offset;weight=air?1:0;
   land=a>=55?1-smooth((t-67)/13):0;
   if(mode==='jumpKick')attack(29,42,'q',1);
   break;}
  case'left':attack(18,23,'j',0);break;
  case'right':attack(18,23,'j',1);attackVariant='hook';break;
  case'combo':attack(12,23,'j',0);attack(39,23,'j',1);attack(67,23,'j',0);attackVariant=side===1?'hook':'';break;
  case'kick':attack(18,34,'k',1);break;
  case'hit':hit=t>=19?1-smooth((t-19)/25):0;f.stun=t>=19&&t<27?27-t:0;f.hp=t>=19?135:150;break;
  case'victory':f.victory=t>14;break;
  case'defeat':f.hp=t>18?0:150;break;
  case'idle':f.block=t>=52&&t<112;break;
 }
 f.x=start+dir*offset;f.dir=facing;
 const st=motionStyle(kind),speed=Math.abs(raw),cycle=(1.10+Math.min(1,speed/7)*.43)*st.stride;
 return{f,duration:dur,override:{speed:raw*dir,raw:raw*dir,travelDir,facing,weight,turn,stop,air,land,hit,attackSide:side,attackVariant,travel,cycle,displayYaw}};
}
export function labSoundCues(mode,kind){
 if(mode==='left'||mode==='right')return[[18,'box'],[28,'hit']];
 if(mode==='combo')return[[12,'box'],[22,'hit'],[39,'box'],[49,'hit'],[67,'box'],[77,'hit']];
 if(mode==='kick')return[[18,'kick'],[33,'heavy']];
 if(mode==='jumpKick')return[[29,'kick'],[48,'heavy']];
 if(mode==='hit')return[[19,'hit']];
 if(mode==='victory')return[[15,'win']];
 if(mode==='defeat')return[[19,'lose']];
 return [];
}
