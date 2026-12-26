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
  assert.equal(snapshot.players.find(p => p.playerId === 'player-a').x, 230.2);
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

test('manager restores persisted combat state and clears stale player input', () => {
  const original = createGameState({ matchId: 'match-restore', mode: 'teams', members, seed: 91 });
  original.tick = 240;
  original.players['player-a'].x = 735;
  original.players['player-a'].hp = 83;
  original.players['player-a'].input = { moveX: 1, moveY: 0, actions: ['kick'] };
  original.players['player-a'].lastInputSeq = 19;
  original.players['player-a'].connected = true;
  original.enemies[0].hp = 177;
  const persisted = JSON.parse(JSON.stringify(original));
  const manager = new MatchManager();
  const restored = manager.getOrCreate({
    matchId: 'match-restore', mode: 'teams', seed: 91, members,
    initialState: persisted
  });
  assert.equal(restored.tick, 240);
  assert.equal(restored.players['player-a'].x, 735);
  assert.equal(restored.players['player-a'].hp, 83);
  assert.equal(restored.enemies[0].hp, 177);
  assert.deepEqual(restored.players['player-a'].input, { moveX: 0, moveY: 0, actions: [] });
  assert.equal(restored.players['player-a'].connected, false);
  assert.equal(createSnapshot(restored).players.find(p => p.playerId === 'player-a').inputSeq, 19);
  assert.equal(applyPlayerInput(restored, 'player-a', {
    type: 'player_input', matchId: 'match-restore', seq: 20, input: { moveX: 0 }
  }).ok, true);
  manager.close();
});

test('manager rejects a persisted state belonging to a different match', () => {
  const persisted = createGameState({ matchId: 'another-match', mode: 'duel', members });
  const manager = new MatchManager();
  const state = manager.getOrCreate({
    matchId: 'match-new', mode: 'duel', members, initialState: persisted
  });
  assert.equal(state.matchId, 'match-new');
  assert.equal(state.tick, 0);
  manager.close();
});

