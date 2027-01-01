// Shared island heightfield for rendering and gameplay ground sampling.
// The central play space stays gently rolling; a soft perimeter berm makes the
// compact island edge readable without creating sudden steps.
import {T} from '../three-d/geometry.mjs';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

export function terrainHeight(x,z){
  const radius=Math.hypot(x,z);
  // Keep the established central play surface level: the movement model and
  // long-standing gameplay tests rely on y=0 away from the perimeter and hill.
  // Blend subtle terrain variation into the outer berm instead of perturbing
  // spawn points, house floors, ramps and the sports court.
  const edgeBlend=smoothstep(24.5,28.5,radius);
  const rolling=(0.045*Math.sin(x*.23)*Math.cos(z*.19)+0.028*Math.sin((x+z)*.14))*edgeBlend;
  const edge=smoothstep(24.5,30,radius)*.72;
  return rolling+edge;
}

export function createTerrainGeometry(){
  const extent=30,segments=120,positions=[],indices=[],uv=[];
  for(let iz=0;iz<=segments;iz++){
    const z=-extent+2*extent*iz/segments;
    for(let ix=0;ix<=segments;ix++){
      const x=-extent+2*extent*ix/segments;
      positions.push(x,terrainHeight(x,z),z);
      uv.push(ix/segments,iz/segments);
      if(ix<segments&&iz<segments){
        const a=iz*(segments+1)+ix,b=a+1,c=a+segments+1,d=c+1;
        indices.push(a,c,b,b,c,d);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function addTerrain(root,material){
  const ground=new T.Mesh(createTerrainGeometry(),material);
  ground.name='pulse-island-terrain';
  ground.receiveShadow=true;
  ground.castShadow=false;
  root.add(ground);
  return ground;
}
