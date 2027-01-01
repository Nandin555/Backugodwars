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
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{uTime:{value:0}},
  vertexShader:`uniform float uTime;
   varying vec2 vUv;
   varying vec3 vNormalView;
   varying vec3 vViewPosition;
   void main(){
    vUv=uv;
    vec3 p=position;
    float a=p.x*1.65+p.z*.72+uTime*1.15;
    float b=p.z*2.1-p.x*.48-uTime*.82;
    p.y+=sin(a)*.038+sin(b)*.022;
    vec3 n=normalize(vec3(-cos(a)*.063+cos(b)*.011,1.0,-cos(a)*.028-cos(b)*.046));
    vec4 mv=modelViewMatrix*vec4(p,1.0);
    vNormalView=normalize(normalMatrix*n);
    vViewPosition=-mv.xyz;
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`uniform float uTime;
   varying vec2 vUv;
   varying vec3 vNormalView;
   varying vec3 vViewPosition;
   void main(){
    vec3 n=normalize(vNormalView),v=normalize(vViewPosition);
    float fresnel=pow(1.0-max(dot(n,v),0.0),3.0);
    float ripples=sin(vUv.x*92.0+uTime*1.7)*sin(vUv.y*71.0-uTime*1.2);
    float glint=smoothstep(.78,.98,ripples)*.18;
    vec3 deep=vec3(.025,.20,.29),shallow=vec3(.10,.48,.55);
    vec3 water=mix(deep,shallow,clamp(.35+vUv.y*.22+fresnel*.48,0.0,1.0));
    water=mix(water,vec3(.55,.82,.79),glint+fresnel*.24);
    gl_FragColor=vec4(water,.88);
   }`
 });
 const mesh=new T.Mesh(geometry,material);mesh.name='pulse-coastal-water';mesh.position.set(27,WATER_SURFACE,3);mesh.rotation.y=.08;mesh.receiveShadow=false;mesh.castShadow=false;root.add(mesh);
 const bedGeometry=new T.PlaneGeometry(6.3,7.6,1,1),bedMaterial=new T.MeshStandardMaterial({color:0x245b69,roughness:1,transparent:true,opacity:.72,side:T.DoubleSide});
 const bed=new T.Mesh(bedGeometry,bedMaterial);bed.name='pulse-underwater-bed';bed.rotation.x=-Math.PI/2;bed.position.set(27,-2.62,3);root.add(bed);
 return {mesh,bed,base:new Float32Array(positions),nx,nz};
}

export function updateIslandWater(water,time){
 if(!water)return;
 water.mesh.material.uniforms.uTime.value=time;
 water.mesh.position.y=WATER_SURFACE;
}
