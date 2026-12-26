import { randomUUID } from 'node:crypto';

export const TICK_RATE = 20;
export const SNAPSHOT_INTERVAL_TICKS = 2;
const MAX_PLAYERS = 4;
const PLAYER_CHARACTERS = new Set(['backu', 'goldenBacku', 'basile', 'mischa', 'goonmil', 'lorenzo', 'wojciech', 'hussein', 'timo']);
const MAX_INPUT_SEQ_GAP = 120;
const ACTIONS = new Set(['move', 'jump', 'box', 'kick', 'special']);
const PLAYER_HP = { basile: 115 };
const ABILITY_DATA = {
  backu: { cooldown: 600, type: 'burst', damage: 36, range: 220, stun: 13 },
  goldenBacku: { cooldown: 600, type: 'burst', damage: 72, range: 220, stun: 13 },
  lorenzo: { cooldown: 600, type: 'football', vx: 4.3, vy: -7.4, damage: 52, radius: 105 },
  wojciech: { cooldown: 600, type: 'poland', vx: 5.1, vy: -5.8, damage: 58, radius: 78 },
  mischa: { cooldown: 600, type: 'mischa', duration: 18, stun: 120 },
  hussein: { cooldown: 600, type: 'speed', duration: 300, speed: 10.2 },
  goonmil: { cooldown: 720, type: 'goonmil', duration: 28, puddleDuration: 300, radius: 92, tick: 60, amount: 10 },
  basile: { cooldown: 1200, type: 'clones', cloneHp: 20, cloneDuration: 600 }
};

