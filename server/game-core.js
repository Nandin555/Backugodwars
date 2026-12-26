import { randomUUID } from 'node:crypto';

export const TICK_RATE = 20;
export const SNAPSHOT_INTERVAL_TICKS = 2;
const MAX_PLAYERS = 4;
const MAX_INPUT_SEQ_GAP = 120;
const ACTIONS = new Set(['move', 'jump', 'box', 'kick', 'special']);
const PLAYER_HP = { basile: 115 };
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
  if (!Array.isArray(members) || members.length < 1 || members.length > MAX_PLAYERS) throw new TypeError('INVALID_MATCH_MEMBERS');
  const seen = new Set();
  const players = {};
  for (const member of members) {
    const id = String(member.profile_id || member.userId || '');
    if (!id || seen.has(id)) throw new TypeError('INVALID_OR_DUPLICATE_PLAYER');
    seen.add(id);
    const character = String(member.character || 'backu').slice(0, 32);
    const hp = characterHp(character);
    players[id] = {
      playerId: id, character, entityId: randomUUID(),
      x: 220 + Object.keys(players).length * 180, y: 0, vx: 0, vy: 0,
      hp, maxHp: hp, facing: 1, grounded: true,
      input: { moveX: 0, moveY: 0, actions: [] }, lastInputSeq: 0,
      connected: false, attack: null, cooldown: 0, specialCooldown: 0,
      stun: 0, knockback: 0, defeated: false
    };
  }
  const cooperative = mode === 'teams';
  const firstBoss = cooperative ? BOSS_LEVELS[0] : null;
  const enemies = firstBoss ? [{
    id: randomUUID(), kind: firstBoss.kind, level: 1,
    x: 900, y: 0, vx: 0, vy: 0, hp: firstBoss.hp, maxHp: firstBoss.hp,
    facing: -1, attack: null, cooldown: 0, specialCooldown: 0,
    stun: 0, knockback: 0, phase: 1, defeated: false
  }] : [];
  return {
    matchId, mode, seed: Number.isFinite(Number(seed)) ? Number(seed) : 1,
    status: 'running', createdAt: now, updatedAt: now, tick: 0,
    players, enemies, projectiles: [], events: [], level: cooperative ? 1 : 0,
    nextEventId: 1, lastCombatEvents: []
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
  if (type === 'special') {
    emit(state, 'special_unavailable', { ownerId: fighter.playerId || null, character: fighter.character || fighter.kind });
    return false;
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
  return damage;
}
function applyHit(state, attacker, target, type, bossAttacker = false) {
  if (!target || target.hp <= 0 || attacker.attack?.hit) return;
  const reach = (attacker.kind || attacker.character) === 'hagrid' ? 132
    : (attacker.kind || attacker.character) === 'michelus' ? (type === 'special' ? 165 : 115)
    : type === 'special' ? 145 : type === 'kick' ? 102 : 78;
  const dx = target.x - attacker.x;
  if (Math.abs(dx) > reach || Math.abs(target.y - attacker.y) > 65) return;
  if (Math.sign(dx || attacker.facing) !== (attacker.facing || 1)) return;
  const damage = damageFor(attacker, type, bossAttacker);
  const previousHp = target.hp;
  target.hp = Math.max(0, target.hp - damage);
  target.stun = 7;
  target.knockback = (target.knockback || 0) + (attacker.facing || 1) * (type === 'jump_kick' ? 4.2 : type === 'kick' ? 2.8 : 1.8);
  attacker.attack.hit = true;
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
function advanceCampaign(state) {
  if (state.mode !== 'teams' || !state.enemies.length || state.enemies[0].hp > 0) return;
  const previous = state.enemies[0];
  if (state.level >= BOSS_LEVELS.length) {
    state.status = 'finished';
    emit(state, 'match_finished', { result: 'win', level: state.level });
    return;
  }
  state.level += 1;
  const next = BOSS_LEVELS[state.level - 1];
  state.enemies = [{
    id: randomUUID(), kind: next.kind, level: state.level,
    x: 900, y: 0, vx: 0, vy: 0, hp: next.hp, maxHp: next.hp,
    facing: -1, attack: null, cooldown: 0, specialCooldown: 0,
    stun: 0, knockback: 0, phase: 1, defeated: false
  }];
  for (const player of Object.values(state.players)) player.hp = Math.min(player.maxHp, player.hp + (state.level === 5 ? 55 : 40));
  emit(state, 'boss_phase', { level: state.level, boss: next.kind, previousBoss: previous.kind });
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
function stepBossAI(state, boss, dt) {
  const living = Object.values(state.players).filter(p => p.hp > 0);
  if (!living.length) return;
  const target = living.reduce((best, p) => !best || Math.abs(p.x - boss.x) < Math.abs(best.x - boss.x) ? p : best, null);
  const dx = target.x - boss.x, distance = Math.abs(dx);
  boss.facing = dx >= 0 ? 1 : -1;
  if (!boss.attack && boss.cooldown <= 0 && boss.stun <= 0) {
    if (distance > 82) boss.x += Math.sign(dx) * 2.9 * 3;
    else beginAttack(state, boss, distance < 72 ? 'box' : 'kick', true);
  }
  if (boss.attack) stepAttack(state, boss, living, true);
  if (boss.hp / boss.maxHp <= .65 && boss.phase < 2) { boss.phase = 2; boss.cooldown = 0; emit(state, 'boss_phase', { level: state.level, phase: 2, boss: boss.kind }); }
  if (boss.hp / boss.maxHp <= .30 && boss.phase < 3) { boss.phase = 3; boss.cooldown = 0; emit(state, 'boss_phase', { level: state.level, phase: 3, boss: boss.kind }); }
}
export function stepGameState(state, dt = 1 / TICK_RATE, now = Date.now()) {
  if (state.status !== 'running') return state;
  const frames = dt * 60;
  for (const player of Object.values(state.players)) {
    player.cooldown = Math.max(0, player.cooldown - frames);
    player.specialCooldown = Math.max(0, player.specialCooldown - frames);
    player.stun = Math.max(0, player.stun - frames);
    player.vx = player.input.moveX * 260;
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
  for (const enemy of state.enemies) {
    enemy.cooldown = Math.max(0, enemy.cooldown - frames);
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
      playerId: p.playerId, character: p.character, entityId: p.entityId,
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp,
      facing: p.facing, grounded: p.grounded, connected: p.connected,
      attack: p.attack, stun: p.stun, specialCooldown: p.specialCooldown
    })),
    enemies: state.enemies.map(e => ({
      id: e.id, kind: e.kind, level: e.level, x: e.x, y: e.y,
      hp: e.hp, maxHp: e.maxHp, facing: e.facing, attack: e.attack,
      phase: e.phase, stun: e.stun
    })),
    events: state.lastCombatEvents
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
    const state = createGameState(options);
    this.matches.set(options.matchId, state);
    this.timers.set(options.matchId, setInterval(() => {
      stepGameState(state, this.tickMs / 1000);
      if (state.tick % SNAPSHOT_INTERVAL_TICKS === 0) this.onSnapshot(state);
    }, this.tickMs));
    this.timers.get(options.matchId).unref?.();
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