test('server resolves a box hit and applies authoritative damage once', () => {
  const state = createGameState({ matchId: 'combat-box', mode: 'duel', members });
  state.players['player-a'].x = 300;
  state.players['player-b'].x = 350;
  assert.equal(applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-box', seq: 1, input: { moveX: 0, action: 'box' } }).ok, true);
  for (let i = 0; i < 16; i++) stepGameState(state, 1 / 60, 2000 + i);
  assert.equal(state.players['player-b'].hp, 141);
  assert.equal(state.players['player-b'].stun > 0, true);
  assert.equal(state.lastCombatEvents.filter(e => e.type === 'combat_event' && e.event === 'hit').length, 1);
});

test('server routes character special input through the authoritative ability handler', () => {
  const state = createGameState({ matchId: 'combat-special', mode: 'duel', members });
  state.players['player-a'].x = 300;
  state.players['player-b'].x = 350;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-special', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  assert.equal(state.players['player-b'].hp, 114);
  assert.equal(state.players['player-a'].specialCooldown, 600);
});

test('server preserves double damage for jump-kicks', () => {
  const state = createGameState({ matchId: 'combat-jumpkick', mode: 'duel', members });
  const attacker = state.players['player-a'];
  attacker.x = 300; attacker.y = 40; attacker.grounded = false;
  state.players['player-b'].x = 350;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-jumpkick', seq: 1, input: { action: 'kick' } });
  for (let i = 0; i < 20; i++) stepGameState(state, 1 / 60);
  assert.equal(attacker.attack?.type, 'jump_kick');
  assert.equal(state.players['player-b'].hp, 116);
});

test('server rejects an out-of-range attack without changing HP', () => {
  const state = createGameState({ matchId: 'combat-range', mode: 'duel', members });
  state.players['player-a'].x = 100;
  state.players['player-b'].x = 500;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-range', seq: 1, input: { action: 'kick' } });
  for (let i = 0; i < 20; i++) stepGameState(state, 1 / 60);
  assert.equal(state.players['player-b'].hp, 150);
});

test('co-op match has one shared boss and server-owned boss damage', () => {
  const state = createGameState({ matchId: 'combat-coop', mode: 'teams', members });
  assert.equal(state.enemies.length, 1);
  const boss = state.enemies[0];
  state.players['player-a'].x = 840;
  boss.x = 890;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-coop', seq: 1, input: { action: 'kick' } });
  for (let i = 0; i < 20; i++) stepGameState(state, 1 / 60);
  assert.ok(boss.hp < boss.maxHp);
  assert.equal(createSnapshot(state).enemies.length, 1);
});

test('boss defeat advances the shared campaign and heals all players', () => {
  const state = createGameState({ matchId: 'combat-level', mode: 'teams', members });
  state.players['player-a'].hp = 80;
  state.players['player-b'].hp = 90;
  state.enemies[0].hp = 0;
  stepGameState(state, 1 / 20);
  assert.equal(state.level, 2);
  assert.equal(state.enemies[0].kind, 'michelus');
  assert.equal(state.players['player-a'].hp, 120);
  assert.equal(state.players['player-b'].hp, 130);
});

test('defeated duel player cannot keep attacking and match finishes', () => {
  const state = createGameState({ matchId: 'combat-finish', mode: 'duel', members });
  state.players['player-b'].hp = 1;
  state.players['player-a'].x = 300;
  state.players['player-b'].x = 350;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'combat-finish', seq: 1, input: { action: 'kick' } });
  for (let i = 0; i < 20; i++) stepGameState(state, 1 / 60);
  assert.equal(state.players['player-b'].hp, 0);
  assert.equal(state.status, 'finished');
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

test('Backu special applies the original 36 damage within its 220 range', () => {
  const state = createGameState({ matchId: 'special-backu', mode: 'duel', members });
  state.players['player-a'].x = 300; state.players['player-b'].x = 450;
  applyPlayerInput(state, 'player-a', { type:'player_input', matchId:'special-backu', seq:1, input:{ action:'special' } });
  stepGameState(state, 1/20);
  assert.equal(state.players['player-b'].hp, 114);
  assert.equal(state.players['player-a'].specialCooldown, 600);
});

test('Timo arms baguette and the next box receives original tenfold damage', () => {
  const roster=[{profile_id:'player-a',character:'timo'},{profile_id:'player-b',character:'backu'}];
  const state=createGameState({matchId:'special-timo',mode:'duel',members:roster});
  state.players['player-a'].x=300;state.players['player-b'].x=400;
  applyPlayerInput(state,'player-a',{type:'player_input',matchId:'special-timo',seq:1,input:{action:'special'}});
  stepGameState(state,1/20);
  assert.equal(state.players['player-a'].baguetteReady,true);
  applyPlayerInput(state,'player-a',{type:'player_input',matchId:'special-timo',seq:2,input:{action:'box'}});
  for(let i=0;i<16;i++)stepGameState(state,1/20);
  assert.equal(state.players['player-b'].hp,60);
  assert.equal(state.players['player-a'].specialCooldown,555);
});

test('Basile special creates two shared clones with original HP and lifetime', () => {
  const roster=[{profile_id:'player-a',character:'basile'},{profile_id:'player-b',character:'backu'}];
  const state=createGameState({matchId:'special-basile',mode:'duel',members:roster});
  applyPlayerInput(state,'player-a',{type:'player_input',matchId:'special-basile',seq:1,input:{action:'special'}});
  stepGameState(state,1/20);
  assert.equal(state.clones.length,2);
  assert.deepEqual(state.clones.map(c=>c.hp),[20,20]);
  assert.deepEqual(state.clones.map(c=>c.life),[597,597]);
});

test('Basile clones autonomously approach and attack the shared co-op boss', () => {
  const roster = [{ profile_id: 'player-a', character: 'basile' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'basile-clone-ai', mode: 'teams', members: roster });
  state.players['player-a'].x = 220;
  state.enemies[0].x = 500;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'basile-clone-ai', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  const initialBossHp = state.enemies[0].hp;
  for (let i = 0; i < 180; i++) stepGameState(state, 1 / 20);
  assert.equal(state.clones.length, 2);
  assert.ok(state.clones.some(clone => clone.attack || clone.x > 300));
  assert.ok(state.enemies[0].hp < initialBossHp);
  assert.equal(createSnapshot(state).clones.length, 2);
});

test('Hussein special activates the original 300-frame speed boost', () => {
  const roster=[{profile_id:'player-a',character:'hussein'},{profile_id:'player-b',character:'backu'}];
  const state=createGameState({matchId:'special-hussein',mode:'duel',members:roster});
  applyPlayerInput(state,'player-a',{type:'player_input',matchId:'special-hussein',seq:1,input:{action:'special'}});
  stepGameState(state,1/20);
  assert.equal(state.players['player-a'].mbappeTimer,300);
  assert.equal(state.players['player-a'].specialCooldown,600);
});

test('Goonmil creates one shared five-second milk puddle with original 10-point ticks', () => {
  const roster=[{profile_id:'player-a',character:'goonmil'},{profile_id:'player-b',character:'backu'}];
  const state=createGameState({matchId:'special-goonmil',mode:'teams',members:roster});
  state.enemies[0].x=300;state.enemies[0].stun=1000;state.players['player-a'].x=220;
  applyPlayerInput(state,'player-a',{type:'player_input',matchId:'special-goonmil',seq:1,input:{action:'special'}});
  for(let i=0;i<10;i++)stepGameState(state,1/20);
  assert.equal(state.areaEffects.length,1);
  assert.equal(state.areaEffects[0].radius,92);
  assert.equal(state.areaEffects[0].life,297);
  state.players['player-a'].hp=100;
  for(let i=0;i<20;i++)stepGameState(state,1/20);
  assert.equal(state.players['player-a'].hp,110);
  assert.equal(state.enemies[0].hp,250);
});

test('co-op boss selects and changes a shared living target', () => {
  const state=createGameState({matchId:'boss-targets',mode:'teams',members});
  const boss=state.enemies[0];
  boss.x=500;
  state.players['player-a'].x=250;
  state.players['player-b'].x=420;
  stepGameState(state,1/20);
  assert.equal(boss.targetId,'player-b');
  state.players['player-a'].x=495;
  stepGameState(state,1/20);
  assert.equal(boss.targetId,'player-a');
  assert.ok(state.lastCombatEvents.some(e=>e.type==='boss_target_changed'&&e.targetId==='player-a'));
});

test('boss phase transitions are authoritative and emitted once', () => {
  const state=createGameState({matchId:'boss-phases',mode:'teams',members});
  const boss=state.enemies[0];
  boss.hp=160;
  stepGameState(state,1/20);
  assert.equal(boss.phase,2);
  assert.equal(state.lastCombatEvents.filter(e=>e.type==='boss_phase_changed'&&e.phase===2).length,1);
  boss.hp=70;
  stepGameState(state,1/20);
  assert.equal(boss.phase,3);
  assert.equal(state.lastCombatEvents.filter(e=>e.type==='boss_phase_changed'&&e.phase===3).length,1);
});

test('Meienberger boss creates one server-owned formula or fruit projectile', () => {
  const state=createGameState({matchId:'boss-meienberger',mode:'teams',members});
  const boss=state.enemies[0];
  boss.kind='meienberger';boss.x=300;boss.specialCooldown=0;
  state.players['player-a'].x=380;
  state.players['player-b'].x=900;
  stepGameState(state,1/20);
  assert.equal(state.projectiles.length,1);
  assert.ok(['formula','fruit'].includes(state.projectiles[0].type));
  assert.equal(state.projectiles[0].fromBoss,true);
  assert.equal(state.projectiles[0].targetId,'player-a');
});

test('Hagrid roll is one shared attack and applies original 29 damage once per target', () => {
  const state=createGameState({matchId:'boss-hagrid-roll',mode:'teams',members});
  const boss=state.enemies[0];
  boss.kind='hagrid';boss.x=300;boss.hagridPhase='roll';boss.hagridTimer=48;boss.hagridDir=1;
  state.players['player-a'].x=330;state.players['player-b'].x=900;
  stepGameState(state,1/20);
  assert.equal(state.players['player-a'].hp,121);
  assert.equal(state.lastCombatEvents.filter(e=>e.type==='combat_event'&&e.attackType==='hagrid_roll').length,1);
  for(let i=0;i<3;i++)stepGameState(state,1/20);
  assert.equal(state.players['player-a'].hp,121);
});

test('Hagrid spell burst applies original 30 damage to all players in range once', () => {
  const state=createGameState({matchId:'boss-hagrid-spell',mode:'teams',members});
  const boss=state.enemies[0];
  boss.kind='hagrid';boss.x=300;boss.hagridPhase='spellCharge';boss.hagridTimer=1;
  state.players['player-a'].x=350;state.players['player-b'].x=500;
  stepGameState(state,1/20);
  assert.equal(state.players['player-a'].hp,120);
  assert.equal(state.players['player-b'].hp,120);
  assert.equal(boss.hagridPhase,'spellBurst');
});

test('boss defeat advances campaign only once and creates one next boss', () => {
  const state=createGameState({matchId:'boss-advance-once',mode:'teams',members});
  const defeatedId=state.enemies[0].id;
  state.enemies[0].hp=0;
  stepGameState(state,1/20);
  const nextId=state.enemies[0].id;
  assert.equal(state.level,2);
  assert.notEqual(nextId,defeatedId);
  stepGameState(state,1/20);
  assert.equal(state.level,2);
  assert.equal(state.enemies.length,1);
  assert.equal(state.enemies[0].id,nextId);
});

test('boss snapshot exposes shared target, phase and special state for reconnect', () => {
  const state=createGameState({matchId:'boss-resync',mode:'teams',members});
  const boss=state.enemies[0];
  boss.targetId='player-b';boss.phase=2;boss.hagridPhase='roll';boss.hagridTimer=20;
  const snap=createSnapshot(state);
  assert.equal(snap.enemies[0].targetId,'player-b');
  assert.equal(snap.enemies[0].phase,2);
  assert.equal(snap.enemies[0].hagridPhase,'roll');
  assert.equal(snap.enemies[0].hagridTimer,20);
});


test('shared heart pickups spawn on the server and heal one third of max HP', () => {
  const state = createGameState({ matchId: 'shared-heart', mode: 'teams', members, seed: 17 });
  state.players['player-a'].hp = 60;
  state.heartSpawnTimer = 1;
  stepGameState(state, 1 / 60);
  assert.equal(state.hearts.length, 1);
  state.players['player-a'].x = state.hearts[0].x;
  stepGameState(state, 1 / 60);
  assert.equal(state.players['player-a'].hp, 110);
  assert.equal(state.hearts.length, 0);
  assert.ok(state.lastCombatEvents.some(e => e.type === 'heart_collected' && e.playerId === 'player-a' && e.healing === 50));
});

test('Goonmil milk projectile starts at the original low hand position', () => {
  const roster = [{ profile_id: 'player-a', character: 'goonmil' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'goonmil-origin', mode: 'teams', members: roster });
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'goonmil-origin', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  assert.equal(state.projectiles.length, 1);
  assert.equal(state.projectiles[0].startY, 48);
  assert.ok(state.projectiles[0].y < 48 && state.projectiles[0].y > 0);
});

test('Lorenzo football projectile uses the original gravity', () => {
  const roster = [{ profile_id: 'player-a', character: 'lorenzo' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'lorenzo-physics', mode: 'duel', members: roster });
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'lorenzo-physics', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 60);
  assert.ok(Math.abs(state.projectiles[0].vy - 7.06) < 0.001);
});


