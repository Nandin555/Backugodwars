import {T,mesh,geo,mat,group,ell,box,cyl,ring,capsule,lathe,glow} from './geometry.mjs';
import {CHARACTERS} from './character-designs.mjs';
import {loft,strand,line,makeFace,shade,batchStatic} from './character-sculpt.mjs';
export {CHARACTERS};

const gold=mat(0xf2bd3d,.29,.76),goldLight=mat(0xffe08a,.23,.72),goldDark=mat(0xba7b21,.33,.72);
const sole=mat(0x121821,.88),metal=mat(0xb7c3ca,.4,.6);
const profiles={
 ordinary:[[0,.78,.82],[.09,.87,.91],[.24,.88,.91],[.50,.93,.96],[.74,1,1],[.88,.88,.92],[.98,.55,.75],[1,.29,.55]],
 puffer:[[0,.83,.82],[.055,.90,.91],[.10,.93,.97],[.185,.96,1],[.23,.93,.91],[.29,.99,1.02],[.385,1.02,1.04],[.43,.98,.95],[.49,1.03,1.05],[.585,1.055,1.06],[.63,1.02,.97],[.69,1.055,1.06],[.79,1.02,1.02],[.85,.94,.92],[.94,.72,.78],[1,.30,.55]],
 boss:[[0,.61,.78],[.13,.70,.86],[.34,.79,.93],[.59,.94,1],[.77,1.04,1.04],[.89,.90,.92],[.98,.53,.75],[1,.28,.55]],
 wood:[[0,.83,.95],[.04,.98,1],[.18,.98,1],[.47,.96,.98],[.74,.94,.95],[.95,.9,.94],[1,.76,.84]]
};
function sectionAt(profile,t){const x=Math.min(1,Math.max(0,t));let i=1;while(i<profile.length-1&&profile[i][0]<x)i++;const a=profile[i-1],b=profile[i],q=(x-a[0])/(b[0]-a[0]);return [T.MathUtils.lerp(a[1],b[1],q),T.MathUtils.lerp(a[2],b[2],q)];}
function torsoSurface(spec,y,xFraction=0,offset=.01){const [w,z]=sectionAt(spec.profile,y);return [xFraction*w*spec.w,y*spec.h,z*spec.depth*Math.sqrt(Math.max(.025,1-xFraction*xFraction))+offset];}
function garmentSeam(parent,material,d,spec,name,pairs,r=.012){return line(parent,material,d.kind+':'+name,pairs.map(p=>torsoSurface(spec,p[0],p[1],p[2]??.013)),r);}
// Fitted inner layers and lapels follow the curved front of the chest.
function panel(parent,m,d,spec,name,rows,offset=.013){
 const g=geo('panel:'+d.kind+':'+name,()=>{
  const p=[],uv=[],ix=[],n=16,dense=[];
  for(let j=0;j<rows.length-1;j++){const [a,l,r]=rows[j],[b,ll,rr]=rows[j+1];
   const points=[a,...spec.profile.map(x=>x[0]).filter(x=>x>a&&x<b),...Array.from({length:Math.ceil((b-a)*24)},(_,i)=>a+(b-a)*(i+1)/(Math.ceil((b-a)*24)+1))].sort((x,y)=>x-y);
   for(const t of new Set(points)){const f=(t-a)/(b-a);dense.push([t,T.MathUtils.lerp(l,ll,f),T.MathUtils.lerp(r,rr,f)]);}
  }dense.push(rows.at(-1));
  for(let j=0;j<dense.length;j++){const [t,l,r]=dense[j];for(let i=0;i<=n;i++){p.push(...torsoSurface(spec,t,T.MathUtils.lerp(l,r,i/n),offset));uv.push(i/n,j/(dense.length-1));}}
  for(let j=0;j<dense.length-1;j++)for(let i=0;i<n;i++){let a=j*(n+1)+i,b=a+n+1;ix.push(a,a+1,b,a+1,b+1,b);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();return geo;
 });
 return mesh(parent,g,m);
}
function zip(parent,d,spec,trim,end=.94,start=.065){
 garmentSeam(parent,trim,d,spec,'zip',[[start,0],[.25,0],[.52,0],[.76,0],[end,0]],.012);
 const p=torsoSurface(spec,Math.min(.80,end-.06),0,.029);
 const pull=box(parent,metal,...p,.034,.064,.017);pull.rotation.z=-.11;
}
function pockets(parent,d,spec,m){
 for(const s of [-1,1])garmentSeam(parent,m,d,spec,'pocket'+s,[[.28,s*.43],[.30,s*.53],[.32,s*.73]],.014);
}
function hood(parent,d,spec,cloth,trim){
 const y=spec.h*.89;
 ell(parent,mat(shade(d.trim,.68),.89),0,y,-spec.depth*.70,.32,.17,.18);
 const outer=strand(parent,cloth,d.kind+':hood',[[-.238,y+.07,-.04],[-.28,y+.045,-.21],[0,y-.027,-.39],[.28,y+.045,-.21],[.238,y+.07,-.04]],[.035,.092,.115,.092,.035],.81,16);outer.scale.x=spec.w/.42;
 for(const s of [-1,1])garmentSeam(parent,trim,d,spec,'drawstring'+s,[[.89,s*.22],[.74,s*.16],[.59,s*.22]],.011);
}
function backpack(parent,d,spec){
 const pack=group(parent,0,spec.h*.17,-spec.depth*.88),dark=mat(0x141d2b,.87,0,0,'fabric'),padded=mat(0x26384c,.85,0,0,'fabric');
 loft(pack,dark,d.kind+':backpack',[[0,.19,.10,-.045],[.035,.27,.17,-.065],[.16,.31,.20,-.08],[spec.h*.53,.30,.20,-.08],[spec.h*.69,.22,.135,-.061],[spec.h*.73,.07,.06,-.02],[spec.h*.75,.001,.001,0]]);
 ell(pack,padded,0,spec.h*.21,-.24,.225,.158,.078);
 line(pack,mat(0x6d7d8d),d.kind+':backpack-seam',[[-.22,.22,-.235],[-.15,.29,-.31],[.15,.29,-.31],[.22,.22,-.235]],.01);
 for(const s of [-1,1]){
  const x=s*spec.w*.66;
  strand(parent,padded,d.kind+':pack-strap'+s,[[x,spec.h*.29,-spec.depth*.92],[x,spec.h*.78,-spec.depth*.75],[x,spec.h*.94,0],[x*.91,spec.h*.82,spec.depth*.71],[x*.91,spec.h*.22,spec.depth*.78]],[.032,.052,.055,.055,.032],.49,16);
  const p=torsoSurface(spec,.39,s*.61,.047);box(parent,metal,...p,.052,.058,.023);
 }
}
function crossbody(parent,d,spec){
 const bag=group(parent,spec.w*.47,spec.h*.20,spec.depth*.83);bag.rotation.z=.13;
 const m=mat(0x303b4c,.83,0,0,'fabric'),edge=mat(0x8995a6,.77);
 loft(bag,m,d.kind+':satchel',[[0,.006,.006,0],[.018,.16,.06,.02],[.05,.18,.075,.025],[.22,.18,.075,.025],[.26,.15,.055,.018],[.279,.006,.003,0]]);
 line(bag,edge,d.kind+':satchel-flap',[[-.142,.19,.09],[0,.18,.107],[.142,.19,.09]],.008);
 box(bag,edge,0,.15,.103,.08,.055,.013);box(bag,m,0,.151,.111,.054,.033,.012);
 const strap=mat(0x10151d,.91,0,0,'fabric');
 const front=[[.91,-.66,.025],[.72,-.46,.035],[.53,-.10,.04],[.33,.29,.05],[.25,.58,.05]];
 strand(parent,strap,d.kind+':satchel-strap',front.map(p=>torsoSurface(spec,p[0],p[1],p[2])),[.026,.04,.04,.04,.026],.43,16);
 strand(parent,strap,d.kind+':satchel-strapback',[[-spec.w*.62,spec.h*.95,0],[-spec.w*.57,spec.h*.79,-spec.depth*.78],[-.035,spec.h*.58,-spec.depth], [spec.w*.5,spec.h*.28,-spec.depth*.85],[spec.w*.64,spec.h*.25,0]],[.024,.04,.04,.04,.024],.53,16);
}
function outfit(parent,d,spec,cloth,trim){
 const golden=d.style==='gold',wood=d.style==='wood',accent=mat(d.accent,.83),dark=mat(shade(d.coat,.61),.94);
 const torso=loft(parent,cloth,d.kind+':torso',[[0,.001,.001],[...profilesFor(spec,0) ],...spec.profile.slice(1).map(p=>[p[0]*spec.h,p[1]*spec.w,p[2]*spec.depth]),[spec.h+.005,.001,.001]]);
 if(wood){
  for(let i=0;i<7;i++){const x=(i-3)*.23;garmentSeam(parent,i%2?dark:trim,d,spec,'grain'+i,[[.035,x],[.29,x+.08],[.48,x-.025],[.71,x+.05],[.97,x-.05]],i%2?.007:.009);}
  return{torso};
 }
 if(golden){
  for(const s of [-1,1]){
   const p=torsoSurface(spec,.67,s*.32,0);ell(parent,gold,...p,.184,.128,.058).rotation.z=-s*.10;
   for(let i=0;i<3;i++){const p=torsoSurface(spec,.46-i*.126,s*.24,.005);ell(parent,gold,...p,.094,.066,.029);}
  }
  garmentSeam(parent,goldDark,d,spec,'gold-center',[[.16,0],[.38,0],[.55,0],[.77,0]],.007);
  return{torso};
 }
 if(d.style==='hoodie'||d.style==='layeredHoodie'){
  if(d.style==='layeredHoodie'){
   panel(parent,trim,d,spec,'hoodie-insert',[[.07,-.42,.42],[.27,-.57,.57],[.54,-.54,.54],[.75,-.50,.50],[.91,-.55,.55]],.021);
   for(const s of [-1,1])garmentSeam(parent,dark,d,spec,'jacket-edge'+s,[[.08,s*.45],[.42,s*.52],[.75,s*.50],[.91,s*.58]],.018);
   garmentSeam(parent,dark,d,spec,'hoodie-zip',[[.075,0],[.36,0],[.59,0],[.75,0]],.024);
   garmentSeam(parent,accent,d,spec,'hoodie-v',[[.91,-.53],[.76,0],[.91,.53]],.014);
  }else{
   panel(parent,mat(0x707780,.87),d,spec,'kangaroo',[[.10,-.61,.61],[.16,-.69,.69],[.29,-.52,.52]],.022);
   for(const s of [-1,1])garmentSeam(parent,accent,d,spec,'kangaroo-opening'+s,[[.15,s*.62],[.22,s*.52],[.30,s*.40]],.010);
  }
  hood(parent,d,spec,trim,accent);
 }else if(d.style==='blazer'||d.style==='lightBoss'||d.style==='darkBoss'||d.style==='veteran'){
  const shirt=d.style==='blazer'?mat(0xf0eee8,.87):mat(d.style==='lightBoss'?0x30343a:0x080d13,.93);
  panel(parent,shirt,d,spec,'inner-shirt',[[.055,-.24,.24],[.27,-.27,.27],[.57,-.31,.31],[.77,-.48,.48],[.96,-.51,.51]],.019);
  for(const s of [-1,1]){
   const sides=(a,b)=>s<0?[-b,-a]:[a,b];
   panel(parent,d.style==='lightBoss'?mat(0xdeddd5,.88):trim,d,spec,'lapel'+s,[[.17,...sides(.43,.63)],[.35,...sides(.33,.64)],[.60,...sides(.23,.61)],[.78,...sides(.17,.64)],[.965,...sides(.48,.74)]],.041);
   garmentSeam(parent,accent,d,spec,'lapel-edge'+s,[[.17,s*.43,.046],[.35,s*.33,.046],[.60,s*.23,.046],[.78,s*.17,.046],[.965,s*.48,.046]],.007);
   if(d.style==='blazer')for(let i=0;i<2;i++){const p=torsoSurface(spec,.23+i*.155,s*.30,.035);ell(parent,dark,...p,.022,.022,.009);}
  }
  pockets(parent,d,spec,dark);
 }else if(d.style==='footballKit'){
  const white=mat(0xf4f5fb,.85),red=mat(0xe24758,.85);
  garmentSeam(parent,white,d,spec,'collar',[[.95,-.48],[.85,0],[.95,.48]],.018);
  for(const side of [-1,1])garmentSeam(parent,red,d,spec,'kit-side'+side,[[.08,side*.9],[.46,side*.94],[.8,side*.91]],.013);
  // Geometric jersey number, no imported logo or photograph.
  for(const z of [1,-1]){
   const number=group(parent,0,spec.h*.48,z*(spec.depth+.027));number.rotation.y=z<0?Math.PI:0;
   box(number,white,-.065,0,0,.032,.20,.014);
   const zero=ring(number,white,.063,0,0,.067,.20);zero.scale.y=.103;
  }
 }else if(d.style==='tee'){
  garmentSeam(parent,trim,d,spec,'neckline',[[.95,-.47],[.86,-.23],[.83,0],[.86,.23],[.95,.47]],.019);
 }else if(d.style==='sport'){
  const normalDetails=group(parent),shirt=mat(0xf0eee8,.88),lapel=mat(0x8c6a57,.88);
  panel(normalDetails,shirt,d,spec,'hussein-shirt',[[.06,-.39,.39],[.7,-.40,.40],[.96,-.48,.48]],.02);
  for(const side of [-1,1]){const range=(a,b)=>side<0?[-b,-a]:[a,b];panel(normalDetails,lapel,d,spec,'hussein-lapel'+side,[[.06,...range(.37,.72)],[.40,...range(.26,.74)],[.75,...range(.33,.69)],[.96,...range(.38,.66)]],.026);}
  garmentSeam(normalDetails,mat(0xd4b59f),d,spec,'hussein-shirt-seam',[[.07,0],[.36,0],[.74,0]],.009);
  const sport=group(parent);panel(sport,mat(0x173d83,.85),d,spec,'boost',[[.05,-.96,.96],[.30,-.96,.96],[.60,-.96,.96],[.81,-.95,.95],[.96,-.8,.8]],.032);
  panel(sport,mat(0xe9f1ff,.88),d,spec,'boost-stripe',[[.07,-.10,.10],[.88,-.10,.10]],.043);
  for(const s of [-1,1])panel(sport,mat(0xe44755,.88),d,spec,'boost-red'+s,[[.12,s<0?-.87:.65,s<0?-.65:.87],[.83,s<0?-.87:.65,s<0?-.65:.87]],.044);
  sport.visible=false;return{torso,boostJersey:sport,normalDetails};
 }else{
  zip(parent,d,spec,trim);
  pockets(parent,d,spec,accent);
  if(d.style==='crossbodyPuffer'){
   for(let i=0;i<3;i++){const y=.23+i*.20;garmentSeam(parent,accent,d,spec,'quilt'+i,[[y,-.93],[y-.01,-.47],[y-.018,0],[y-.01,.47],[y,.93]],.011);}
  }
  if(d.style==='backpack')backpack(parent,d,spec);
  if(d.style==='crossbodyPuffer')crossbody(parent,d,spec);
 }
 return{torso};
}
function profilesFor(spec,i){const row=spec.profile[i];return [row[0]*spec.h+.002,row[1]*spec.w,row[2]*spec.depth];}
function limb(parent,m,name,r,len,depth=r,taper=.82){
 return loft(parent,m,name,[[-len-.04,.001,.001],[-len-.016,r*taper*.62,depth*taper*.62],[-len+.025,r*taper,depth*taper],[-len*.58,r*.97,depth*.96],[-len*.18,r,depth],[-.012,r*.74,depth*.74],[.037,.001,.001]],18);
}
function shoes(parent,d,b,boot,trim,golden,wood){
 if(wood){ell(parent,boot,0,-.024,.085,.11,.06,.19);return;}
 const w=.143*b;
 loft(parent,golden?goldDark:sole,d.kind+':outsole',[[-.105,.001,.001,.08],[-.091,w*.98,.207,.079],[-.055,w*1.06,.23,.085],[-.028,w,.22,.088]]);
 loft(parent,boot,d.kind+':shoe',[[-.038,w,.208,.08],[.005,w,.218,.083],[.058,w*.93,.185,.058],[.105,w*.77,.13,.015],[.134,w*.63,.084,-.013],[.144,.001,.001,-.015]]);
 const lineMat=golden?goldLight:mat(d.accent,.88);
 if(!golden)for(let i=0;i<3;i++){const z=.067+i*.039,y=.105-i*.017;line(parent,lineMat,d.kind+':lace'+i,[[-w*.48,y,z],[0,y+.015,z+.015],[w*.48,y,z]],.008);}
 line(parent,golden?goldLight:trim,d.kind+':shoe-side',[[-w*.88,.003,.11],[-w*.75,.021,.22],[0,.027,.285],[w*.75,.021,.22],[w*.88,.003,.11]],.009);
}
function dummy(){
 const root=new T.Group(),body=group(root),metal=mat(0x526c89,.42,.45),rubber=mat(0x24364a);
 cyl(body,metal,0,.075,0,.47,.15);cyl(body,metal,0,.61,0,.093,1.07);
 capsule(body,rubber,0,1.18,0,.42,1.08,.33);capsule(body,metal,0,1.2,.04,.37,.94,.31);
 box(body,mat(0x8cf2e7,.3,.3,.18),0,1.34,.32,.42,.045,.04);
 ring(body,mat(0xa7dce1,.4,.4),0,1.05,.33,.16,.05);
 return {root,body,def:CHARACTERS.trainingDummy,dummy:true};
}
// Original stylised football transformation, with independent face and outfit.
const FOOTBALL_FORM={...CHARACTERS.hussein,name:'MBAPPÉ',skin:0x8f583b,coat:0x1645a0,trim:0xf2f3f7,hair:0x161417,hairStyle:'buzz',eyes:0x35251f,style:'footballKit',face:.98,headY:1.04,jaw:1.02,eyeOpen:.72,body:1.05,pants:0x153b88,shoe:0xf2f1e9,accent:0xd5e4f9,glasses:null,leg:1};
export function createCharacter(kind,{cloneStyle=0,transformed=false}={}){
 if(kind==='trainingDummy')return dummy();
 const src=CHARACTERS[kind];if(!src)throw new Error('Unknown fighter: '+kind);
 const d=transformed&&kind==='hussein'?{...FOOTBALL_FORM,kind:'mbappeForm'}:{...src,kind};if(kind==='basileClone'&&cloneStyle===1){d.coat=0xd9e1e8;d.trim=0x8c5a38;}
 const root=new T.Group(),body=group(root),golden=d.style==='gold',wood=d.style==='wood';
 const b=d.body,el=d.leg||1,upper=wood?.43:kind==='hagrid'?.32:kind==='basile'||kind==='basileClone'?.31:.43,lower=wood?.40:kind==='hagrid'?.30:kind==='basile'||kind==='basileClone'?.30:.40;
 const hipY=upper+lower+.105;
 const torsoH=wood?1.80:kind==='hagrid'?1.01:kind==='basile'||kind==='basileClone'?.88:.91;
 const spec={h:torsoH,w:wood?.235:.414*b,depth:wood?.22:.255*b,profile:profiles[wood?'wood':d.style==='crossbodyPuffer'?'puffer':['darkBoss','lightBoss','veteran','gold'].includes(d.style)?'boss':'ordinary']};
 const pivot=group(body,0,hipY,0);
 const skin=golden?gold:mat(d.skin,.77,0,0,wood?'wood':null),cloth=golden?gold:mat(d.coat,.88,0,0,wood?'wood':'fabric'),trim=golden?goldLight:mat(d.trim,.76),pants=golden?gold:mat(d.pants,.88,0,0,wood?'wood':'fabric'),boots=golden?goldLight:mat(d.shoe,.79);
 const uniform=outfit(pivot,d,spec,cloth,trim);
 const neckY=torsoH+.055,headFactor=wood?.85:kind==='hagrid'?1.04:1;
 ell(pivot,skin,0,neckY-.025,0,wood?.098:.124,.14,.127);
 const faceAnchor=group(pivot,0,neckY+.305*headFactor,-.005);faceAnchor.scale.setScalar(headFactor);
 const face=makeFace(faceAnchor,d,skin,golden);
 const arms=[],legs=[],hands=[],sleeves=[];
 const armUpper=wood?.50:kind==='basile'||kind==='basileClone'?.34:.39,armLower=wood?.42:kind==='basile'||kind==='basileClone'?.29:.35;
 const armR=wood?.051:(kind==='hagrid'?.135:.112)*b;
 for(const s of [-1,1]){
  const shoulder=group(pivot,s*spec.w*.86,torsoH*.82,0);
  sleeves.push(ell(shoulder,wood?skin:cloth,0,-.015,0,armR*1.01,armR*1.12,armR*.98));
  sleeves.push(limb(shoulder,wood?skin:cloth,d.kind+':upper-arm',armR,armUpper,armR*.99,.81));
  const elbow=group(shoulder,0,-armUpper,0);
  const exposed=wood||golden||d.style==='tee'||d.style==='footballKit'||d.style==='basileJacket';
  ell(elbow,exposed?skin:cloth,0,0,0,armR*.80,armR*.86,armR*.79);
  sleeves.push(limb(elbow,exposed?skin:cloth,d.kind+':forearm',armR*.82,armLower,armR*.81,.71));
  if(!wood&&!golden&&!exposed)cyl(elbow,trim,0,-armLower+.054,0,armR*.67,.064);
  const hand=group(elbow,0,-armLower+.008,.012),handR=wood?.052:.101*Math.min(1.20,Math.sqrt(b));
  ell(hand,skin,0,-.037,.006,handR,handR*1.21,handR*.86);
  ell(hand,skin,-s*handR*.72,-.008,.033,handR*.46,handR*.66,handR*.53);
  // Slight knuckle relief on the fist, attached to the hand rig.
  if(!wood)for(let i=0;i<3;i++)ell(hand,skin,(i-1)*handR*.51,-handR*.40,handR*.66,handR*.31,handR*.36,handR*.22);
  arms.push([shoulder,elbow]);hands.push(hand);
  const legWidth=wood?.058:.115*el;
  const hip=group(body,s*spec.w*(wood?.48:.41),hipY,0);
  ell(hip,pants,0,-.015,0,legWidth*.84,legWidth*.87,legWidth*.84);limb(hip,pants,d.kind+':thigh',legWidth,upper,legWidth*.96,.84);
  const knee=group(hip,0,-upper,0);ell(knee,d.style==='footballKit'?skin:pants,0,0,0,legWidth*.81,legWidth*.86,legWidth*.81);
  limb(knee,d.style==='footballKit'?skin:pants,d.kind+':shin',legWidth*.84,lower,legWidth*.79,.78);
  if(d.style==='footballKit'){
   loft(knee,cloth,d.kind+':sock',[[-lower,.055,.055],[-lower+.025,legWidth*.85,legWidth*.85],[-lower*.44,legWidth*.94,legWidth*.91],[-lower*.4,legWidth*.94,legWidth*.91]]);
   cyl(knee,trim,0,-lower*.42,0,legWidth*.94,.025);
  }
  const foot=group(knee,0,-lower,0);shoes(foot,d,wood?.7:Math.sqrt(el),boots,trim,golden,wood);legs.push([hip,knee,foot]);
 }
 let bread=null,prop=null;
 if(kind==='timo'){
  bread=group(hands[1],.06,.02,.05);bread.rotation.z=-1.0;
  loft(bread,mat(0xbf7935,.91,0,0,'wood'),'baguette-crust',[[0,.001,.001],[.035,.067,.065],[.1,.103,.088],[.26,.108,.10],[.47,.097,.086],[.59,.068,.06],[.65,.001,.001]]);
  for(let i=0;i<4;i++){ell(bread,mat(0xf2c275,.91),0,.13+i*.12,.081,.082,.031,.025).rotation.z=.55;ell(bread,mat(0xffdb96,.91),0,.137+i*.12,.095,.061,.012,.012).rotation.z=.55;}
  bread.visible=false;
 }
 if(kind==='sahur'||kind==='siegenthaler'){
  // Existing stylised boss accessory from drawSahur / drawNewBoss; visual only.
  prop=group(hands[1],.012,-.03,.025);prop.rotation.z=-.35;
  const woodM=mat(kind==='sahur'?0xa96934:0x684329,.86,0,0,'wood');
  loft(prop,woodM,d.kind+':accessory',kind==='sahur'?[[-1.42,.001,.001],[-1.36,.13,.11],[-1.20,.16,.14],[-.98,.095,.09],[-.18,.055,.052],[.18,.051,.05],[.21,.001,.001]]:[[-.76,.001,.001],[-.73,.045,.043],[-.65,.058,.054],[.14,.055,.052],[.18,.001,.001]]);
  if(kind==='siegenthaler'){ell(prop,mat(0x8b887b,.92),0,.15,.01,.17,.20,.14);for(let i=0;i<2;i++)line(prop,mat(0xc2bba4,.89),d.kind+':propdetail'+i,[[-.09,.23-i*.13,.13],[0,.17-i*.08,.16],[.09,.10-i*.03,.13]],.009);}
 }
 const boostParts=uniform.boostJersey?[uniform.torso,...sleeves].map(o=>{o.userData.animated=true;return{o,original:o.material};}):null;
 // Collapse the many static sculpted surfaces into material batches, without
 // joining the animated groups or altering collision / simulation state.
 batchStatic(body,d.kind+':'+cloneStyle);
 // Normalize visual height without touching authoritative hitboxes / gameplay data.
 body.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(body);const rawHeight=bounds.max.y;
 const aura=ring(root,glow(golden?0xffce51:0x8ae7ff,.6),0,.03,0,.65,.055);aura.rotation.x=-Math.PI/2;aura.visible=golden;
 root.scale.setScalar(d.height/rawHeight);
 root.updateMatrixWorld(true);const size=new T.Box3().setFromObject(body).getSize(new T.Vector3());
 return{transformed,root,body,pivot,faceAnchor,...face,arms,legs,hands,sleeves,bread,prop,aura,def:d,boostJersey:uniform.boostJersey,normalDetails:uniform.normalDetails,boostParts,boostMaterial:boostParts?mat(0x173d83,.85,0,0,'fabric'):null,baseScale:d.height/rawHeight,previewWidth:Math.hypot(size.x,size.z),cloneStyle};
}
