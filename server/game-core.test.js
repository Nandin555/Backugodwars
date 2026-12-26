import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState, applyPlayerInput, createSnapshot, stepGameState, MatchManager } from './game-core.js';

const members = [
  { profile_id: 'player-a', character: 'backu' },
  { profile_id: 'player-b', character: 'lorenzo' }
];

test('creates one shared match state with unique player entities', () => {
  const state = createGameState({ matchId: 'match-1', members, seed: 42 });
  assert.equal(state.matchId, 'match-1');
  assert.equal(Object.keys(state.players).length, 2);
  assert.notEqual(state.players['player-a'].entityId, state.players['player-b'].entityId);
  assert.equal(state.players['player-b'].character, 'lorenzo');
});

test('rejects invalid inputs, unknown players, stale and excessive sequences', () => {
  const state = createGameState({ matchId: 'match-1', members });
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-1', seq: 1, input: { moveX: 4 } }).ok, false);
  assert.equal(applyPlayerInput(state, 'outsider', { type: 'player_input', matchId: 'match-1', seq: 1, input: { moveX: 1 } }).error, 'PLAYER_NOT_IN_MATCH');
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-1', seq: 1, input: { moveX: 1 } }).ok, true);
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-1', seq: 1, input: { moveX: 0 } }).error, 'INVALID_SEQUENCE');
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-1', seq: 500, input: { moveX: 0 } }).error, 'INVALID_SEQUENCE');
});

test('server tick applies movement and snapshot contains authoritative state', () => {
  const state = createGameState({ matchId: 'match-1', members });
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-1', seq: 1, input: { moveX: 1 } }).ok, true);
  stepGameState(state, 0.05, 1234);
  const snapshot = createSnapshot(state);
  assert.equal(snapshot.tick, 1);
  assert.equal(snapshot.serverTime, 1234);
  assert.equal(snapshot.players.find(p => p.playerId === 'player-a').x, 233);
});

test('manager prevents duplicate match instances and supports reconnect state', () => {
  const manager = new MatchManager();
  const a = manager.getOrCreate({ matchId: 'match-1', members });
  const b = manager.getOrCreate({ matchId: 'match-1', members: [members[1]] });
  assert.equal(a, b);
  assert.equal(manager.markConnected('match-1', 'player-a', true), true);
  assert.equal(manager.get('match-1').players['player-a'].connected, true);
  manager.close();
});

test('server tick simulates jump input and returns player to the ground', () => {
  const state = createGameState({ matchId: 'match-jump', members });
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'match-jump', seq: 1, input: { moveX: 0, action: 'jump' } }).ok, true);
  stepGameState(state, 0.05, 1234);
  const player = state.players['player-a'];
  assert.equal(player.grounded, false);
  assert.ok(player.y > 0);
  assert.ok(player.vy > 0);
});
