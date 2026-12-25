import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing environment variable: ${key}`);

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const app = express();
const server = createServer(app);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://nandin555.github.io').split(',').map(x => x.trim()).filter(Boolean);
app.use(cors({ origin(origin, cb) { if (!origin || allowedOrigins.includes(origin)) return cb(null, true); cb(new Error('Origin not allowed')); } }));
app.use(express.json({ limit: '32kb' }));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'legends-arena', version: '0.1.0' }));

async function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'AUTH_REQUIRED' });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return res.status(401).json({ error: 'INVALID_SESSION' });
  req.user = data.user;
  req.token = token;
  next();
}
function safeUsername(value, fallback) {
  const clean = String(value || '').trim().replace(/[^a-zA-Z0-9_ -]/g, '').slice(0, 18);
  return clean.length >= 3 ? clean : fallback;
}
async function ensureProfile(user) {
  const fallback = 'Player_' + user.id.slice(0, 6);
  const { data: existing } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (existing) return existing;
  const username = safeUsername(user.user_metadata?.username || user.email?.split('@')[0], fallback);
  const { data, error } = await admin.from('profiles').insert({ id: user.id, username }).select('*').single();
  if (!error) return data;
  // If two friends choose the same public name, keep both accounts usable
  // and make the second name unique without exposing email addresses.
  if (error.code === '23505') {
    const uniqueName = safeUsername(username.slice(0, 11) + '_' + user.id.slice(0, 6), fallback);
    const retry = await admin.from('profiles').insert({ id: user.id, username: uniqueName }).select('*').single();
    if (retry.error) throw retry.error;
    return retry.data;
  }
  throw error;
}
async function getLobby(lobbyId) {
  const { data, error } = await admin.from('lobbies').select('*, lobby_members(profile_id, character, ready, profiles(username, rating))').eq('id', lobbyId).maybeSingle();
  if (error) throw error;
  return data;
}
async function publishLobby(lobbyId, type = 'lobby_update') {
  const lobby = await getLobby(lobbyId);
  if (!lobby) return;
  const message = JSON.stringify({ type, lobby });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client.lobbyId === lobbyId) client.send(message);
  }
}
app.get('/api/me', auth, async (req, res) => {
  try { res.json({ profile: await ensureProfile(req.user) }); }
  catch (e) { res.status(500).json({ error: 'PROFILE_LOAD_FAILED', detail: e.message }); }
});
app.get('/api/lobbies', auth, async (_req, res) => {
  const { data, error } = await admin.from('lobbies')
    .select('id, is_public, mode, status, created_at, lobby_members(profile_id, character, ready, profiles(username, rating))')
    .eq('status', 'waiting').eq('is_public', true).order('created_at', { ascending: false }).limit(30);
  if (error) return res.status(500).json({ error: 'LOBBY_LIST_FAILED' });
  res.json({ lobbies: data || [] });
});
app.post('/api/lobbies', auth, async (req, res) => {
  try {
    const profile = await ensureProfile(req.user);
    const id = randomUUID();
    const inviteCode = randomBytes(4).toString('hex').toUpperCase();
    const mode = req.body?.mode === 'teams' ? 'teams' : 'duel';
    const isPublic = req.body?.isPublic === true;
    const { error: createError } = await admin.from('lobbies').insert({
      id, host_id: req.user.id, invite_code: inviteCode, is_public: isPublic, mode, status: 'waiting'
    });
    if (createError) throw createError;
    const { error: memberError } = await admin.from('lobby_members').insert({
      lobby_id: id, profile_id: req.user.id, character: safeCharacter(req.body?.character), ready: true
    });
    if (memberError) throw memberError;
    res.status(201).json({ lobby: await getLobby(id), inviteCode });
  } catch (e) { res.status(500).json({ error: 'LOBBY_CREATE_FAILED', detail: e.message }); }
});
function safeCharacter(value) {
  const v = String(value || 'backu');
  return /^[a-zA-Z0-9_-]{2,32}$/.test(v) ? v : 'backu';
}
app.post('/api/lobbies/join-by-code', auth, async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!/^[A-F0-9]{8}$/.test(code)) return res.status(400).json({ error: 'INVALID_CODE' });
  const { data: lobby, error } = await admin.from('lobbies').select('id,status').eq('invite_code', code).maybeSingle();
  if (error || !lobby || lobby.status !== 'waiting') return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
  return joinLobby(req, res, lobby.id, true);
});
app.post('/api/lobbies/:id/join', auth, async (req, res) => joinLobby(req, res, req.params.id));
async function joinLobby(req, res, lobbyId, viaInviteCode = false) {
  try {
    const { data: lobby } = await admin.from('lobbies').select('*').eq('id', lobbyId).maybeSingle();
    if (!lobby || lobby.status !== 'waiting' || (!lobby.is_public && !viaInviteCode)) return res.status(404).json({ error: 'LOBBY_NOT_JOINABLE' });
    const { data: members } = await admin.from('lobby_members').select('profile_id').eq('lobby_id', lobbyId);
    if ((members || []).length >= (lobby.mode === 'teams' ? 4 : 2) && !(members || []).some(m => m.profile_id === req.user.id))
      return res.status(409).json({ error: 'LOBBY_FULL' });
    const { error } = await admin.from('lobby_members').upsert({
      lobby_id: lobbyId, profile_id: req.user.id, character: safeCharacter(req.body?.character), ready: false
    }, { onConflict: 'lobby_id,profile_id' });
    if (error) throw error;
    const result = await getLobby(lobbyId);
    await publishLobby(lobbyId);
    res.json({ lobby: result });
  } catch (e) { res.status(500).json({ error: 'LOBBY_JOIN_FAILED', detail: e.message }); }
}
app.post('/api/lobbies/:id/ready', auth, async (req, res) => {
  const { error } = await admin.from('lobby_members').update({ ready: req.body?.ready === true })
    .eq('lobby_id', req.params.id).eq('profile_id', req.user.id);
  if (error) return res.status(500).json({ error: 'READY_UPDATE_FAILED' });
  await publishLobby(req.params.id);
  res.json({ ok: true });
});
app.post('/api/lobbies/:id/leave', auth, async (req, res) => {
  const { error } = await admin.from('lobby_members').delete().eq('lobby_id', req.params.id).eq('profile_id', req.user.id);
  if (error) return res.status(500).json({ error: 'LOBBY_LEAVE_FAILED' });
  const { data: lobby } = await admin.from('lobbies').select('host_id').eq('id', req.params.id).maybeSingle();
  const { data: members } = await admin.from('lobby_members').select('profile_id').eq('lobby_id', req.params.id);
  if (!members?.length) await admin.from('lobbies').delete().eq('id', req.params.id);
  else if (lobby?.host_id === req.user.id) await admin.from('lobbies').update({ host_id: members[0].profile_id }).eq('id', req.params.id);
  await publishLobby(req.params.id);
  res.json({ ok: true });
});
app.get('/api/lobbies/:id', auth, async (req, res) => {
  try {
    const lobby = await getLobby(req.params.id);
    if (!lobby) return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
    res.json({ lobby });
  } catch { res.status(500).json({ error: 'LOBBY_LOAD_FAILED' }); }
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
wss.on('connection', socket => {
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });
  const authTimeout = setTimeout(() => { if (!socket.userId) socket.close(4401, 'Authentication required'); }, 8000);
  socket.on('message', async raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return socket.send(JSON.stringify({ type: 'error', error: 'INVALID_JSON' })); }
    try {
      if (msg.type === 'auth') {
        const { data, error } = await authClient.auth.getUser(String(msg.token || ''));
        if (error || !data.user) return socket.close(4401, 'Invalid session');
        socket.userId = data.user.id;
        clearTimeout(authTimeout);
        socket.send(JSON.stringify({ type: 'authenticated', userId: socket.userId }));
        return;
      }
      if (!socket.userId) return socket.close(4401, 'Authenticate first');
      if (msg.type === 'subscribe_lobby') {
        const { data: member } = await admin.from('lobby_members').select('profile_id')
          .eq('lobby_id', String(msg.lobbyId)).eq('profile_id', socket.userId).maybeSingle();
        if (!member) return socket.send(JSON.stringify({ type: 'error', error: 'NOT_IN_LOBBY' }));
        socket.lobbyId = String(msg.lobbyId);
        socket.send(JSON.stringify({ type: 'subscribed', lobby: await getLobby(socket.lobbyId) }));
      } else if (msg.type === 'heartbeat') {
        socket.send(JSON.stringify({ type: 'heartbeat_ack', at: Date.now() }));
      } else if (msg.type === 'match_input') {
        // Transport only for the prototype. Ranked outcomes are NOT trusted or awarded here.
        if (!socket.lobbyId || !['move','jump','box','kick','special'].includes(msg.action))
          return socket.send(JSON.stringify({ type: 'error', error: 'INVALID_MATCH_INPUT' }));
        const payload = JSON.stringify({ type: 'match_input', from: socket.userId, action: msg.action, data: msg.data || {} });
        for (const peer of wss.clients) if (peer !== socket && peer.readyState === WebSocket.OPEN && peer.lobbyId === socket.lobbyId) peer.send(payload);
      }
    } catch (e) { socket.send(JSON.stringify({ type: 'error', error: 'SERVER_ERROR' })); }
  });
  socket.on('close', () => clearTimeout(authTimeout));
});
const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.isAlive) { socket.terminate(); continue; }
    socket.isAlive = false;
    socket.ping();
  }
}, 25000);
wss.on('close', () => clearInterval(heartbeat));
const port = Number(process.env.PORT || 10000);
server.listen(port, '0.0.0.0', () => console.log(`Legends Arena server listening on ${port}`));