const BOSS_LEVELS = [
  { kind: 'sahur', hp: 260 },
  { kind: 'michelus', hp: 650 },
  { kind: 'meienberger', hp: 780 },
  { kind: 'siegenthaler', hp: 910 },
  { kind: 'hagrid', hp: 1690 }
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const characterHp = kind => PLAYER_HP[kind] || 150;

export function createGameState({ matchId, mode = 'duel', seed = 1, members = [], now = Date.now() }) {
  if (!matchId || typeof matchId !== 'string') throw new TypeError('MATCH_ID_REQUIRED');
  if (!['duel', 'teams'].includes(mode)) throw new TypeError('INVALID_MATCH_MODE');
  if (!Array.isArray(members) || members.length > MAX_PLAYERS ||
      (mode === 'duel' && members.length !== 2) ||
      (mode === 'teams' && (members.length < 2 || members.length > MAX_PLAYERS))) {
    throw new TypeError('INVALID_MATCH_MEMBERS');
  }
  const seen = new Set();
  const players = {};
  for (const member of members) {
    const id = String(member.profile_id || member.userId || '');
    if (!id || seen.has(id)) throw new TypeError('INVALID_OR_DUPLICATE_PLAYER');
    seen.add(id);
    const requestedCharacter = String(member.character || 'backu').slice(0, 32);
    const character = PLAYER_CHARACTERS.has(requestedCharacter) ? requestedCharacter : 'backu';
    const hp = characterHp(character);
    players[id] = {
      playerId: id, character, entityId: randomUUID(),
      x: 220 + Object.keys(players).length * 180, y: 0, vx: 0, vy: 0,
      hp, maxHp: hp, facing: 1, grounded: true,
      input: { moveX: 0, moveY: 0, actions: [] }, lastInputSeq: 0,
      connected: false, attack: null, cooldown: 0, specialCooldown: 0, baguetteReady: false, baguetteSwing: false, mbappeTimer: 0,
      stun: 0, knockback: 0, defeated: false
    };
  }
  const cooperative = mode === 'teams';
  const firstBoss = cooperative ? BOSS_LEVELS[0] : null;
  const enemies = firstBoss ? [{
    id: randomUUID(), kind: firstBoss.kind, level: 1,
    x: 900, y: 0, vx: 0, vy: 0, hp: firstBoss.hp, maxHp: firstBoss.hp,
    facing: -1, attack: null, cooldown: 0, specialCooldown: 0,
    stun: 0, knockback: 0, phase: 1, defeated: false, targetId: null, aiDecision: 0, aiState: 'approach', specialCooldown: 0, hagridPhase: '', hagridTimer: 0, rollHitTargets: [], hagridSpellTargets: []
  }] : [];
  return {
    matchId, mode, seed: Number.isFinite(Number(seed)) ? Number(seed) : 1,
    status: 'running', createdAt: now, updatedAt: now, tick: 0,
    players, enemies, events: [], level: cooperative ? 1 : 0,
    nextEventId: 1, lastCombatEvents: [], projectiles: [], areaEffects: [], clones: [],
    hearts: [], heartSpawnTimer: 300 + (Math.abs(Number.isFinite(Number(seed)) ? Number(seed) : 1) % 240),
    rngState: ((Number.isFinite(Number(seed)) ? Number(seed) : 1) >>> 0) || 1
  };
}

export function validatePlayerInput(message) {
  if (!message || message.type !== 'player_input' || typeof message.matchId !== 'string' ||
      !Number.isSafeInteger(message.seq) || message.seq < 1 ||
      !message.input || typeof message.input !== 'object' || Array.isArray(message.input)) return false;
  const { moveX = 0, moveY = 0, action } = message.input;
  if (!Number.isFinite(moveX) || Math.abs(moveX) > 1 || !Number.isFinite(moveY) || Math.abs(moveY) > 1) return false;
  if (action !== undefined && !ACTIONS.has(action)) return false;
  return Object.keys(message.input).every(k => ['moveX', 'moveY', 'action'].includes(k));
}

export function applyPlayerInput(state, userId, message) {
  if (!validatePlayerInput(message) || message.matchId !== state.matchId) return { ok: false, error: 'INVALID_INPUT' };
  const player = state.players[userId];
  if (!player) return { ok: false, error: 'PLAYER_NOT_IN_MATCH' };
  if (state.status !== 'running' || player.defeated) return { ok: false, error: 'MATCH_NOT_ACTIVE' };
  if (message.seq <= player.lastInputSeq || message.seq - player.lastInputSeq > MAX_INPUT_SEQ_GAP) return { ok: false, error: 'INVALID_SEQUENCE' };
  player.lastInputSeq = message.seq;
  player.input.moveX = message.input.moveX ?? 0;
  player.input.moveY = message.input.moveY ?? 0;
  if (message.input.action) player.input.actions.push(message.input.action);
  if (player.input.actions.length > 4) player.input.actions.splice(0, player.input.actions.length - 4);
  return { ok: true };
}

function emit(state, type, data = {}) {
  state.lastCombatEvents.push({ id: state.nextEventId++, type, tick: state.tick, ...data });
  if (state.lastCombatEvents.length > 50) state.lastCombatEvents.splice(0, state.lastCombatEvents.length - 50);
}
function beginAttack(state, fighter, type, isBoss = false) {
  if (fighter.hp <= 0 || fighter.stun > 0 || fighter.attack || fighter.cooldown > 0) return false;
  if (type === 'special') return activateSpecial(state, fighter);
  const kind = fighter.character || fighter.kind;
  if (kind === 'timo' && fighter.baguetteReady && type === 'box') {
    fighter.baguetteReady = false;
    fighter.specialCooldown = 600;
    fighter.baguetteSwing = true;
  }
  const attackType = type === 'box' ? 'box' : type === 'kick' ? (fighter.y > 0 ? 'jump_kick' : 'kick') : 'special';
  const duration = attackType === 'box' ? 25 : attackType === 'jump_kick' ? 42 : attackType === 'kick' ? 34 : 150;
  fighter.attack = { type: attackType, frame: 0, duration, hit: false };
  fighter.cooldown = attackType === 'box' ? 105 : attackType === 'jump_kick' ? 42 : attackType === 'kick' ? 40 : 105;
  if (attackType === 'special') fighter.specialCooldown = fighter.kind === 'basile' ? 1200 : fighter.kind === 'goonmil' ? 720 : 600;
  emit(state, 'attack_started', { entityId: fighter.entityId || fighter.id, ownerId: fighter.playerId || null, character: fighter.character || fighter.kind, attackType });
  return true;
}
function damageFor(attacker, type, isBoss) {
  const kind = attacker.character || attacker.kind;
  let damage = kind === 'timo' ? (type === 'kick' ? 15 : type === 'jump_kick' ? 18 : 9)
    : kind === 'sahur' ? (type === 'special' ? 5 : type === 'kick' ? 4 : 3)
    : kind === 'hagrid' ? (type === 'kick' ? 27 : 18)
    : kind === 'michelus' ? (type === 'special' ? 22 : type === 'kick' ? 16 : 10)
    : (type === 'special' ? 27 : type === 'kick' || type === 'jump_kick' ? 17 : 9);
  if (isBoss) damage = Math.round(damage * 1.35);
  if (type === 'jump_kick') damage *= 2;
  if (kind === 'goldenBacku') damage *= 2;
  if (kind === 'timo' && attacker.baguetteSwing) damage *= 10;
  if (kind === 'basileClone') damage = Math.max(1, Math.round(damage * .5));
  return damage;
}
function applyHit(state, attacker, target, type, bossAttacker = false) {
  if (!target || target.hp <= 0 || attacker.attack?.hit) return;
  let reach = (attacker.kind || attacker.character) === 'hagrid' ? 132
    : (attacker.kind || attacker.character) === 'michelus' ? (type === 'special' ? 165 : 115)
    : type === 'special' ? 145 : type === 'kick' ? 102 : 78;
  if ((attacker.character || attacker.kind) === 'timo' && attacker.baguetteSwing) reach *= 2;
  const dx = target.x - attacker.x;
  if (Math.abs(dx) > reach || Math.abs(target.y - attacker.y) > 65) return;
  if (Math.sign(dx || attacker.facing) !== (attacker.facing || 1)) return;
  const damage = damageFor(attacker, type, bossAttacker);
  const previousHp = target.hp;
  target.hp = Math.max(0, target.hp - damage);
  target.stun = (attacker.character || attacker.kind) === 'hagrid' ? 7 : 7;
  target.knockback = (target.knockback || 0) + (attacker.facing || 1) * (type === 'jump_kick' ? 4.2 : type === 'kick' ? 2.8 : 1.8);
  attacker.attack.hit = true;
  if ((attacker.character || attacker.kind) === 'timo' && attacker.baguetteSwing) attacker.baguetteSwing = false;
  emit(state, 'combat_event', {
    event: 'hit', attackerId: attacker.playerId || attacker.id,
    targetId: target.playerId || target.id, attackType: type,
    damage: previousHp - target.hp, targetHp: target.hp,
    knockback: target.knockback, defeated: target.hp <= 0
  });
  if (target.hp <= 0) {
    target.defeated = true;
    emit(state, 'fighter_defeated', { fighterId: target.playerId || target.id });
  }
}

function activateSpecial(state, fighter) {
  const kind = fighter.character || fighter.kind;
  if (kind === 'timo') {
    if (fighter.specialCooldown > 0 || fighter.baguetteReady) return false;
    fighter.baguetteReady = true;
    emit(state, 'special_armed', { ownerId: fighter.playerId, character: kind, ability: 'baguette' });
    return true;
  }
  const ability = ABILITY_DATA[kind];
  if (!ability || fighter.specialCooldown > 0) {
    emit(state, 'special_unavailable', { ownerId: fighter.playerId || null, character: kind });
    return false;
  }
  fighter.specialCooldown = ability.cooldown;
  if (ability.type === 'speed') {
    fighter.mbappeTimer = ability.duration;
    emit(state, 'special_activated', { ownerId: fighter.playerId, character: kind, ability: ability.type, duration: ability.duration });
  } else if (ability.type === 'clones') {
    for (const side of [-1, 1]) state.clones.push({
      id: randomUUID(), ownerId: fighter.playerId, kind: 'basileClone',
      x: clamp(fighter.x + side * 42, 0, 1200), y: fighter.y, hp: ability.cloneHp,
      maxHp: ability.cloneHp, life: ability.cloneDuration, side, facing: fighter.facing,
      attack: null, cooldown: 12, stun: 0, knockback: 0, defeated: false
    });
    emit(state, 'special_activated', { ownerId: fighter.playerId, character: kind, ability: ability.type, cloneIds: state.clones.slice(-2).map(x => x.id) });
  } else if (ability.type === 'burst') {
    const targets = state.mode === 'teams' ? state.enemies : Object.values(state.players).filter(p => p.playerId !== fighter.playerId);
    const target = targets.filter(t => t.hp > 0 && Math.abs(t.x - fighter.x) <= ability.range && Math.abs((t.y || 0) - fighter.y) <= 65)
      .sort((a,b) => Math.abs(a.x-fighter.x)-Math.abs(b.x-fighter.x))[0];
    if (target) applyDirectDamage(state, fighter, target, ability.damage, ability.stun || 0, 'special');
    emit(state, 'special_activated', { ownerId: fighter.playerId, character: kind, ability: ability.type, targetId: target?.playerId || target?.id || null });
  } else {
    const dir = fighter.facing || 1;
    state.projectiles.push({
      id: randomUUID(), ownerId: fighter.playerId, character: kind, type: ability.type,
      x: fighter.x + dir * 25, y: kind === 'lorenzo' ? 130 : kind === 'goonmil' ? 48 : 105,
      vx: dir * ability.vx, vy: -ability.vy, age: 0, duration: ability.type === 'mischa' ? Math.max(18, Math.hypot((state.enemies[0]?.x ?? fighter.x)-fighter.x, 75)/7.5) : (ability.duration || 150),
      damage: ability.damage || 0, radius: ability.radius || 0, hit: false,
      startX: fighter.x + dir * 25, startY: kind === 'goonmil' ? 48 : 105,
      targetX: state.mode === 'teams' ? (state.enemies[0]?.x ?? fighter.x) : (Object.values(state.players).find(p => p.playerId !== fighter.playerId)?.x ?? fighter.x),
      targetY: 0
    });
    emit(state, 'projectile_spawned', { projectileId: state.projectiles.at(-1).id, ownerId: fighter.playerId, character: kind, projectileType: ability.type });
  }
  return true;
}
function applyDirectDamage(state, attacker, target, damage, stun = 0, attackType = 'special') {
  if (!target || target.hp <= 0) return false;
  const before = target.hp;
  target.hp = Math.max(0, target.hp - damage);
  target.stun = Math.max(target.stun || 0, stun);
  target.knockback = (target.knockback || 0) + (attacker.facing || 1) * 2;
  emit(state, 'combat_event', { event: 'hit', attackerId: attacker.playerId || attacker.id, targetId: target.playerId || target.id, attackType, damage: before-target.hp, targetHp: target.hp, knockback: target.knockback, defeated: target.hp <= 0 });
  if (target.hp <= 0) { target.defeated = true; emit(state, 'fighter_defeated', { fighterId: target.playerId || target.id }); }
  return true;
}
function stepProjectiles(state, dt) {
  const keep = [];
  for (const p of state.projectiles) {
    p.age += dt * 60;
    if (p.fromBoss) {
      const target = state.players[p.targetId];
      p.vy -= (p.gravity || .12) * dt * 60;
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      if (target && target.hp > 0 && !p.hit && Math.abs(target.x - p.x) < 30 && Math.abs((target.y + 65) - p.y) < 48) {
        applyDirectDamage(state, { id: p.ownerEntityId, facing: Math.sign(p.vx) }, target, p.damage, p.stun, p.type);
        target.knockback += Math.sign(p.vx) * p.knockback;
        p.hit = true;
        emit(state, 'enemy_attack', { bossId: p.ownerEntityId, targetId: target.playerId, attack: p.type, projectileId: p.id });
      }
      if (!p.hit && p.age < p.life && p.x >= 0 && p.x <= 1200 && p.y > 0) keep.push(p);
      continue;
    }
    if (p.type === 'goonmil' || p.type === 'mischa') {
      const progress = Math.min(1, p.age / p.duration);
      p.x = p.startX + (p.targetX-p.startX)*progress;
      p.y = p.startY + (p.targetY-p.startY)*progress - (p.type === 'mischa' ? Math.sin(progress*Math.PI)*38 : 0);
      if (progress >= 1 && !p.hit) {
        p.hit = true;
        if (p.type === 'goonmil') state.areaEffects.push({ id: randomUUID(), ownerId:p.ownerId, type:'milk_puddle', x:p.targetX, y:0, radius:92, life:300, tick:0, damage:10, healing:10 });
        else {
          const target = state.enemies[0] || Object.values(state.players).find(x=>x.playerId!==p.ownerId);
          if (target) target.stun = Math.max(target.stun||0,120);
        }
        emit(state, 'projectile_hit', { projectileId:p.id, projectileType:p.type });
      }
      if (progress < 1) keep.push(p);
      continue;
    }
    p.vy -= (p.type === 'formula' ? .015 : (p.type === 'fruit' || p.type === 'cheese' ? .12 : .34)) * dt * 60;
    p.x += p.vx * dt * 60; p.y += p.vy * dt * 60;
    if (!p.exploded && (p.y <= 0 || Math.abs((state.enemies[0]?.x ?? p.targetX)-p.x)<30)) {
      p.exploded = true; p.life = 48;
      const target = state.mode === 'teams' ? state.enemies[0] : Object.values(state.players).find(x=>x.playerId!==p.ownerId);
      if (target && target.hp>0 && Math.abs(target.x-p.x)<p.radius) applyDirectDamage(state, state.players[p.ownerId] || {playerId:p.ownerId,facing:Math.sign(p.vx)}, target, p.damage, p.type==='football'?20:12, p.type);
      emit(state, 'projectile_hit', { projectileId:p.id, projectileType:p.type, targetId:target?.id || target?.playerId || null });
    }
    if (p.exploded) { p.life -= dt*60; if (p.life>0) keep.push(p); }
    else if (p.age<150 && p.x>=0 && p.x<=1200) keep.push(p);
  }
  state.projectiles = keep;
  const players = Object.values(state.players);
  for (const a of state.areaEffects) {
    a.life -= dt*60; a.tick += dt*60;
    while (a.tick >= 60 && a.life > 0) {
      a.tick -= 60;
      const boss = state.enemies[0];
      if (boss && boss.hp>0 && Math.abs(boss.x-a.x)<a.radius) applyDirectDamage(state, {playerId:a.ownerId,facing:1}, boss, a.damage, 0, 'milk_puddle');
      const healingTargets = state.mode === 'teams' ? players : players.filter(p => p.playerId === a.ownerId);
      for (const p of healingTargets) if (p.hp>0 && Math.abs(p.x-a.x)<a.radius) p.hp=Math.min(p.maxHp,p.hp+a.healing);
      emit(state, 'area_effect_updated', { effectId:a.id, life:a.life });
    }
  }
  state.areaEffects = state.areaEffects.filter(a=>a.life>0);
  state.clones = state.clones.filter(c => { c.life -= dt*60; return c.life>0 && c.hp>0; });
}

function stepClones(state, dt) {
  const frames = dt * 60;
  const targets = state.mode === 'teams' ? state.enemies : Object.values(state.players);
  for (const clone of state.clones) {
    if (clone.hp <= 0 || clone.life <= 0) continue;
    clone.cooldown = Math.max(0, (clone.cooldown || 0) - frames);
    clone.stun = Math.max(0, (clone.stun || 0) - frames);
    if (clone.knockback) {
      clone.x = clamp(clone.x + clone.knockback * frames, 0, 1200);
      clone.knockback *= Math.pow(.82, frames);
      if (Math.abs(clone.knockback) < .12) clone.knockback = 0;
    }
    const owner = state.players[clone.ownerId];
    const candidates = targets.filter(target => target.hp > 0 && !target.defeated &&
      (state.mode === 'teams' || target.playerId !== clone.ownerId));
    if (!owner || !candidates.length || clone.stun > 0) continue;
    const target = candidates.reduce((best, item) =>
      !best || Math.abs(item.x - clone.x) < Math.abs(best.x - clone.x) ? item : best, null);
    const dx = target.x - clone.x;
    clone.facing = dx >= 0 ? 1 : -1;
    if (!clone.attack && clone.cooldown <= 0) {
      if (Math.abs(dx) > 70) clone.x = clamp(clone.x + Math.sign(dx) * 2.8 * frames, 0, 1200);
      else {
        clone.attack = { type: 'box', frame: 0, duration: 25, hit: false };
        clone.cooldown = 48;
        emit(state, 'clone_attack_started', { cloneId: clone.id, ownerId: clone.ownerId, targetId: target.playerId || target.id });
      }
    }
    if (clone.attack) stepAttack(state, clone, [target]);
  }
  state.clones = state.clones.filter(clone => clone.life > 0 && clone.hp > 0);
}

function randomUnit(state) {
  let x = state.rngState >>> 0;
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  state.rngState = x >>> 0;
  return state.rngState / 4294967296;
}
function stepHearts(state, frames) {
  if (!state.hearts.length) {
    state.heartSpawnTimer -= frames;
    if (state.heartSpawnTimer <= 0) {
      state.hearts.push({ id: randomUUID(), x: 70 + randomUnit(state) * 1060, y: 48, phase: randomUnit(state) * Math.PI * 2 });
    }
  }
  if (!state.hearts.length) return;
  const remaining = [];
  for (const heart of state.hearts) {
    let collected = false;
    for (const player of Object.values(state.players)) {
      if (player.hp <= 0 || Math.abs(player.x - heart.x) >= 48 || Math.abs(player.y - heart.y) >= 75) continue;
      const before = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + Math.ceil(player.maxHp / 3));
      emit(state, 'heart_collected', { heartId: heart.id, playerId: player.playerId, healing: player.hp - before, hp: player.hp });
      state.heartSpawnTimer = 360 + randomUnit(state) * 420;
      collected = true;
      break;
    }
    if (!collected) remaining.push(heart);
  }
  state.hearts = remaining;
}
function advanceCampaign(state) {
  if (state.mode !== 'teams' || !state.enemies.length || state.enemies[0].hp > 0) return;
  const previous = state.enemies[0];
  if (!previous.defeated) { previous.defeated = true; emit(state, 'boss_defeated', { bossId: previous.id, boss: previous.kind, level: state.level }); }
  if (state.level >= BOSS_LEVELS.length) {
    state.status = 'finished';
    emit(state, 'match_finished', { result: 'win', level: state.level });
    return;
  }
  state.level += 1;
  const next = BOSS_LEVELS[state.level - 1];
  state.enemies = [{
    id: randomUUID(), kind: next.kind, level: state.level, targetId: null, aiDecision: 0, aiState: 'approach', hagridPhase: '', hagridTimer: 0, rollHitTargets: [], hagridSpellTargets: [],
    x: 900, y: 0, vx: 0, vy: 0, hp: next.hp, maxHp: next.hp,
    facing: -1, attack: null, cooldown: 0, specialCooldown: 0,
    stun: 0, knockback: 0, phase: 1, defeated: false
  }];
  for (const player of Object.values(state.players)) player.hp = Math.min(player.maxHp, player.hp + (state.level === 5 ? 55 : 40));
  emit(state, 'level_advanced', { level: state.level, bossId: state.enemies[0].id, boss: next.kind, previousBoss: previous.kind });
}
function stepAttack(state, attacker, targets, bossAttacker = false) {
  if (!attacker.attack) return;
  attacker.attack.frame += 1;
  const frame = attacker.attack.frame, type = attacker.attack.type;
  const active = type === 'box' ? frame >= 14 && frame <= 25
    : type === 'jump_kick' ? frame >= 14 && frame <= 30
    : type === 'kick' ? frame >= 10 && frame <= 22
    : frame >= 36 && frame <= 95;
  if (active && !attacker.attack.hit) {
    for (const target of targets) {
      if (target.hp > 0) { applyHit(state, attacker, target, type, bossAttacker); if (attacker.attack.hit) break; }
    }
  }
  if (attacker.attack.frame >= attacker.attack.duration) attacker.attack = null;
}
function chooseBossTarget(state, boss) {
  const living = Object.values(state.players).filter(p => p.hp > 0 && !p.defeated);
  if (!living.length) return null;
  const current = living.find(p => p.playerId === boss.targetId);
  const nearest = living.reduce((best, p) => !best || Math.abs(p.x - boss.x) < Math.abs(best.x - boss.x) ? p : best, null);
  const target = current && Math.abs(current.x - boss.x) <= Math.abs(nearest.x - boss.x) + 50 ? current : nearest;
  if (boss.targetId !== target.playerId) {
    boss.targetId = target.playerId;
    emit(state, 'boss_target_changed', { bossId: boss.id, targetId: target.playerId });
  }
  return target;
}
function bossProjectile(state, boss, target, type) {
  const data = type === 'formula'
    ? { vx: 4.4, vy: 2.2, damage: 16, stun: 12, knockback: 4, gravity: .015 }
    : type === 'fruit'
      ? { vx: 4.4, vy: 5.5, damage: 11, stun: 12, knockback: 4, gravity: .12 }
      : { vx: 5.2, vy: 2.2, damage: 21, stun: 22, knockback: 8, gravity: .12 };
  state.projectiles.push({
    id: randomUUID(), fromBoss: true, ownerId: null, ownerEntityId: boss.id,
    targetId: target.playerId, character: boss.kind, type,
    x: boss.x + boss.facing * 30, y: 105,
    vx: boss.facing * data.vx, vy: data.vy, gravity: data.gravity,
    damage: data.damage, stun: data.stun, knockback: data.knockback,
    age: 0, hit: false, life: 150
  });
  emit(state, 'enemy_special', { bossId: boss.id, boss: boss.kind, targetId: target.playerId, projectileId: state.projectiles.at(-1).id, projectileType: type });
}
function stepHagridAI(state, boss, target, frames) {
  const dx = target.x - boss.x, distance = Math.abs(dx);
  if (!boss.hagridPhase && boss.specialCooldown <= 0 && distance > 105 && distance < 440) {
    if (distance > 190 && (state.tick % 100) < 55) {
      boss.hagridPhase = 'spellCharge'; boss.hagridTimer = 54; boss.hagridSpellTargets = [];
      emit(state, 'enemy_special', { bossId: boss.id, boss: 'hagrid', ability: 'spell_charge' });
    } else {
      boss.hagridPhase = 'charge'; boss.hagridTimer = 48; boss.hagridDir = boss.facing; boss.rollHitTargets = [];
      emit(state, 'enemy_special', { bossId: boss.id, boss: 'hagrid', ability: 'roll_charge' });
    }
    boss.specialCooldown = 430; boss.cooldown = 58; boss.aiDecision = 58;
  }
  if (boss.hagridPhase === 'spellCharge') {
    boss.hagridTimer -= frames;
    if (boss.hagridTimer <= 0) {
      boss.hagridPhase = 'spellBurst'; boss.hagridTimer = 22;
      for (const player of Object.values(state.players)) {
        if (player.hp <= 0 || (boss.hagridSpellTargets || []).includes(player.playerId)) continue;
        if (Math.abs(player.x - boss.x) < 430 && Math.abs(player.y - boss.y) < 120) {
          boss.hagridSpellTargets.push(player.playerId);
          applyDirectDamage(state, boss, player, 30, 15, 'hagrid_spell');
          player.knockback += Math.sign(player.x - boss.x || boss.facing) * 5;
        }
      }
      emit(state, 'enemy_attack', { bossId: boss.id, boss: 'hagrid', attack: 'spell_burst' });
    }
  } else if (boss.hagridPhase === 'spellBurst') {
    boss.hagridTimer -= frames;
    if (boss.hagridTimer <= 0) { boss.hagridPhase = 'spellRecover'; boss.hagridTimer = 38; }
  } else if (boss.hagridPhase === 'spellRecover' || boss.hagridPhase === 'recover') {
    boss.hagridTimer -= frames;
    if (boss.hagridTimer <= 0) { boss.hagridPhase = ''; boss.cooldown = 22; boss.aiDecision = 12; }
  } else if (boss.hagridPhase === 'charge') {
    boss.hagridTimer -= frames;
    if (boss.hagridTimer <= 0) {
      boss.hagridPhase = 'roll'; boss.hagridTimer = 48; boss.rollHitTargets = [];
      emit(state, 'enemy_attack', { bossId: boss.id, boss: 'hagrid', attack: 'roll' });
    }
  } else if (boss.hagridPhase === 'roll') {
    boss.hagridTimer -= frames;
    boss.x = clamp(boss.x + boss.hagridDir * 6.3 * frames, 60, 1140);
    for (const player of Object.values(state.players)) {
      if (player.hp <= 0 || (boss.rollHitTargets || []).includes(player.playerId)) continue;
      if (Math.abs(player.x - boss.x) < 58 && Math.abs(player.y - boss.y) < 48) {
        boss.rollHitTargets.push(player.playerId);
        applyDirectDamage(state, boss, player, 29, 12, 'hagrid_roll');
        player.knockback += boss.hagridDir * 4.5;
      }
    }
    if (boss.x <= 60 || boss.x >= 1140) boss.hagridTimer = 0;
    if (boss.hagridTimer <= 0) { boss.hagridPhase = 'recover'; boss.hagridTimer = 42; }
  }
  if (boss.hagridPhase) return true;
  return false;
}
function stepBossAI(state, boss, dt) {
  const target = chooseBossTarget(state, boss);
  if (!target || boss.hp <= 0) return;
  const dx = target.x - boss.x, distance = Math.abs(dx), dir = dx >= 0 ? 1 : -1;
  boss.facing = dir;
  boss.aiDecision = Math.max(0, (boss.aiDecision || 0) - dt * 60);
  boss.specialCooldown = Math.max(0, boss.specialCooldown || 0);
  if (boss.stun > 0) { boss.aiState = 'recover'; return; }
  if (boss.kind === 'hagrid' && stepHagridAI(state, boss, target, dt * 60)) return;

  const profiles = {
    sahur: { range: 38, speed: 2.7, decision: 23, retreat: .7, specialRange: 45 },
    michelus: { range: 76, speed: 2.9, decision: 18, retreat: .55, specialRange: 155 },
    meienberger: { range: 74, speed: 2.9, decision: 18, retreat: .5, specialRange: 135 },
    siegenthaler: { range: 74, speed: 2.9, decision: 18, retreat: .5, specialRange: 135 }
  };
  const cfg = profiles[boss.kind] || profiles.meienberger;
  if (!boss.attack && boss.cooldown <= 0) {
    if (distance > cfg.range + 12) boss.x = clamp(boss.x + dir * cfg.speed * 1.14 * dt * 60, 0, 1200);
    else if (distance < cfg.range - 24) boss.x = clamp(boss.x - dir * cfg.retreat * dt * 60, 0, 1200);
    else {
      const useSpecial = boss.specialCooldown <= 0 && distance <= cfg.specialRange &&
        (boss.kind === 'sahur' || boss.kind === 'michelus' || boss.kind === 'meienberger' || boss.kind === 'siegenthaler');
      if (useSpecial && (boss.kind === 'meienberger' || boss.kind === 'siegenthaler')) {
        const type = boss.kind === 'meienberger' ? (state.tick % 2 ? 'formula' : 'fruit') : 'cheese';
        bossProjectile(state, boss, target, type);
        boss.specialCooldown = 600;
        boss.cooldown = 105;
      } else if (useSpecial && (boss.kind === 'sahur' || boss.kind === 'michelus')) {
        const damage = boss.kind === 'sahur' ? 5 : 22;
        applyDirectDamage(state, boss, target, damage, 7, 'special');
        boss.specialCooldown = 600;
        boss.cooldown = boss.kind === 'sahur' ? 230 : 58;
        emit(state, 'enemy_special', { bossId: boss.id, boss: boss.kind, targetId: target.playerId, damage });
      } else {
        const attackType = distance < cfg.range - 5 ? 'box' : 'kick';
        beginAttack(state, boss, attackType, true);
      }
    }
  }
  if (boss.attack) stepAttack(state, boss, [target], true);
  const ratio = boss.hp / boss.maxHp;
  if (ratio <= .65 && boss.phase < 2) { boss.phase = 2; boss.cooldown = 0; emit(state, 'boss_phase_changed', { bossId: boss.id, level: state.level, phase: 2, boss: boss.kind }); }
  if (ratio <= .30 && boss.phase < 3) { boss.phase = 3; boss.cooldown = 0; emit(state, 'boss_phase_changed', { bossId: boss.id, level: state.level, phase: 3, boss: boss.kind }); }
}
export function stepGameState(state, dt = 1 / TICK_RATE, now = Date.now()) {
  if (state.status !== 'running') return state;
  const frames = dt * 60;
  for (const player of Object.values(state.players)) {
    player.cooldown = Math.max(0, player.cooldown - frames);
    player.specialCooldown = Math.max(0, player.specialCooldown - frames);
    player.mbappeTimer = Math.max(0, (player.mbappeTimer || 0) - frames);
    player.stun = Math.max(0, player.stun - frames);
    player.vx = player.input.moveX * (player.mbappeTimer > 0 ? 612 : 204);
    if (player.input.actions.includes('jump') && player.grounded) { player.vy = 650; player.grounded = false; }
    if (player.stun <= 0) player.x = clamp(player.x + player.vx * dt, 0, 1200);
    if (!player.grounded) {
      player.vy -= 1800 * dt;
      player.y = Math.max(0, player.y + player.vy * dt);
      if (player.y === 0) { player.vy = 0; player.grounded = true; }
    }
    player.facing = player.input.moveX === 0 ? player.facing : Math.sign(player.input.moveX);
    if (player.knockback) { player.x = clamp(player.x + player.knockback * frames, 0, 1200); player.knockback *= Math.pow(.82, frames); if (Math.abs(player.knockback) < .12) player.knockback = 0; }
    for (const action of player.input.actions.splice(0)) {
      if (action === 'jump') continue;
      if (action === 'box' || action === 'kick' || action === 'special') beginAttack(state, player, action);
    }
    if (player.attack) {
      const targets = state.mode === 'teams' ? state.enemies : Object.values(state.players).filter(p => p.playerId !== player.playerId);
      stepAttack(state, player, targets);
    }
  }
  stepProjectiles(state, dt);
  stepClones(state, dt);
  stepHearts(state, frames);
  for (const enemy of state.enemies) {
    enemy.cooldown = Math.max(0, enemy.cooldown - frames);
    enemy.specialCooldown = Math.max(0, (enemy.specialCooldown || 0) - frames);
    enemy.stun = Math.max(0, enemy.stun - frames);
    if (enemy.knockback) { enemy.x = clamp(enemy.x + enemy.knockback * frames, 0, 1200); enemy.knockback *= Math.pow(.82, frames); }
    stepBossAI(state, enemy, dt);
  }
  if (state.mode === 'teams') advanceCampaign(state);
  if (state.mode === 'duel' && Object.values(state.players).filter(p => p.hp > 0).length <= 1) {
    state.status = 'finished';
    const winner = Object.values(state.players).find(p => p.hp > 0);
    emit(state, 'match_finished', { result: winner?.playerId || 'draw' });
  }
  if (state.mode === 'teams' && Object.values(state.players).every(p => p.hp <= 0)) {
    state.status = 'finished';
    emit(state, 'match_finished', { result: 'loss', level: state.level });
  }
  state.tick += 1;
  state.updatedAt = now;
  return state;
}

