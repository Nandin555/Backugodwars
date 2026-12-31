import { ArenaRenderer } from './renderer.mjs';
import { setupTouchLayout } from './touch-layout.mjs';
setupTouchLayout();
// The legacy combat loop supplies read-only render state. If WebGL or this module
// fails, the complete existing Canvas renderer stays functional.
try{
 const game=document.getElementById('game'),overlay=document.getElementById('arena');
 if(game&&overlay)window.Arena3D=new ArenaRenderer(game,overlay);
}catch(error){
 const status=document.getElementById('graphicsStatus');if(status)status.textContent='2D-Modus · WebGL nicht verfügbar';
 console.warn('[Arena 3D] Initialisation unavailable',error);
}
