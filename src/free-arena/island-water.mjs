// Lightweight animated coastal water for Pulse Arena.
// The mesh stays within the island bounds and uses deterministic vertex motion.
import {T} from '../three-d/geometry.mjs';

export function createIslandWater(root){
 const nx=36,nz=42,width=7.2,depth=8.4,positions=[],uv=[],indices=[];
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const u=ix/nx,v=iz/nz;
  positions.push((u-.5)*width,0,(v-.5)*depth);
  uv.push(u,v);
  if(ix<nx&&iz<nz){const a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;indices.push(a,c,b,b,c,d);}
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({color:0x39899b,roughness:.28,metalness:.12,transparent:true,opacity:.86});
 const mesh=new T.Mesh(geometry,material);
 mesh.name='pulse-coastal-water';mesh.position.set(27,.105,3);mesh.rotation.y=.08;
 mesh.receiveShadow=false;mesh.castShadow=false;root.add(mesh);
 return {mesh,base:new Float32Array(positions),nx,nz,width,depth};
}

export function updateIslandWater(water,time){
 if(!water)return;
 const attr=water.mesh.geometry.getAttribute('position'),p=attr.array,{nx,nz,width,depth}=water;
 for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
  const i=iz*(nx+1)+ix,x=water.base[i*3],z=water.base[i*3+2];
  const fade=Math.sin(Math.PI*ix/nx)*Math.sin(Math.PI*iz/nz);
  p[i*3+1]=Math.sin(time*1.25+x*.72+z*.38)*.045*fade+Math.sin(time*.7-z*.9)*.022*fade;
 }
 attr.needsUpdate=true;water.mesh.geometry.computeVertexNormals();
 water.mesh.position.y=.105;
}