# 3D Special Attacks

Original ability sources: `index.html` (`updateSpecials`, `drawSpecials`, `drawCharBaseOld`, `updateHagridRoll`) and `server/game-core.js` (`ABILITY_DATA`, `activateSpecial`, boss AI). No damage, cooldown, collision, team or persistent-state rules were modified.

| Character | Original action | 3D presentation |
| --- | --- | --- |
| Backu | Milk burst | Inflating cheeks, pursed lips, mouth-anchored white jet |
| Golden Backu | Double-damage burst | Gold cheeks, metallic jet |
| Lorenzo | Overhead football attack | Jump, spin, kick, ball with visible panels |
| Wojciech | Poland projectile | Red-white stylized projectile and starburst |
| Hussein | Five-second speed mode | Separate stylized football model with blue number 10 kit, close-cropped hair, tricolor effect, sprint |
| Timo | Arm baguette, next box | Sculpted golden crust, hand-attached bread, swing and crumbs |
| Mischa | Bottle / stun | Blue-label bottle, throwing pose, dizzy effect |
| Goonmil | Milk projectile / puddle | Two-handed animation, droplets, organic ground puddle |
| Basile | Two clones | Summoning pose and portals; live clone palettes from snapshot side |
| Sahur | Boss special | Original accessory, sweeping pose, warm impact |
| Michelus | Boss special | Forward striking pose and warm strike accents |
| Meienberger | Formula or fruit | Original equation glyph geometry and fruit projectile |
| Siegenthaler | Cheese | Cheese wedge with stylized holes, throw accent |
| Hagrid | Spell or roll | Purple charge, target circles, burst and roll |

Football-model reference imagery: France national-team number 10 (public match photographs used for shape/color reference only), [official player profile](https://www.realmadrid.com/de-DE/fussball/erste-mannshaft/spieler/kylian-mbappe). The model is original procedural geometry, not a downloaded photo texture, scanned likeness, official kit asset or licensed third-party character.

## Preview and multiplayer

Open [special-lab.html](../special-lab.html) for 14 animated previews, direction, timeline, speed, target toggle and two boss variants. This sandbox is only for visualization: it does not write profiles, award coins or simulate real damage. The game retains the original 2D mode.

Online server specials can be instantaneous whereas offline specials wind up over simulation frames. Fresh snapshot events drive a short cosmetic replay for every player; no visual delay changes authoritative damage. Old events are ignored after their time window. Status and bread state are read for all visible players, not only the local hero. No backend deployment or migration is needed.

Automated tests cover real cheek mesh deformation and reset, mouth anchor and mirrored jets, separate transformation model, finite matrices and FX-pool cleanup, original projectile geometry and event age. Chromium smoke tests load the real game and the lab and exercise the 14 specials, with screenshot artifacts. Hardware performance and two-device network matches require separate manual validation.
