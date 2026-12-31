# Legends of the Arena – 3D presentation

The 3D overhaul is an additive presentation layer. The existing browser game, fixed-step local combat simulation, profile keys, existing shop prices and the authoritative online server remain intact. All characters remain in the existing roster; bosses are not made purchasable. A separate rotatable boss gallery makes the five campaign opponents inspectable in the menu.

## Modules

- `vendor/three/`: original MIT-licensed Three.js r180 browser modules pinned locally, so 3D does not rely on a third-party CDN.
- `src/three-d/characters.mjs`: original articulated procedural rigs for the 14 roster characters, Basile's clones and the training target.
- `animation.mjs`: blended animation poses derived from combat state (idle, moving, sprinting, jumping/falling, attacks, guard, hit, knockback and defeat).
- `arenas.mjs`: five campaign environments, training centre, rooftop duel arena and stadium. Training stage is selectable.
- `camera.mjs`: orthographic camera with depth, vertical framing and bounded dynamic zoom. Projection is tested against the unchanged 2D combat plane.
- `effects.mjs`: pooled 3D projectile/special/heart/area and particle visuals.
- `renderer.mjs`: one WebGL renderer for the fight and interactive previews, cached models/materials and automatic graphics quality.
- `touch-layout.mjs`: individual touch-control positions, sizes and opacity; independent local settings.

## Rendering and networking

The existing loop in `index.html` still owns input, time, combat, damage, transitions and rewards. In an online match, the existing authoritative server's interpolated snapshot is passed to the renderer, including four participants and boss/clone/projectile entities. No positions, attacks, damage or HP are sent from the renderer to the server. The UI remains HTML; damage and critical telegraph information remain a transparent 2D overlay. A failure in WebGL, or selecting the Classic graphics option, preserves the existing 2D renderer.

Existing online modes are **duel (1v1)** and **teams (cooperative boss combat for up to four participants)**. A competitive 2v2 rule set is not part of this rendering migration; it requires a separate server/lobby schema and rules change. No existing account or Supabase data was migrated or reset. Existing audio assets were not changed.

## Testing

```sh
cd server && npm test
```

This runs the original engine tests and additional frontend render-state, rig, animation, stage, camera and touch layout tests. Browser checks use Playwright with Chromium:

```sh
npm install --no-save --no-package-lock playwright
npx playwright install --with-deps chromium
node tests/browser-smoke.cjs
```

Browser CI tests classical fallback, desktop, tablet-sized and mobile layouts, WebGL activation and switching to 2D, and touch settings. It uploads screenshots of the 3D cases. Real Safari/iPad/iPhone hardware, production multiplayer with separate authenticated players, and on-device frame rate must still be verified separately. The procedural models are a first-pass stylised art direction, not hand-authored GLB assets or individually mocapped animation clips.