test('four-player co-op shares one authoritative boss and all player snapshots', () => {
  const four = [
    { profile_id: 'player-a', character: 'backu' },
    { profile_id: 'player-b', character: 'lorenzo' },
    { profile_id: 'player-c', character: 'basile' },
    { profile_id: 'player-d', character: 'hussein' }
  ];
  const state = createGameState({ matchId: 'coop-four', mode: 'teams', members: four, seed: 8 });
  assert.equal(Object.keys(state.players).length, 4);
  assert.equal(state.enemies.length, 1);
  const snapshot = createSnapshot(state);
  assert.equal(snapshot.players.length, 4);
  assert.equal(snapshot.enemies.length, 1);
  stepGameState(state, 1 / 20);
  assert.ok(four.some(member => member.profile_id === state.enemies[0].targetId));
});

test('server rejects invalid duel rosters and downgrades non-playable boss IDs', () => {
  assert.throws(() => createGameState({
    matchId: 'invalid-three-player-duel',
    mode: 'duel',
    members: [
      { profile_id: 'player-a', character: 'backu' },
      { profile_id: 'player-b', character: 'lorenzo' },
      { profile_id: 'player-c', character: 'basile' }
    ]
  }), /INVALID_MATCH_MEMBERS/);
  const state = createGameState({
    matchId: 'invalid-character',
    mode: 'duel',
    members: [
      { profile_id: 'player-a', character: 'hagrid' },
      { profile_id: 'player-b', character: 'backu' }
    ]
  });
  assert.equal(state.players['player-a'].character, 'backu');
});

