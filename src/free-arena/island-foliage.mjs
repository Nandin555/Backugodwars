// Lightweight instanced grass with deterministic placement and GPU wind animation.
import {T} from '../three-d/geometry.mjs';
import {terrainHeight} from './island-terrain.mjs';

function seeded(seed){let s=seed>>>0;return()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);}

export function createIslandFoliage(root,{count=1320}={}){
 const random=seeded(41827);
 const geometry=new T.PlaneGeometry(.17,.82,1,4);
 geometry.translate(0,.41,0);
 const material=new T.MeshStandardMaterial({color:0xffffff,roughness:.96,vertexColors:true,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  shader.uniforms.uPulseTime={value:0};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\\nuniform float uPulseTime;');
  const marker='#include <begin_vertex>';
  const sway=[
   marker,
   '#ifdef USE_INSTANCING',
   '  float phase=instanceMatrix[3].x*.31+instanceMatrix[3].z*.27;',
   '  float heightMask=max(0.0,position.y);',
   '  transformed.x+=sin(uPulseTime*1.35+phase)*.105*heightMask;',
   '  transformed.z+=cos(uPulseTime*1.05+phase*.83)*.035*heightMask;',
   '#endif'
  ].join('\\n');
  shader.vertexShader=shader.vertexShader.replace(marker,sway);
  material.userData.shader=shader;
 };
 material.customProgramCacheKey=()=> 'pulse-arena-wind-grass-v1';
 const grass=new T.InstancedMesh(geometry,material,count);
 grass.name='pulse-wind-grass';grass.instanceMatrix.setUsage(T.StaticDrawUsage);grass.castShadow=false;grass.receiveShadow=true;
 const dummy=new T.Object3D(),color=new T.Color();let placed=0,tries=0;
 while(placed<count&&tries<count*12){
  tries++;
  const x=-29+random()*58,z=-29+random()*58,r=Math.hypot(x,z);
  if(Math.abs(z+7)<3.1||Math.abs(x+5)<3.0)continue;
  if(x>-13&&x<14&&z<-11)continue;
  if(x>14&&z<-12)continue;
  if(x<-13&&z<-12)continue;
  if(x>22&&z>-5&&z<12)continue;
  if(x>7&&x<27&&z>7&&z<25)continue;
  const meadow=(z>11&&x>-14&&x<12),forest=(x<-12&&z>-9),outer=r>23&&z>-12;
  if(!meadow&&!forest&&!outer)continue;
  const scale=.72+random()*.72;
  dummy.position.set(x,terrainHeight(x,z)+.012,z);
  dummy.rotation.set(0,random()*Math.PI*2,0);
  dummy.scale.set(scale,scale,scale);dummy.updateMatrix();
  grass.setMatrixAt(placed,dummy.matrix);
  color.setHSL(.27+random()*.055,.28+random()*.22,.27+random()*.16);
  grass.setColorAt(placed,color);placed++;
 }
 grass.count=placed;grass.instanceMatrix.needsUpdate=true;
 if(grass.instanceColor)grass.instanceColor.needsUpdate=true;
 root.add(grass);
 return {mesh:grass,material,placed};
}

export function updateIslandFoliage(foliage,time){
 const shader=foliage?.material?.userData?.shader;
 if(shader)shader.uniforms.uPulseTime.value=time;
}
