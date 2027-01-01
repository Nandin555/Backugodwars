// Phase-one island environment foundation for Pulse Arena.
// All geometry is original, deterministic and decorative; gameplay collision remains owned by core.mjs.
import {T,mat,box,cyl,ell,group} from '../three-d/geometry.mjs';

export const ISLAND_REGIONS = Object.freeze([
  {id:'highlands',name:'Frostline Ridge',biome:'snow',x:-22,z:-22,radius:10},
  {id:'works',name:'Northpoint Works',biome:'industrial',x:21,z:-22,radius:10},
  {id:'wildwood',name:'Whispering Woods',biome:'forest',x:-22,z:3,radius:10},
  {id:'coast',name:'Azure Shore',biome:'coast',x:23,z:2,radius:10},
  {id:'meadow',name:'Sunmeadow',biome:'grassland',x:-1,z:23,radius:10},
  {id:'town',name:'Central Quarter',biome:'town',x:0,z:-2,radius:9}
]);

export const ISLAND_POIS = Object.freeze([
  {id:'frostline-lookout',name:'Frostline Lookout',region:'highlands',x:-23,z:-23},
  {id:'northpoint-yard',name:'Northpoint Yard',region:'works',x:22,z:-22},
  {id:'old-forest-pond',name:'Old Forest Pond',region:'wildwood',x:-22,z:4},
  {id:'azure-pier',name:'Azure Pier',region:'coast',x:23,z:3},
  {id:'sunmeadow-farm',name:'Sunmeadow Farm',region:'meadow',x:-2,z:23},
  {id:'central-quarter',name:'Central Quarter',region:'town',x:0,z:-2},
  {id:'west-market',name:'West Market',region:'town',x:-10,z:-19},
  {id:'east-market',name:'East Market',region:'town',x:10,z:-19}
]);

const makeMat=(color,rough=.9,metal=0)=>mat(color,rough,metal);
const green=makeMat(0x719c68),darkGreen=makeMat(0x315d43),pine=makeMat(0x426d56),
  snow=makeMat(0xdce8e9),ice=makeMat(0x9ccbd0,.38,.08),rock=makeMat(0x65767a),
  sand=makeMat(0xd9c18d),water=makeMat(0x397f91,.32,.12),metal=makeMat(0x526977,.52,.52),
  rust=makeMat(0x9a694b,.68,.32),wood=makeMat(0x8d6445),white=makeMat(0xe9eee6);

