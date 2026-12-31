# Movement, animation and original sound effects

## Architecture
- `src/three-d/motion.mjs`: per-model motion sampling from rendered (local or
  interpolated server) positions, distance-based gait cadence, stance foot
  targets and two-segment leg placement. Smooth visual facing is independent of
  game facing; resets avoid huge apparent velocities after resizing/teleporting.
- `src/three-d/animation.mjs`: the existing procedural articulated rigs are
  preserved. Separate torso motion and foot targets add weight shifts,
  acceleration/deceleration poses, turning, jump phases and landing. Accepted
  punches alternate visually; the Timo baguette and right-hand boss props
  retain the correct arm. Normal kick, jump-kick, hit, guard, win, defeat and all
  existing special poses remain available.
- `arena-audio.js`: original short synthetic Foley/SFX, generated into cached
  PCM buffers with filtered noise, transient envelopes and resonance. All 14
  specials have different timbres and a release layer. No downloaded or
  copied sound effects, no added music; existing voice assets are retained.
  Master, combat, step, ability and UI/voice volume settings persist locally.
  One Web Audio context, compressor, max 20 active voices, bounded cache,
  variant/pitch variation, optional panning and explicit on/off.
- Accepted attacks produce a swish; gameplay-confirmed damage produces the
  impact. Online sound follows new server event IDs and ignores old replayed
  events. 3D steps follow stance transitions, with short quieter turn/stop sounds; classic 2D has a distance-based
  fallback. Local jump and landing audio remains tied to simulation events.
- The laboratory (special-lab.html) now previews 14 motion/action choices and
  all 14 specials with playback speed, pause, one-frame stepping, timeline,
  direction, optional sound and normal/close camera. The lab is a cosmetic
  scripted preview, not a damage simulation. No coins, server state or profile
  data are changed by the lab.

## Preserved behavior
No change to server/game-core.js, server/index.js, player HP, damage, attack
durations, cooldowns, movement physics, hitboxes, input bindings, progression,
character models, databases or networking protocol. Online attack pose age is
visually interpolated up to the next 20 Hz server tick. Server results remain
authoritative. 2D is still available.

## Scope and measurement
The limbs are articulated procedural meshes, not motion-capture or fully
skinned imported models. Visible stop/turn/land poses do not impose extra
movement or attack restrictions. Actual attack animations are cosmetic variants
of existing actions, not additional combos/attacks. No external footage or
game materials were reproduced. Continuous ambient tracks are not added.

Node microbenchmark (four existing rigs, 2,500 frames, warmed up, 3 samples,
same CPU environment; animation update only, not WebGL): old 0.017–0.020 ms/frame,
new 0.027–0.037 ms/frame. Foot placement adds a small CPU cost while retaining
the existing mesh/texture budgets. The lab also skips WebGL rendering when a paused frame has not changed. This is not an FPS claim; browser hardware
and real-device performance vary. Automatic rendering quality is retained.

Regression tests cover distance-based stance, reversals, frame-rate independence,
land/jump contacts, attack alternation, all rigs, preview timelines, all audio
variants, unlock, mute, audio dedupe, voice cap and local/online hit versus miss.

The existing `tests/browser-smoke.cjs` is extended to inspect actual browser
movement, Web Audio, graphics fallback, browser screen-size coverage, all
special previews and new lab controls. Physical iPad/iPhone and live two-device
network tests are separate from browser-size emulation.