export function createSnapshot(state) {
  return {
    type: 'game_snapshot', matchId: state.matchId, seq: state.tick, tick: state.tick,
    serverTime: state.updatedAt, status: state.status, mode: state.mode, level: state.level,
    players: Object.values(state.players).map(p => ({
      playerId: p.playerId, character: p.character, entityId: p.entityId, inputSeq: p.lastInputSeq,
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp,
      facing: p.facing, grounded: p.grounded, connected: p.connected,
      attack: p.attack, stun: p.stun, specialCooldown: p.specialCooldown, baguetteReady: p.baguetteReady, mbappeTimer: p.mbappeTimer
    })),
    enemies: state.enemies.map(e => ({
      id: e.id, kind: e.kind, level: e.level, x: e.x, y: e.y,
      hp: e.hp, maxHp: e.maxHp, facing: e.facing, attack: e.attack,
      phase: e.phase, stun: e.stun, targetId: e.targetId, hagridPhase: e.hagridPhase, hagridTimer: e.hagridTimer, hagridDir: e.hagridDir, cooldown: e.cooldown, specialCooldown: e.specialCooldown, aiState: e.aiState
    })),
    projectiles: state.projectiles, areaEffects: state.areaEffects,
    clones: state.clones.map(c => ({ id:c.id, ownerId:c.ownerId, kind:c.kind, x:c.x, y:c.y, hp:c.hp, maxHp:c.maxHp, life:c.life, side:c.side, facing:c.facing, attack:c.attack, cooldown:c.cooldown, stun:c.stun, defeated:c.defeated })),
    hearts: state.hearts, events: state.lastCombatEvents
  };
}