function mound(root,x,z,sx,sy,sz,material){
  const o=ell(root,material,x,sy*.42,z,sx,sy,sz);o.receiveShadow=true;return o;
}
function pineTree(root,x,z,scale=1){
  const g=group(root,x,0,z);cyl(g,wood,0,.85*scale,0,.16*scale,1.7*scale,.13*scale);
  for(let i=0;i<3;i++){const y=(1.35+i*.62)*scale,r=(1.02-i*.19)*scale;
    const crown=new T.Mesh(new T.ConeGeometry(r,1.7*scale,7),pine);crown.position.set(0,y,0);crown.castShadow=true;g.add(crown);}
}
function snowPine(root,x,z,scale=1){
  pineTree(root,x,z,scale);mound(root,x,z,.48*scale,.12*scale,.48*scale,snow);
}
function rockCluster(root,x,z,scale=1){
  for(let i=0;i<4;i++){const a=i*Math.PI*.5;mound(root,x+Math.cos(a)*.75*scale,z+Math.sin(a)*.65*scale,.65*scale,.7*scale,.58*scale,rock);}
}
function lamp(root,x,z){
  cyl(root,metal,x,1.35,z,.07,2.7,.07);box(root,metal,x+.35,2.65,z,.7,.12,.22);ell(root,white,x+.65,2.52,z,.19,.12,.19);
}
function buildForest(root){
  for(let i=0;i<26;i++){const a=i*2.399,r=3.5+(i%5)*1.05;pineTree(root,-22+Math.cos(a)*r,3+Math.sin(a)*r,.78+(i%4)*.12);}
  const pond=ell(root,water,-22,.045,4,3.1,.035,2.2);pond.rotation.y=-.24;
  for(let i=0;i<8;i++){const a=i*Math.PI/4;rockCluster(root,-22+Math.cos(a)*3.8,4+Math.sin(a)*2.8,.42);}
  mound(root,-17,.04,3.5,.07,2.8,green);
}
function buildSnow(root){
  mound(root,-22,-22,8,.65,7,snow);mound(root,-26,-25,3.6,2.5,3.2,rock);
  mound(root,-19,-27,3.1,1.8,2.7,snow);mound(root,-17,-19,2.5,1.2,2.4,ice);
  for(const [x,z,s] of [[-27,-17,.8],[-18,-27,.75],[-27,-27,.9],[-16,-17,.7]])snowPine(root,x,z,s);
  // A compact lookout tower gives the ridge a recognizable skyline.
  cyl(root,metal,-22,2.0,-22,.16,4,.16);box(root,wood,-22,3.65,-22,2.6,.22,2.6);
  for(const x of [-23.1,-20.9])for(const z of [-23.1,-20.9])cyl(root,metal,x,2.0,z,.07,4,.07);
  box(root,metal,-22,4.2,-22,3.1,.22,3.1);
}
function buildWorks(root){
  for(const [x,z,w,d,h] of [[18,-25,5,4,4],[25,-20,5,5,3],[19,-17,4,4,2.7]]){
    box(root,metal,x,h/2,z,w,h,d);box(root,rust,x,h+.08,z,w+.12,.16,d+.12);
    for(const xx of [-w*.3,w*.3])box(root,white,x+xx,h*.55,z+d/2+.09,.13,.5,.08);
  }
  for(const [x,z,r,h] of [[27,-26,1.1,3.4],[28,-22,.8,2.8],[17,-20,.9,3.2]]){
    cyl(root,metal,x,h/2,z,r,h,r);cyl(root,rust,x,h+.12,z,r*.9,.18,r*.9);
  }
  // Original overhead pipework, purely environmental.
  for(const z of [-27,-15]){cyl(root,rust,21,3.8,z,.16,12,.16);box(root,metal,21,3.8,z,12,.16,.16);}
  for(let x=16;x<=27;x+=3)lamp(root,x,-18);
}
function buildCoast(root){
  mound(root,23,.025,8,.06,7,sand);
  const sea=ell(root,water,27,.02,3,5.2,.045,7);sea.rotation.y=.18;
  box(root,wood,23,.35,4,1.5,.22,7);
  for(let z=1;z<=7;z+=1.5)box(root,wood,23,.20,z,2.8,.14,.16);
  for(const [x,z] of [[18,0],[19,6],[27,-1],[28,7]])rockCluster(root,x,z,.65);
  // Pier beacon.
  cyl(root,white,25,1.6,5,.48,3.2,.48);cyl(root,rust,25,3.35,5,.62,.32,.62);
  ell(root,white,25,3.65,5,.3,.22,.3);
}
function buildMeadow(root){
  mound(root,-2,.02,8,.09,6,green);
  for(const [x,z] of [[-7,20],[-5,25],[1,19],[4,25],[0,28]])pineTree(root,x,z,.55);
  // Open-front farm shed with a real walkable interior and a clear entrance.
  box(root,makeMat(0xb8a17f),-2,.08,23,5.1,.16,4.1);
  box(root,white,-4.42,1.25,23,.16,2.5,4);box(root,white,.42,1.25,23,.16,2.5,4);
  box(root,white,-2,1.25,21.08,5,2.5,.16);
  box(root,white,-3.6,1.25,24.92,1.8,2.5,.16);box(root,white,-.4,1.25,24.92,1.8,2.5,.16);
  const roof=box(root,rust,-2,2.8,23,5.8,.3,4.8);roof.rotation.z=.08;
  box(root,wood,-2.62,.75,24.98,.12,1.5,.12);
  // Hay bales and a workbench give the shed a usable, readable interior.
  for(const [x,z] of [[-3.5,22],[-3.5,23.2],[-.8,22.2]])box(root,makeMat(0xc7a45e),x,.42,z,.82,.78,.72);
  box(root,wood,-.9,.72,23.8,1.5,.12,.72);box(root,wood,-1.45,.36,23.8,.12,.72,.12);box(root,wood,-.35,.36,23.8,.12,.72,.12);
  for(let x=-5;x<=1;x+=2)box(root,wood,x,.18,26,.12,.36,.12);
  for(let z=20;z<=26;z+=2)box(root,wood,2,.18,z,.12,.36,.12);
  return {roof,x:-2,z:23,w:5.8,d:4.8};
}

