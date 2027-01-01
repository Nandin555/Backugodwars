// Coastal water mesh and shared water-volume query for Pulse Arena.
// Gameplay and rendering use the same surface height and footprint.
import {T} from '../three-d/geometry.mjs';

export const WATER_SURFACE=0.105;
export const WATER_BOUNDS=Object.freeze({x:27,z:3,rx:3.35,rz:4.05,minX:24.25});
export function isIslandWater(x,z){
 // A shallow crescent along Azure Shore; the inner edge remains walkable sand.
 const dx=(x-WATER_BOUNDS.x)/WATER_BOUNDS.rx,dz=(z-WATER_BOUNDS.z)/WATER_BOUNDS.rz;
 return dx*dx+dz*dz<1&&x>WATER_BOUNDS.minX;
}

export function createIslandWater(root){
 const nx=44,nz=52,width=7.2,depth=8.4,positions=[],uv=[],indices=[];
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const u=ix/nx,v=iz/nz;positions.push((u-.5)*width,0,(v-.5)*depth);uv.push(u,v);
  if(ix<nx&&iz<nz){const a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;indices.push(a,c,b,b,c,d);}
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({color:0x39899b,roughness:.24,metalness:.12,transparent:true,opacity:.82,side:T.DoubleSide});
 const mesh=new T.Mesh(geometry,material);mesh.name='pulse-coastal-water';mesh.position.set(27,WATER_SURFACE,3);mesh.rotation.y=.08;mesh.receiveShadow=false;mesh.castShadow=false;root.add(mesh);
 const bedGeometry=new T.PlaneGeometry(6.3,7.6,1,1),bedMaterial=new T.MeshStandardMaterial({color:0x245b69,roughness:1,transparent:true,opacity:.72,side:T.DoubleSide});
 const bed=new T.Mesh(bedGeometry,bedMaterial);bed.name='pulse-underwater-bed';bed.rotation.x=-Math.PI/2;bed.position.set(27,-2.62,3);root.add(bed);
 return {mesh,bed,base:new Float32Array(positions),nx,nz};
}

export function updateIslandWater(water,time){
 if(!water)return;
 const attr=water.mesh.geometry.getAttribute('position'),p=attr.array,{nx,nz}=water;
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const i=iz*(nx+1)+ix,x=water.base[i*3],z=water.base[i*3+2];
  const fade=Math.sin(Math.PI*ix/nx)*Math.sin(Math.PI*iz/nz);
  p[i*3+1]=Math.sin(time*1.25+x*.72+z*.38)*.045*fade+Math.sin(time*.7-z*.9)*.022*fade;
 }
 attr.needsUpdate=true;water.mesh.geometry.computeVertexNormals();water.mesh.position.y=WATER_SURFACE;
}