test('Mischa special is represented by a server-owned stun projectile', () => {
  const roster = [{ profile_id: 'player-a', character: 'mischa' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'special-mischa', mode: 'duel', members: roster });
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'special-mischa', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  assert.equal(state.projectiles.length, 1);
  assert.equal(state.projectiles[0].type, 'mischa');
  assert.equal(state.players['player-a'].specialCooldown, 600);
});

test('Wojciech special uses the authoritative Poland projectile values', () => {
  const roster = [{ profile_id: 'player-a', character: 'wojciech' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'special-wojciech', mode: 'duel', members: roster });
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'special-wojciech', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  assert.equal(state.projectiles[0].type, 'poland');
  assert.equal(state.projectiles[0].damage, 58);
  assert.equal(state.projectiles[0].radius, 78);
});

test('Golden Backu special retains double burst damage', () => {
  const roster = [{ profile_id: 'player-a', character: 'goldenBacku' }, { profile_id: 'player-b', character: 'backu' }];
  const state = createGameState({ matchId: 'special-golden-backu', mode: 'duel', members: roster });
  state.players['player-a'].x = 300;
  state.players['player-b'].x = 450;
  applyPlayerInput(state, 'player-a', { type: 'player_input', matchId: 'special-golden-backu', seq: 1, input: { action: 'special' } });
  stepGameState(state, 1 / 20);
  assert.equal(state.players['player-b'].hp, 78);
});
test('two players move independently and snapshots preserve both character identities', () => {
  const roster = [
    { profile_id: 'player-a', character: 'mischa' },
    { profile_id: 'player-b', character: 'goldenBacku' }
  ];
  const state = createGameState({ matchId: 'independent-two-player-input', mode: 'teams', members: roster });
  const beforeA = state.players['player-a'].x;
  const beforeB = state.players['player-b'].x;

  assert.equal(applyPlayerInput(state, 'player-a', {
    type: 'player_input', matchId: state.matchId, seq: 1, input: { moveX: 1 }
  }).ok, true);
  assert.equal(applyPlayerInput(state, 'player-b', {
    type: 'player_input', matchId: state.matchId, seq: 1, input: { moveX: -1 }
  }).ok, true);

  for (let i = 0; i < 10; i++) stepGameState(state, 1 / 20);
  assert.ok(state.players['player-a'].x > beforeA);
  assert.ok(state.players['player-b'].x < beforeB);

  const snapshot = createSnapshot(state);
  assert.deepEqual(
    snapshot.players.map(player => [player.playerId, player.character]),
    [['player-a', 'mischa'], ['player-b', 'goldenBacku']]
  );
  assert.ok(snapshot.players.every(player =>
    Number.isFinite(player.x) && Number.isFinite(player.y) && Number.isFinite(player.hp)
  ));
});

test('initial tick-zero snapshot is valid and contains visible player entities', () => {
  const state = createGameState({ matchId: 'initial-visible-snapshot', mode: 'duel', members });
  const snapshot = createSnapshot(state);
  assert.equal(snapshot.seq, 0);
  assert.equal(snapshot.players.length, 2);
  assert.ok(snapshot.players.every(player =>
    typeof player.character === 'string' && player.character.length > 0 &&
    Number.isFinite(player.x) && Number.isFinite(player.y)
  ));
});