function buildShop(root,x,z,wallColor,signColor){
 const g=group(root,x,0,z),wall=makeMat(wallColor),floor=makeMat(0xb6aa8d),trim=makeMat(0x344c58,.65,.18),glass=makeMat(0x86cbd3,.28,.18,.05),shelf=makeMat(0x795b43);
 box(g,floor,0,.08,0,5.2,.16,4.8);
 box(g,wall,-2.48,1.65,0,.24,3.3,4.8);box(g,wall,2.48,1.65,0,.24,3.3,4.8);
 box(g,wall,0,1.65,-2.28,5.2,3.3,.24);
 box(g,wall,-1.82,1.65,2.28,1.56,3.3,.24);box(g,wall,1.82,1.65,2.28,1.56,3.3,.24);
 // Interior fittings are placed inside the walkable shell.
 for(const side of [-1,1]){
  box(g,shelf,side*1.95,1.25,-.55,.28,2.2,2.65);
  for(let y=.65;y<2.2;y+=.62)box(g,trim,side*1.77,y,-.55,.08,.07,2.55);
  for(let i=0;i<3;i++)box(g,signColor,side*1.72,.9+i*.48,-1.45+i*.82,.18,.24,.22);
 }
 box(g,trim,0,.62,.95,2.6,1.05,.62);box(g,wall,0,1.18,.95,2.75,.12,.72);
 // Window frames and a simple original sign make the storefront readable.
 for(const side of [-1,1]){box(g,trim,side*1.82,2.05,2.43,1.18,1.0,.08);box(g,glass,side*1.82,2.05,2.49,1.02,.84,.035);}
 box(g,trim,0,3.03,2.48,2.25,.42,.20);box(g,signColor,0,3.04,2.60,1.65,.18,.05);
 const roof=group(g,0,3.34,0);roof.userData.dynamic=true;box(roof,trim,0,.08,0,5.45,.18,5.05);
 return {roof,x,z,w:5.2,d:4.8};
}

function buildTown(root){
  const roofs=[];
  roofs.push(buildShop(root,-10,-19,0xb8a17f,makeMat(0xe3b75f)));
  roofs.push(buildShop(root,10,-19,0x8daeb0,makeMat(0x6ed1c0)));
  // Street furniture and modest block silhouettes complement the existing central houses.
  for(const [x,z] of [[-3,-19],[4,-19],[-4,-12],[4,-12]]){
    box(root,makeMat(0x9babb0),x,1.6,z,4.2,3.2,3.6);
    box(root,makeMat(0x4e6572,.65,.2),x,3.3,z,4.5,.22,3.9);
    for(const y of [1.1,2.1])for(const dx of [-1.25,1.25])box(root,makeMat(0x7cc3d0,.35,.12),x+dx,y,z+1.84,.75,.55,.06);
  }
  for(const x of [-12,12])lamp(root,x,-10);
  return roofs;
}
export function buildIslandWorld(root){
  const g=group(root);g.name='pulse-island-biomes-phase-one';
  buildSnow(g);buildWorks(g);buildForest(g);buildCoast(g);const farmRoof=buildMeadow(g);const roofs=[farmRoof,...buildTown(g)];
  return {group:g,regions:ISLAND_REGIONS,pois:ISLAND_POIS,roofs};
}
