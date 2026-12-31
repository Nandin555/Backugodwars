import { T,mat,mesh,geo,group,box,cyl,ell,ring,seeded } from './geometry.mjs';

export const ARENAS=Object.freeze({
 school:{name:'Schulhof',sky:0x87b8cc,fog:0x9aacad,floor:0x697c84,accent:0xc0eeee,ambient:0xbbe4fa,key:0xffe6c7,fill:0x8ad3ff},
 gym:{name:'Sporthalle',sky:0x172b40,fog:0x617d8b,floor:0xb89263,accent:0xffecc2,ambient:0xa7d7f5,key:0xffedc9,fill:0x7cb7eb},
 science:{name:'Wissenschafts-Arena',sky:0x15293e,fog:0x304c64,floor:0x344b62,accent:0x7de7f5,ambient:0x83bfe8,key:0xc5f0ff,fill:0x86f9e9},
 forest:{name:'Waldlichtung',sky:0x344a3a,fog:0x5b7664,floor:0x625846,accent:0xe2c784,ambient:0xcbe0bc,key:0xffe0b1,fill:0x9ee2bb},
 final:{name:'Finale Arena',sky:0x15172c,fog:0x303849,floor:0x383644,accent:0xad9cf7,ambient:0x9b9ee5,key:0xffce89,fill:0xb994ff},
 training:{name:'Trainingszentrum',sky:0x142632,fog:0x354c59,floor:0x34404d,accent:0x6be7d5,ambient:0xb4c4dd,key:0xffe7c4,fill:0x56d9d2},
 rooftop:{name:'Dacharena',sky:0x263957,fog:0x66708e,floor:0x53657a,accent:0x81d0ed,ambient:0xa1cffd,key:0xffcda6,fill:0x66dcfd},
 stadium:{name:'Stadion',sky:0x1a293c,fog:0x506579,floor:0x40515d,accent:0xffd087,ambient:0xa7d0fc,key:0xfff0c9,fill:0xc3e9fa}
});
export function stageFor({level,training,duel,stageChoice}){
 if(training)return ARENAS[stageChoice]&&stageChoice!=='final'?stageChoice:'training';
 if(duel)return 'rooftop';
 return ['school','gym','science','forest','final'][Math.max(0,Math.min(4,(level||1)-1))];
}
const basic=c=>mat(c,.35,0,.65);
const lamp=mat(0xc8edf9,.39,.05,.32),metal=mat(0x314455,.55,.28),dark=mat(0x152030);
function instancedBoxes(parent,material,entries){
 const inst=new T.InstancedMesh(geo('box',()=>new T.BoxGeometry()),material,entries.length),o=new T.Object3D();
 entries.forEach(([x,y,z,sx,sy,sz,ry=0],i)=>{o.position.set(x,y,z);o.rotation.set(0,ry,0);o.scale.set(sx,sy,sz);o.updateMatrix();inst.setMatrixAt(i,o.matrix);});
 inst.receiveShadow=true;parent.add(inst);return inst;
}
function floor(g,d,width,key){
 const w=Math.max(32,width+12);
 const floorMat=mat(d.floor,.78,.08,0,'stone');box(g,floorMat,0,-.16,0,w,.3,32);
 // A defined fighting lane with subtle seams, no false collision obstacles.
 box(g,mat(new T.Color(d.floor).lerp(new T.Color(0x878b83),.15),.71,.08,0,'stone'),0,-.003,0,w,.035,3.4);
 const seams=[],tiles=[];
 for(let x=-w/2;x<w/2;x+=1.5){seams.push([x,.022,0,.022,.015,3.4]);for(let z=-7;z<=6;z+=2)if(Math.abs(z)>2)tiles.push([x,-.012,z,1.45,.025,1.94]);}
 instancedBoxes(g,mat(new T.Color(d.floor).multiplyScalar(.73)),seams);
 instancedBoxes(g,mat(new T.Color(d.floor).multiplyScalar(1.07)),tiles);
 if(['gym','stadium','training'].includes(key)){
  const center=ring(g,mat(d.accent,.65,.08),0,.026,0,2.05,.013);center.rotation.x=-Math.PI/2;
  box(g,mat(d.accent),0,.028,0,.025,.018,3.30);
 }
 for(const z of [-1.73,1.73])box(g,mat(d.accent,.55,.1,.07),0,.024,z,w,.027,.045);
}
function gym(g,w,d,tech=false){
 const width=w+12,wall=mat(tech?0x243d54:0x486475,.85),glass=mat(tech?0x40768d:0x9dbfc7,.45,.24,.08);
 box(g,wall,0,3.65,-8,width,7.3,.42);
 const windowEntries=[],frames=[],lockers=[],handles=[];
 for(let x=-width/2+1;x<width/2;x+=2.20){
  windowEntries.push([x,4.85,-7.73,1.78,3.00,.08]);
  for(let i=0;i<3;i++)frames.push([x-.80+i*.80,4.85,-7.65,.055,3,.09]);
  for(let i=0;i<2;i++)frames.push([x,3.65+i*2.4,-7.64,1.78,.065,.1]);
  if(tech){box(g,metal,x,1.1,-6.95,1.40,1.7,.75);box(g,mat(0x84d9e5,.4,.15,.3),x,1.62,-6.55,1.03,.42,.035);box(g,dark,x,1.06,-6.53,.94,.055,.05);}
  else for(let i=0;i<3;i++){lockers.push([x-.65+i*.64,1.18,-7.3,.56,2.20,.73]);handles.push([x-.50+i*.64,1.21,-6.92,.035,.17,.035]);}
 }
 instancedBoxes(g,glass,windowEntries);instancedBoxes(g,metal,frames);
 if(lockers.length){instancedBoxes(g,mat(0x536c79,.63,.12),lockers);instancedBoxes(g,mat(0xe0e4d6,.35,.4),handles);}
 for(let x=-width/2+2;x<width/2;x+=5){box(g,metal,x,7.01,-4,.12,.27,8);box(g,lamp,x,6.84,-4,2.3,.10,.27);}
}
function buildings(g,w,d,night=false){
 const rng=seeded(night?602:240),entries=[],lights=[],frames=[],roof=[];
 const width=w+26;
 for(let x=-width/2;x<width/2;x+=2.75){
  const h=night?3+rng()*7:3+rng()*2,ww=2.05+rng()*.52,z=night?-13-rng()*3:-9;
  entries.push([x,h/2,z,ww,h,2.3]);roof.push([x,h+.08,z,ww+.13,.16,2.42]);
  for(let i=0;i<3;i++)for(let j=.65;j<h-.2;j+=.81)(rng()>.24?lights:frames).push([x-.65+i*.65,j,z+1.17,.41,.46,.05]);
 }
 instancedBoxes(g,mat(night?0x27374e:0xb7b9ab),entries);
 instancedBoxes(g,mat(night?0x6cb4d8:0x8daeb9,.43,.11,night?.36:.04),lights);
 instancedBoxes(g,mat(0x293c51),frames);instancedBoxes(g,metal,roof);
 if(!night){
  box(g,mat(0x738e72,.97),0,.005,-5.55,width,.035,2.0);
  const dividers=[];for(let x=-width/2+1;x<width/2;x+=2.75)dividers.push([x,1.65,-7.78,.07,3.30,.14]);
  instancedBoxes(g,mat(0x9da49b),dividers);
  box(g,mat(0x809a9b),0,.32,-7.65,width,.64,.22);
 }
 if(night){
  box(g,metal,0,.62,-4.5,width,.17,.18);
  const posts=[];for(let x=-width/2;x<width/2;x+=1.5)posts.push([x,.30,-4.5,.075,.65,.075]);instancedBoxes(g,metal,posts);
 }else{
  const trim=mat(0x9e714c,.86);
  for(let x=-w/2;x<w/2;x+=5.5){
   cyl(g,mat(0x536c70,.8),x,.12,-5.5,.62,.25,.72);
   cyl(g,mat(0x4f594a,.95),x,.261,-5.5,.61,.03);
   const trunk=cyl(g,trim,x,1.14,-5.5,.14,1.76,.10);trunk.rotation.z=.055;
   const branch=cyl(g,trim,x-.27,1.72,-5.48,.075,.78,.035);branch.rotation.z=.62;
   const branch2=cyl(g,trim,x+.23,1.82,-5.55,.07,.77,.035);branch2.rotation.z=-.58;
   ell(g,mat(0x496d4b,.91),x,2.49,-5.6,.79,1.00,.74);
   ell(g,mat(0x5e8452,.91),x-.53,2.29,-5.43,.48,.68,.51);
   ell(g,mat(0x668c58,.91),x+.53,2.57,-5.73,.49,.63,.50);
   ell(g,mat(0x75925d,.91),x+.12,3.04,-5.58,.44,.51,.47);
   box(g,trim,x+1.7,.43,-4.5,1.8,.15,.55);
   for(const side of [-1,1])box(g,metal,x+1.7+side*.62,.21,-4.5,.11,.40,.4);
  }
 }
}
function forest(g,w,d,final){
 const rng=seeded(final?808:380),trunk=mat(final?0x35323c:0x68513b),leaves=mat(final?0x303746:0x45654b),rock=mat(final?0x555364:0x6d756c),width=w+12;
 for(let x=-width/2;x<width/2;x+=1.9){
  const z=-6-rng()*7,h=3.5+rng()*3;
  cyl(g,trunk,x,h*.35,z,.19,h*.71,.075).rotation.z=(rng()-.5)*.1;
  for(let j=0;j<3;j++){
   const crown=mesh(g,geo('treecone',()=>new T.ConeGeometry(1,1,10)),leaves,x,h*.43+j*.8,z,1.2-j*.24,2.4-j*.23,1.15-j*.15);crown.castShadow=false;
  }
  ell(g,rock,x,.17,-3.7-rng()*3,.45,.33,.36);
 }
 if(final){
  const stone=mat(0x4d4b5d,.82),glow=mat(0xa68af4,.35,.08,.55);
  for(let i=0;i<5;i++){const x=-6+i*3;box(g,stone,x,1.65,-5.2,.56,3.3,.6);box(g,stone,x,3.34,-5.2,.75,.16,.76);box(g,glow,x,2.05,-4.86,.15,.89,.04);}
  box(g,stone,0,3.5,-5.2,13.0,.36,.66);
  const gate=ring(g,glow,0,2.0,-5.0,1.35,.025);gate.scale.y=1.6;
  ell(g,basic(0xffe9c4),w*.32,7.9,-19,1.0,1.0,.7).castShadow=false;
 }else{
  for(let x=-width/2;x<width/2;x+=3.8){box(g,trunk,x,.45,-4.2,2,.16,.51);box(g,trunk,x-.7,.22,-4.2,.17,.42,.42);box(g,trunk,x+.7,.22,-4.2,.17,.42,.42);}
 }
}

