import {T,geo,mesh,group,mat,ell,segment,ring,seeded} from './geometry.mjs';
const TAU=Math.PI*2;
export const shade=(color,k)=>new T.Color(color).multiplyScalar(k);
const V=p=>new T.Vector3(...p);
// Cross-sections [height, half-width, half-depth, optional forward offset].
// Rounded lofts give separate cheek/jaw, chest, cuff and shoe silhouettes instead
// of stacking primitive spheres. The generated geometry is cached across fighters.
export function loft(parent,material,name,sections,radial=24){
 const g=geo('sculpt:'+name,()=>{
  const pos=[],uv=[],idx=[];
  for(let j=0;j<sections.length;j++){const [y,w,d,z=0]=sections[j];
   for(let i=0;i<=radial;i++){const a=i/radial*TAU;pos.push(Math.sin(a)*w,y,Math.cos(a)*d+z);uv.push(i/radial,j/(sections.length-1));}
  }
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<radial;i++){const a=j*(radial+1)+i,b=a+radial+1;idx.push(a,a+1,b,a+1,b+1,b);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
 });
 return mesh(parent,g,material);
}
// An actual tapered 3D lock/seam swept along a curved centreline. Flat hair
// locks are sculpted into the hair direction, rather than helmet-shaped blobs.
export function strand(parent,material,name,points,radii,oval=.69,steps=12,sides=8){
 const g=geo('strand:'+name,()=>{
  const curve=new T.CatmullRomCurve3(points.map(V)),frames=curve.computeFrenetFrames(steps,false),pos=[],uv=[],ind=[];
  for(let j=0;j<=steps;j++){const t=j/steps,p=curve.getPointAt(t),f=t*(radii.length-1),i=Math.min(radii.length-2,Math.floor(f)),r=T.MathUtils.lerp(radii[i],radii[i+1],f-i);
   for(let k=0;k<=sides;k++){const a=k/sides*TAU,n=frames.normals[j],b=frames.binormals[j];const q=p.clone().addScaledVector(n,Math.cos(a)*r).addScaledVector(b,Math.sin(a)*r*oval);pos.push(q.x,q.y,q.z);uv.push(k/sides,t);}
  }
  for(let j=0;j<steps;j++)for(let k=0;k<sides;k++){const a=j*(sides+1)+k,b=a+sides+1;ind.push(a,a+1,b,a+1,b+1,b);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();return g;
 });
 return mesh(parent,g,material);
}
export function line(parent,material,name,points,r=.009){return strand(parent,material,name,points,[r,r,r],1,8,6);}
const headSections=d=>d.kind==='lorenzo'?[
 // Lorenzo: soft diamond silhouette, widest at the cheekbones rather than the jaw.
 [-.402,.001,.001,-.018],[-.385,.145,.15,.014],[-.32,.27,.235,.028],[-.23,.365,.305,.018],[-.12,.445,.333,.008],
 [.015,.45,.341,0],[.13,.414,.334,-.008],[.26,.37,.319,-.019],[.36,.30,.265,-.028],[.43,.175,.155,-.033],[.455,.001,.001,-.035]
]:[
 [-.402,.001,.001,-.018],[-.385,.16*d.jaw,.15,.014],[-.32,.285*d.jaw,.235,.028],[-.23,.365*d.jaw,.305,.018],[-.12,.417,.333,.008],
 [.015,.43,.341,0],[.13,.426,.334,-.008],[.26,.397,.319,-.019],[.36,.31,.265,-.028],[.43,.18,.155,-.033],[.455,.001,.001,-.035]
];
function scalp(parent,d,hair,patch=false){
 const style=d.hairStyle,head=headSections(d);
 const [lift,pad]=style==='buzz'?[.011,.008]:style==='crop'?[.028,.014]:style==='sidepart'?[.047,.020]:style==='afro'||style==='curls'?[.046,.025]:[.035,.019];
 function at(y){let k=1;while(k<head.length-1&&head[k][0]<y)k++;const a=head[k-1],b=head[k],t=T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1);return [T.MathUtils.lerp(a[1],b[1],t),T.MathUtils.lerp(a[2],b[2],t),T.MathUtils.lerp(a[3]||0,b[3]||0,t)];}
 // The scalp is derived from exactly the same cross-sections as the head,
 // with an outward clearance: no intersections or exposed skin patches.
 return mesh(parent,geo('scalp3:'+d.kind+':'+patch,()=>{
  const n=48,rows=20,pos=[],uv=[],ind=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
   const a=i/n*TAU,f=Math.cos(a),front=Math.max(0,f)**2;
   const texture=style==='buzz'?.004*Math.sin(a*8):style==='crop'?(.034*Math.sin(a*19)+.021*Math.sin(a*11+.8)):style==='sidepart'?(.039*Math.sin(a*2+.65)+.027*Math.sin(a*8+.4)):style==='fringe'?(-.038+.015*Math.sin(a*18)):style==='curls'?.027*Math.sin(a*11):.025*Math.sin(a*3+.5);
   const lineY=(style==='sidepart'?.132:style==='fringe'?.100:.104)+.146*f+(style==='sidepart'?.028*Math.sin(a*2):.013*Math.sin(a*4))+front*texture;
   const q=j/rows*(patch?.67:1),baseY=.455-(.455-lineY)*q;
   const [w,z,centre]=at(baseY),out=pad*Math.sin(q*Math.PI*.5)+(patch?.014*Math.sin(q*Math.PI*.5):0),r=1+.009*Math.sin(a*9+j*.83)*Math.sin(q*Math.PI);
   pos.push(Math.sin(a)*(w+out)*r,baseY+lift*(1-q*.78)+(patch?.011:0),Math.cos(a)*(z+out)*r+centre);
   uv.push(i/n,j/rows);
   if(j<rows&&i<n){const k=j*(n+1)+i;ind.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();return g;
 }),hair);
}
export function hairFor(head,d){
 const style=d.hairStyle;if(style==='bald')return;
 const base=mat(d.hair,d.style==='gold'?.45:.88,d.style==='gold'?.65:0);
 const light=mat(new T.Color(d.hair).lerp(new T.Color(style==='silver'||style==='salt'?0xe3e7e7:0xb79775),style==='crop'?.025:style==='afro'?.025:style==='curls'?.075:style==='sidepart'?.095:.10),.84,d.style==='gold'?.55:0);
 const dark=mat(shade(d.hair,.77),.91,d.style==='gold'?.6:0);
 const id=d.kind;const lock=(i,pts,r,oval=.65,m=base)=>strand(head,m,id+':hair:'+i,pts,r,oval);
 if(style==='balding'){
  for(const s of [-1,1]){lock('side'+s,[[s*.31,.32,-.16],[s*.421,.19,-.08],[s*.435,.02,.025],[s*.411,-.07,.058]],[.012,.086,.069,.003],.74,dark);
   lock('temple'+s,[[s*.30,.32,.12],[s*.379,.23,.20],[s*.41,.10,.18]],[.005,.061,.008],.67,base);}
  lock('back',[[ -.30,.20,-.22],[-.16,.18,-.32],[.16,.18,-.32],[.30,.20,-.22]],[.014,.061,.061,.014],.63);
  lock('sparse',[[-.068,.45,-.043],[0,.47,-.035],[.065,.455,-.058]],[.005,.018,.004],.45,light);return;
 }
 scalp(head,d,base);
 if(style==='buzz')return;
 if(style==='crop'){
  for(let i=0;i<7;i++){const x=-.30+i*.10;lock(i,[[x*.75-.025,.443-Math.abs(x)*.20,.06],[x,.411-Math.abs(x)*.28,.205],[x+.024,.27+Math.abs(x)*.15,.301]],[.004,.034,.003],.48,i%3===0?light:base);}return;
 }
 if(style==='curls'||style==='afro'||style==='quiff'){
  const rng=seeded(style==='afro'?72:style==='quiff'?63:97),rows=style==='afro'?4:3;
  // Layer curls around the full head, including the rear and temples.
  for(let row=0;row<rows;row++){const p=.28+row*.29,n=row===0?6:row===1?10:14;
   for(let i=0;i<n;i++){const a=(i+(row%2)*.5)/n*TAU,sz=(style==='afro'?.108:style==='quiff'?.092:.112)*(.83+rng()*.31),x=Math.sin(a)*Math.sin(p)*.403,z=Math.cos(a)*Math.sin(p)*.358-.018,y=.115+Math.cos(p)*(style==='quiff'?.40:.43);
    const curl=ell(head,(i+row)%4===0?light:(i+row)%7===0?dark:base,x,y,z,sz,sz*(style==='quiff'?1.36:.92+rng()*.25),sz*.94);curl.rotation.z=.5*(rng()-.5);
    if(style==='curls'&&i%3===0)lock('curl'+row+'-'+i,[[x-sz*.55,y,z+sz*.72],[x,y+sz*.53,z+sz*.88],[x+sz*.52,y+sz*.15,z+sz*.77],[x+sz*.18,y-sz*.4,z+sz*.78]],[.006,.026,.023,.002],.81,light);
   }
  }
  if(style!=='afro')for(let i=0;i<5;i++){const x=-.29+i*.14;lock('front'+i,[[x-.04,.445,.20],[x+.02,.403,.32],[x-.025,.274+Math.abs(x)*.17,.312]],[.005,.069,.004],.77,i%2?base:light);}return;
 }
 if(style==='sidepart'){
  // All the longer locks sweep from a right-hand part toward the left.
  // Irregular curved ends stop above the eyebrow, leaving the face open.
  for(let i=0;i<6;i++){const k=i/5;
   lock('sweep'+i,[[.20-k*.025,.433-k*.008,-.15+k*.05],[.10-k*.055,.491-k*.009,.01+k*.038],[-.10-k*.048,.455-k*.037,.20+k*.024],[-.22-k*.025,.337-k*.017,.307],[-.27+k*.012,.238+k*.011,.285]],[.003,.070,.071,.055,.003],.56,i%3===0?light:base);
  }
  for(let i=0;i<3;i++)lock('short'+i,[[.21,.413,-.11+i*.073],[.335,.348,.03+i*.051],[.403,.215,.10+i*.043]],[.003,.044,.003],.62,i===1?light:base);
  lock('fringe-tip',[[.07,.389,.274],[-.095,.349,.369],[-.214,.271,.348],[-.28,.224,.280]],[.006,.058,.048,.002],.59,base);
  return;
 }
 if(style==='fringe'){
  for(let i=0;i<8;i++){const x=-.31+i*.086,t=Math.abs(x);
   lock(i,[[x*.74,.46-t*.06,-.09],[x*.91,.459-t*.14,.122],[x,.355-t*.08,.305],[x+.018,.225+t*.11+(i%3)*.009,.305]],[.003,.044,.049,.003],.52,i%3===0?light:base);
  }return;
 }
 if(style==='greyCrown'){
  const silver=mat(0xaaa9a2,.89),shine=mat(0xc1c0b9,.85);
  scalp(head,d,silver,true);
  for(let i=0;i<7;i++){const x=-.24+i*.08;lock(i,[[x*.70,.47-Math.abs(x)*.22,-.13],[x,.463-Math.abs(x)*.18,.025],[x,.408-Math.abs(x)*.1,.199]],[.003,.029,.003],.55,i%3===0?shine:silver);}return;
 }
 // Timo's light-brown sweep, Basile's short textured part, Michelus' silver and
 // Meienberger's salt-and-pepper crop have much shorter, overlapping locks.
 const part=style==='part'?-.02:style==='timo'?-.04:style==='salt'?-.18:-.16;
 for(let i=0;i<8;i++){const x=-.31+i*.088,side=x<part?-1:1,k=Math.abs(x);
  lock(i,[[part+(x-part)*.20,.451,-.14],[part+(x-part)*.66,.475-k*.12,.015],[x,.411-k*.16,.227],[x+side*.028,.263+k*.13,.302]],[.003,style==='timo'?.057:.041,.043,.003],.48,i%3===0?light:base);
 }
}
function beardFor(head,d){
 if(!d.beard)return;
 const long=d.beard==='longBrown',c=long?0x3a2922:d.beard==='salt'?0x777b79:0xaeb4b3;
 const base=mat(c,.94),hi=mat(long?0x5e4338:d.beard==='salt'?0xa4a7a4:0xd2d5d2,.88);
 const sections=long?[[-1.04,.006,.008,.40],[-.95,.13,.075,.40],[-.72,.25,.13,.36],[-.43,.32,.16,.29],[-.22,.34,.129,.206],[-.12,.29,.04,.252],[-.105,.001,.001,.25]]:
 [[-.455,.005,.006,.13],[-.426,.17,.075,.19],[-.36,.29,.105,.22],[-.24,.32,.095,.218],[-.14,.255,.039,.245],[-.12,.001,.001,.26]];
 loft(head,base,d.kind+':beard',sections);
 for(const s of [-1,1])strand(head,base,d.kind+':mustache'+s,[[0,-.13,.405],[s*.13,-.142,.375],[s*.24,-.165,.292]],[.008,.062,.004],.67);
 for(let i=0;i<7;i++){const x=(i-3)*.074;if(long)line(head,hi,d.kind+':beard-line'+i,[[x,-.25,.365],[x-.022,-.49,.438],[x*.8+.02,-.72,.474],[x*.42,-.91+Math.abs(i-3)*.035,.459]],.008);else line(head,hi,d.kind+':beard-line'+i,[[x,-.245,.31],[x*.85,-.335,.293],[x*.4,-.40,.267]],.006);}
}
export function makeFace(parent,d,skin,golden){
 const head=group(parent);head.scale.set(d.face,d.headY,1);
 loft(head,skin,d.kind+':face',headSections(d),32);
 const browMat=mat(golden?0x9b6500:d.beard==='silver'?0x68605b:d.hair,.86),irisMat=mat(d.eyes,.63),white=mat(golden?0xfff0a0:0xf3eae0,.64),pupil=mat(golden?0x855415:0x211d20,.52);
 const pin=mat(golden?0xfff8cf:0xfff8ee,.48),lip=mat(golden?0xa47722:0x854d4a,.87),inner=mat(shade(d.skin,.76),.87);
 const lids=[],brows=[],eyes=[];
 for(const s of [-1,1]){
  const ear=ell(head,skin,s*.421,-.034,-.019,.083,.135,.081);ear.rotation.z=-s*.16;
  ell(head,inner,s*.455,-.033,.03,.038,.076,.024);
  // The small eyes from the illustrations sit on curved cheekbones.
  const x=s*.161,z=.323,open=d.eyeOpen;
  const eye=group(head,x,.015,z);eye.rotation.y=s*.15;
  ell(eye,white,0,0,0,.085,.043*open,.034);
  ell(eye,irisMat,.009,0,.026,.038,.045*open,.015);
  ell(eye,pupil,.010,0,.039,.021,.033*open,.008);
  ell(eye,pin,.021,.014*open,.045,.009,.011*open,.004);
  const lid=ell(eye,skin,0,.003,.043,.087,.001,.017);lid.userData.animated=true;lids.push(lid);eyes.push(eye);
  const brow=group(head,x,.102,.323);
  strand(brow,browMat,d.kind+':brow'+s,[[-.095,-.016,0],[0,.015,.012],[.095,-.001,-.002]],[.004,.025,.005],.62,8);
  brow.rotation.z=s*.11;brows.push(brow);
 }
 // Nose bridge, rounded tip and alae give the face depth in profile.
 ell(head,skin,0,-.053,.346,.052,.106,.066);
 ell(head,skin,0,-.109,.393,.062,.035,.04);
 for(const s of [-1,1])ell(head,skin,s*.041,-.116,.365,.035,.029,.037);
 const mouth=group(head,0,-.226,.303);
 const smile=strand(mouth,lip,d.kind+':mouth',[[-.104,.004,-.006],[-.047,-.018,.011],[.039,-.018,.014],[.108,.01,-.006]],[.003,.017,.017,.003],.64,10);
 smile.userData.animated=true;
 const lower=ell(mouth,mat(golden?0xffe36b:new T.Color(d.skin).lerp(new T.Color(0xd48473),.42),.81),0,-.031,.013,.068,.013,.016);
 lower.userData.animated=true;
 const cheeks=[];let puffMouth=null;
 if(d.kind==='backu'||golden){
  for(const s of [-1,1]){
   const cheek=group(head,s*.235,-.16,.216);
   ell(cheek,skin,0,0,0,.155,.125,.102);
   const blush=ell(cheek,mat(golden?0xe6af2e:0xd38d83,.86),s*.024,.01,.088,.072,.036,.018);blush.rotation.y=s*.28;
   cheek.visible=false;cheeks.push(cheek);
   const idleBlush=ell(head,mat(golden?0xe6af2e:0xd38d83,.86),s*.259,-.118,.261,.088,.037,.025);idleBlush.rotation.y=s*.33;
  }
  puffMouth=group(mouth,0,-.008,.024);
  const lipRing=ring(puffMouth,lip,0,0,0,.062,.19);lipRing.scale.y=.048;
  ell(puffMouth,mat(golden?0x7f5211:0x42262a),0,0,0,.051,.037,.018);puffMouth.visible=false;
 }
 if(d.freckles)for(let i=0;i<10;i++){const s=i<5?-1:1,k=i%5;ell(head,mat(0xb87961,.89),s*(.16+k*.037),-.115-(k%2)*.039,.31-k*.011,.009,.009,.007);}
 hairFor(head,d);beardFor(head,d);
 let glasses=null;
 if(d.glasses){
  glasses=group(head);const rim=mat(d.glassesColor,.43,.25);
  for(const s of [-1,1]){
   const x=s*.166,z=.398;
   if(d.glasses==='square'){
    // Rounded rectangular frames, with individually closed perimeter curves.
    line(glasses,rim,d.kind+':rim'+s,[[x-.125,.087,z],[x+.114,.087,z],[x+.127,.065,z],[x+.127,-.052,z],[x+.108,-.068,z],[x-.108,-.068,z],[x-.125,-.052,z],[x-.125,.065,z],[x-.125,.087,z]],.016);
   }else{const r=ring(glasses,rim,x,.013,z,.139,.075);r.scale.y=.128;}
   line(glasses,rim,d.kind+':temple'+s,[[s*.305,.037,z],[s*.405,.045,.27],[s*.458,.041,.065],[s*.445,.005,-.02]],.014);
  }
  // One short bridge; no lines running through either lens.
  line(glasses,rim,d.kind+':bridge',[[-.031,.036,.40],[0,.055,.415],[.031,.036,.40]],.014);
 }
 return {head,lids,brows,eyes,mouth,smile,lower,glasses,cheeks,puffMouth};
}

// Merge only fixed meshes inside the same articulated joint. The joint itself
// remains independently animated; blink lids and any explicitly animated
// meshes stay separate. Geometry is cached across combat and preview instances.
export function batchStatic(root,key){
 function visit(parent,path){
  const children=[...parent.children];
  for(let i=0;i<children.length;i++)if(!children[i].isMesh)visit(children[i],path+'.'+i);
  const buckets=new Map();
  for(const o of children){
   if(!o.isMesh||o.userData.animated||Array.isArray(o.material)||!o.geometry.attributes.normal||!o.geometry.attributes.uv)continue;
   const list=buckets.get(o.material)||[];list.push(o);buckets.set(o.material,list);
  }
  let n=0;
  for(const [material,items] of buckets){
   const batch=n++;if(items.length<2)continue;
   const geometry=geo('rig-batch:'+key+':'+path+':'+batch,()=>{
    const positions=[],normals=[],uv=[],indices=[],point=new T.Vector3(),normal=new T.Vector3(),normalMatrix=new T.Matrix3();
    let offset=0;
    for(const o of items){
     const g=o.geometry,attributes=g.attributes;o.updateMatrix();normalMatrix.getNormalMatrix(o.matrix);
     for(let i=0;i<attributes.position.count;i++){
      point.fromBufferAttribute(attributes.position,i).applyMatrix4(o.matrix);positions.push(point.x,point.y,point.z);
      normal.fromBufferAttribute(attributes.normal,i).applyMatrix3(normalMatrix).normalize();normals.push(normal.x,normal.y,normal.z);
      uv.push(attributes.uv.getX(i),attributes.uv.getY(i));
     }
     if(g.index)for(let i=0;i<g.index.count;i++)indices.push(offset+g.index.getX(i));else for(let i=0;i<attributes.position.count;i++)indices.push(offset+i);
     offset+=attributes.position.count;
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);return g;
   });
   for(const o of items)parent.remove(o);mesh(parent,geometry,material);
  }
 }
 visit(root,'body');
}
