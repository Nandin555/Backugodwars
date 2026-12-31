import { T,clamp } from './geometry.mjs';
export const UNIT=64;
export const TILT=.34, COS=Math.cos(TILT);
export function worldPoint(x,y,width,ground){
 return {x:(x-width/2)/UNIT,y:(ground-y)/(UNIT*COS)};
}
export class BattleCamera{
 constructor(){this.camera=new T.OrthographicCamera(-8,8,4,-4,.1,120);this.x=null;this.y=null;this.zoom=1;}
 reset(){this.x=null;this.y=null;this.zoom=1;}
 update(frame){
  const {width:w,height:h}=frame,alive=frame.fighters.filter(f=>f.hp>0&&Number.isFinite(f.x));
  let min=w*.5,max=w*.5;
  if(alive.length){min=Math.min(...alive.map(f=>f.x));max=Math.max(...alive.map(f=>f.x));}
  for(const item of [...frame.hearts,...frame.areas])if(Number.isFinite(item.x)){min=Math.min(min,item.x);max=Math.max(max,item.x);}
  const extent=max-min,margin=Math.min(175,w*.23);
  let z=frame.reducedMotion?1:clamp(w/Math.max(1,extent+margin*2),1,1.14);
  if(alive.some(f=>f.kind==='sahur'||f.kind==='hagrid'||frame.ground-f.y>110))z=1;
  // Lab close-up is explicitly opt-in; normal match camera remains stable.
  if(frame.labClose&&frame.marker)z=frame.marker.kind==='hagrid'||frame.marker.kind==='sahur'?1.25:1.55;
  const targetX=clamp(frame.labClose&&frame.marker?frame.marker.x:(min+max)*.5,w/(2*z),w-w/(2*z)),targetY=frame.labClose&&frame.marker?clamp(frame.ground-((frame.marker.kind==='hagrid'||frame.marker.kind==='sahur')?160:115),h/(2*z),h-h/(2*z)):h*.5;
  if(this.x==null){this.x=w*.5;this.y=h*.5;}
  const t=frame.labScrub?1:1-Math.exp(-Math.min(frame.dt||16.67,80)*.007);
  this.zoom+=(z-this.zoom)*t;this.x+=(targetX-this.x)*t;this.y+=(targetY-this.y)*t;
  const cam=this.camera;cam.left=-w/(2*UNIT);cam.right=w/(2*UNIT);cam.top=h/(2*UNIT);cam.bottom=-h/(2*UNIT);cam.zoom=this.zoom;
  const center=worldPoint(this.x,this.y,w,frame.ground),distance=23;
  cam.position.set(center.x,center.y+Math.sin(TILT)*distance,Math.cos(TILT)*distance);
  cam.lookAt(center.x,center.y,0);cam.updateMatrixWorld(true);cam.updateProjectionMatrix();
  return{x:this.x,y:this.y,zoom:this.zoom};
 }
}
