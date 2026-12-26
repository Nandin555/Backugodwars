import { randomUUID } from 'node:crypto';

export const TICK_RATE = 20;
export const SNAPSHOT_INTERVAL_TICKS = 2;
const MAX_PLAYERS = 4;
const MAX_INPUT_SEQ_GAP = 120;
const ACTIONS = new Set(['move', 'jump', 'box', 'kick', 'special']);

export function createGameState({ matchId, mode = 'duel', seed = 1, members = [], now = Date.now() }) {
  if (!matchId || typeof matchId !== 'string') throw new TypeError('MATCH_ID_REQUIRED');
  if (!Array.isArray(members) || members.length < 1 || members.length > MAX_PLAYERS) throw new TypeError('INVALID_MATCH_MEMBERS');
  const seen = new Set();
  const players = {};
  for (const member of members) {
    const id = String(member.profile_id || member.userId || '');
    if (!id || seen.has(id)) throw new TypeError('INVALID_OR_DUPLICATE_PLAYER');
    seen.add(id);
    players[id] = {
      playerId: id,
      character: String(member.character || 'backu').slice(0, 32),
      entityId: randomUUID(),
      x: 220 + Object.keys(players).length * 180,
      y: 0,
      vx: 0,
      vy: 0,
      hp: 1000,
      maxHp: 1000,
      facing: 1,
      grounded: true,
      input: { moveX: 0, moveY: 0, actions: [] },
      lastInputSeq: 0,
      connected: false
    };
  }
  return {
    matchId, mode, seed: Number.isFinite(Number(seed)) ? Number(seed) : 1,
    status: 'running', createdAt: now, updatedAt: now, tick: 0,
    players, enemies: [], projectiles: [], events: []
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
  if (message.seq <= player.lastInputSeq || message.seq - player.lastInputSeq > MAX_INPUT_SEQ_GAP) return { ok: false, error: 'INVALID_SEQUENCE' };
  player.lastInputSeq = message.seq;
  player.input.moveX = message.input.moveX ?? 0;
  player.input.moveY = message.input.moveY ?? 0;
  if (message.input.action) player.input.actions = [...player.input.actions.slice(-3), message.input.action];
  return { ok: true };
}

export function stepGameState(state, dt = 1 / TICK_RATE, now = Date.now()) {
  if (state.status !== 'running') return state;
  for (const player of Object.values(state.players)) {
    player.vx = player.input.moveX * 260;
    if (player.input.actions.includes('jump') && player.grounded) { player.vy = 650; player.grounded = false; }
    if (!player.grounded) {
      player.vy -= 1800 * dt;
      player.y = Math.max(0, player.y + player.vy * dt);
      if (player.y === 0) { player.vy = 0; player.grounded = true; }
    }
    player.x = Math.max(0, Math.min(1200, player.x + player.vx * dt));
    player.facing = player.input.moveX === 0 ? player.facing : Math.sign(player.input.moveX);
    player.input.actions = [];
  }
  state.tick += 1;
  state.updatedAt = now;
  return state;
}

export function createSnapshot(state) {
  return {
    type: 'game_snapshot', matchId: state.matchId, seq: state.tick, tick: state.tick,
    serverTime: state.updatedAt, status: state.status, mode: state.mode,
    players: Object.values(state.players).map(p => ({
      playerId: p.playerId, character: p.character, entityId: p.entityId,
      x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, maxHp: p.maxHp,
      facing: p.facing, grounded: p.grounded, connected: p.connected
    })),
    enemies: state.enemies, projectiles: state.projectiles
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