function trainingCentre(g,w,d){
 const width=w+10,wall=mat(0x263641,.85,.05),panel=mat(0x3a4d59,.72,.17),base=mat(0x182833,.66,.2),accent=mat(0x78ebd8,.36,.08,.6),amber=mat(0xe5ab69,.39,.14,.35);
 box(g,wall,0,3.8,-8.7,width,7.6,.46);
 box(g,base,0,.48,-8.28,width,.95,.22);
 box(g,base,0,5.82,-8.20,width,.34,.45);
 box(g,accent,0,5.69,-7.97,width,.035,.055);
 box(g,accent,0,.89,-8.05,width,.035,.065);
 const frames=[],bolts=[],slats=[];
 for(let x=-width/2+1.6;x<width/2;x+=3.3){
  box(g,panel,x,3.32,-8.35,2.74,4.24,.19);
  box(g,base,x,3.30,-8.20,2.42,3.87,.12);
  box(g,mat(0x48606b,.44,.25,.02),x,4.65,-8.02,2.22,1.15,.08);
  for(let i=0;i<2;i++){box(g,base,x-.55+i*1.10,4.65,-7.95,.045,1.16,.065);box(g,accent,x-.98+i*1.96,4.65,-7.95,.025,1.11,.065);}
  box(g,panel,x,2.48,-8.06,2.20,1.35,.18);
  box(g,base,x,2.60,-7.96,1.70,.30,.035);box(g,amber,x-.54,2.60,-7.92,.45,.075,.04);
  frames.push([x-1.52,3.59,-7.88,.30,6.38,.56]);
  for(const sign of [-1,1])for(let j=0;j<3;j++)bolts.push([x+sign*1.15,1.75+j*1.55,-7.87,.065,.065,.05]);
  // freestanding padded equipment modules with real extruded depth and status lighting
  if(Math.round(x/3.3)%2===0){
   box(g,base,x,1.04,-6.87,1.68,1.96,.92);
   box(g,panel,x,1.03,-6.35,1.49,1.65,.18);
   box(g,mat(0x162b36),x,1.42,-6.24,1.25,.48,.07);
   box(g,accent,x,1.43,-6.19,.97,.055,.035);
   for(let i=0;i<3;i++)slats.push([x, .42+i*.14,-6.24,1.08,.025,.055]);
  }else{
   box(g,base,x,.35,-6.78,1.85,.67,1.15);
   box(g,panel,x,.71,-6.78,1.91,.09,1.20);
   box(g,amber,x,.37,-6.18,1.45,.06,.04);
  }
 }
 instancedBoxes(g,metal,frames);instancedBoxes(g,mat(0xc4d7d7,.45,.55),bolts);instancedBoxes(g,base,slats);
 for(let x=-width/2+2;x<width/2;x+=5){box(g,base,x,6.20,-4.7,.22,.35,7.1);box(g,accent,x,6.00,-4.7,.16,.055,3.2);}
 for(let x=-width/2;x<width/2;x+=2.4){box(g,accent,x,.033,-2.65,.48,.018,.037);box(g,amber,x,.033,2.7,.27,.018,.045);}
 // shallow side rails and floor panels reveal depth without obstructing the fight.
 box(g,base,0,.095,-3.30,width,.16,.33);box(g,accent,0,.183,-3.13,width,.035,.045);
}

function bleachers(g,w,d){
 const width=w+10;
 for(let j=0;j<5;j++){box(g,mat(j%2?0x566b80:0x405366),0,.28+j*.46,-4.1-j*.82,width,.55,1.1);box(g,mat(0x9fbbca),0,.57+j*.46,-3.64-j*.82,width,.035,.055);}
 for(let x=-width/2+2;x<width/2;x+=5){box(g,metal,x,3.1,-9,.18,6.2,.18);box(g,metal,x,6.2,-9,2,.22,.42);for(let i=0;i<3;i++)box(g,lamp,x-.65+i*.65,6.18,-8.72,.47,.3,.12);}
}
export function createArena(key,width){
 const d=ARENAS[key]||ARENAS.school,g=new T.Group();g.name=key;floor(g,d,width,key);
 if(key==='school'||key==='rooftop')buildings(g,width,d,key==='rooftop');
 else if(key==='forest'||key==='final')forest(g,width,d,key==='final');
 else if(key==='stadium')bleachers(g,width,d);
 else if(key==='training')trainingCentre(g,width,d);
 else gym(g,width,d,key!=='gym');
 return{root:g,def:d};
}
