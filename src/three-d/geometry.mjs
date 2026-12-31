// Shared geometry and materials – all models are original procedural assets.
import * as T from '../../vendor/three/three.module.min.js';
export { T };
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const geometries=new Map(),materials=new Map();
export function geo(key,make){if(!geometries.has(key))geometries.set(key,make());return geometries.get(key);}
export function mat(color,roughness=.76,metalness=0,emissive=0){
 const key=[new T.Color(color).getHexString(),roughness,metalness,emissive].join('|');
 if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness,metalness,emissive:emissive?color:0,emissiveIntensity:emissive}));
 return materials.get(key);
}
export function mesh(parent,geometry,material,x=0,y=0,z=0,sx=1,sy=1,sz=1){
 const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
export function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
export function ell(parent,m,x,y,z,sx,sy,sz){return mesh(parent,geo('sphere',()=>new T.SphereGeometry(1,20,14)),m,x,y,z,sx,sy,sz);}
export function box(parent,m,x,y,z,sx,sy,sz){
 return mesh(parent,geo('box',()=>new T.BoxGeometry(1,1,1)),m,x,y,z,sx,sy,sz);
}
export function cyl(parent,m,x,y,z,r,h,r2=r){
 const g=geo('cyl:'+r2/r,()=>new T.CylinderGeometry(r2/r,1,1,18));return mesh(parent,g,m,x,y,z,r,h,r);
}
export function ring(parent,m,x,y,z,r,t=.04){
 const g=geo('ring:'+t,()=>new T.TorusGeometry(1,t,8,40));return mesh(parent,g,m,x,y,z,r,r,r);
}
export function capsule(parent,m,x,y,z,w,h,d=w){
 return mesh(parent,geo('capsule',()=>new T.CapsuleGeometry(1,2,5,14)),m,x,y,z,w,h/4,d);
}
export function segment(parent,m,a,b,r,depth=r){
 const av=new T.Vector3(...a),bv=new T.Vector3(...b),diff=bv.clone().sub(av);
 const obj=capsule(parent,m,...av.clone().add(bv).multiplyScalar(.5).toArray(),r,diff.length()+2*r,depth);
 obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),diff.normalize());return obj;
}
export function lathe(parent,m,profile,x,y,z,sx=1,sy=1,sz=1){
 const key=JSON.stringify(profile);return mesh(parent,geo('lathe:'+key,()=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),24)),m,x,y,z,sx,sy,sz);
}
export function glow(color,opacity=.8){return new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});}
export function seeded(seed){let s=seed>>>0;return()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);}