export class MatchManager {
  constructor({ tickRate = TICK_RATE, onSnapshot = () => {} } = {}) {
    this.matches = new Map();
    this.tickMs = 1000 / tickRate;
    this.onSnapshot = onSnapshot;
    this.timers = new Map();
  }
  getOrCreate(options) {
    const existing = this.matches.get(options.matchId);
    if (existing) return existing;
    const members = Array.isArray(options.members) ? options.members : [];
    const saved = options.initialState;
    const savedPlayers = saved?.players && typeof saved.players === 'object' ? saved.players : null;
    const canRestore = Boolean(
      saved && saved.matchId === options.matchId && saved.mode === options.mode &&
      saved.status === 'running' && Number.isSafeInteger(saved.tick) && saved.tick >= 0 &&
      savedPlayers && Object.keys(savedPlayers).length === members.length &&
      members.every(member => {
        const id = String(member.profile_id || member.userId || '');
        return id && savedPlayers[id] && savedPlayers[id].character === String(member.character || 'backu');
      }) &&
      Array.isArray(saved.enemies) && Array.isArray(saved.projectiles) &&
      Array.isArray(saved.areaEffects) && Array.isArray(saved.clones) && Array.isArray(saved.hearts)
    );
    const state = canRestore ? saved : createGameState(options);
    if (canRestore) {
      state.events = Array.isArray(state.events) ? state.events : [];
      state.lastCombatEvents = Array.isArray(state.lastCombatEvents) ? state.lastCombatEvents : [];
      state.updatedAt = Date.now();
      for (const player of Object.values(state.players)) {
        player.connected = false;
        player.input = { moveX: 0, moveY: 0, actions: [] };
        player.vx = 0;
      }
    }
    this.matches.set(options.matchId, state);
    const timer = setInterval(() => {
      if (state.status !== 'running') {
        this.onSnapshot(state);
        clearInterval(timer);
        this.timers.delete(options.matchId);
        return;
      }
      stepGameState(state, this.tickMs / 1000);
      if (state.status !== 'running' || state.tick % SNAPSHOT_INTERVAL_TICKS === 0) this.onSnapshot(state);
      if (state.status !== 'running') {
        clearInterval(timer);
        this.timers.delete(options.matchId);
      }
    }, this.tickMs);
    this.timers.set(options.matchId, timer);
    timer.unref?.();
    return state;
  }
  get(matchId) { return this.matches.get(matchId) || null; }
  markConnected(matchId, userId, connected) {
    const player = this.get(matchId)?.players[userId];
    if (!player) return false;
    player.connected = Boolean(connected);
    return true;
  }
  remove(matchId) {
    const timer = this.timers.get(matchId);
    if (timer) clearInterval(timer);
    this.timers.delete(matchId);
    return this.matches.delete(matchId);
  }
  close() { for (const id of this.matches.keys()) this.remove(id); }
}
