import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { MatchManager, applyPlayerInput, createSnapshot } from './game-core.js';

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
  const clean = String(value || '').trim().replace(/[^a-zA-Z0-9_ ]/g, '').slice(0, 18);
  return clean.length >= 3 ? clean : fallback;
}
async function ensureProfile(user) {
  const fallback = 'Player_' + user.id.slice(0, 6);
  const { data: existing } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (existing) return existing;
  const username = safeUsername(user.user_metadata?.username || user.email?.split('@')[0], fallback);
  const { data, error } = await admin.from('profiles').insert({ id: user.id, username }).select('*').single();
  if (!error) return data;
  if (error.code === '23505') { const taken = new Error('USERNAME_TAKEN'); taken.code = 'USERNAME_TAKEN'; throw taken; }
  throw error;
}
async function getLobby(lobbyId) {
  const { data, error } = await admin.from('lobbies').select('*, lobby_members(profile_id, character, ready, profiles(username, rating))').eq('id', lobbyId).maybeSingle();
  if (error) throw error;
  return data;
}
async function publishLobby(lobbyId, type = 'lobby_update', extra = {}) {
  const lobby = await getLobby(lobbyId);
  if (!lobby) return;
  const message = JSON.stringify({ type, lobby, ...extra });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && client.lobbyId === lobbyId) client.send(message);
  }
}
app.get('/api/username-available', async (req, res) => {
  const name = String(req.query.name || '').trim();
  if (!/^[a-zA-Z0-9_ ]{3,18}$/.test(name)) return res.status(400).json({ available: false, error: 'INVALID_USERNAME' });
  const escapedName = name.replace(/[\\%_]/g, ch => '\\' + ch);
  const { data, error } = await admin.from('profiles').select('id').ilike('username', escapedName).limit(1);
  if (error) return res.status(500).json({ available: false, error: 'USERNAME_CHECK_FAILED' });
  res.json({ available: !data?.length });
});
app.get('/api/me', auth, async (req, res) => {
  try { res.json({ profile: await ensureProfile(req.user) }); }
  catch (e) { res.status(e.code === 'USERNAME_TAKEN' ? 409 : 500).json({ error: e.code === 'USERNAME_TAKEN' ? 'USERNAME_TAKEN' : 'PROFILE_LOAD_FAILED' }); }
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
    const { data: lobby, error: lobbyError } = await admin.from('lobbies').select('*').eq('id', lobbyId).maybeSingle();
    if (lobbyError || !lobby || lobby.status !== 'waiting' || (!lobby.is_public && !viaInviteCode))
      return res.status(404).json({ error: 'LOBBY_NOT_JOINABLE' });
    const { error } = await admin.rpc('join_lobby_member', {
      p_lobby_id: lobbyId, p_user_id: req.user.id, p_character: safeCharacter(req.body?.character)
    });
    if (error) {
      const code = String(error.message || '');
      if (code.includes('LOBBY_FULL')) return res.status(409).json({ error: 'LOBBY_FULL' });
      if (code.includes('LOBBY_NOT_JOINABLE')) return res.status(409).json({ error: 'LOBBY_NOT_JOINABLE' });
      throw error;
    }
    const result = await getLobby(lobbyId);
    await publishLobby(lobbyId);
    res.json({ lobby: result });
  } catch (e) { res.status(500).json({ error: 'LOBBY_JOIN_FAILED', detail: e.message }); }
}
app.post('/api/lobbies/:id/ready', auth, async (req, res) => {
  const { error } = await admin.rpc('set_lobby_ready', {
    p_lobby_id: req.params.id, p_user_id: req.user.id, p_ready: req.body?.ready === true
  });
  if (error) {
    const code = String(error.message || '');
    if (code.includes('LOBBY_NOT_FOUND')) return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
    if (code.includes('LOBBY_NOT_WAITING')) return res.status(409).json({ error: 'LOBBY_NOT_WAITING' });
    if (code.includes('NOT_IN_LOBBY')) return res.status(403).json({ error: 'NOT_IN_LOBBY' });
    return res.status(500).json({ error: 'READY_UPDATE_FAILED' });
  }
  const lobby = await getLobby(req.params.id);
  await publishLobby(req.params.id);
  res.json({ ok: true, lobby });
});
app.post('/api/lobbies/:id/start', auth, async (req, res) => {
  const { data, error } = await admin.rpc('start_lobby_match', {
    p_lobby_id: req.params.id, p_user_id: req.user.id
  });
  if (error) {
    const code = String(error.message || '');
    if (code.includes('LOBBY_NOT_FOUND')) return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
    if (code.includes('HOST_ONLY')) return res.status(403).json({ error: 'HOST_ONLY' });
    if (code.includes('LOBBY_NOT_WAITING')) return res.status(409).json({ error: 'LOBBY_NOT_WAITING' });
    if (code.includes('DUEL_NEEDS_TWO_PLAYERS')) return res.status(409).json({ error: 'DUEL_NEEDS_TWO_PLAYERS' });
    if (code.includes('COOP_NEEDS_TWO_TO_FOUR_PLAYERS')) return res.status(409).json({ error: 'COOP_NEEDS_TWO_TO_FOUR_PLAYERS' });
    if (code.includes('ALL_PLAYERS_MUST_BE_READY')) return res.status(409).json({ error: 'ALL_PLAYERS_MUST_BE_READY' });
    return res.status(500).json({ error: 'LOBBY_START_FAILED' });
  }
  const lobby = await getLobby(req.params.id);
  if (lobby?.match_id) await ensureMatchRuntime(lobby);
  await publishLobby(req.params.id, 'match_started', { match: data.match });
  res.json({ ok: true, lobby, match: data.match });
});
app.post('/api/lobbies/:id/character', auth, async (req, res) => {
  const { data: lobby, error: lobbyError } = await admin.from('lobbies').select('status').eq('id', req.params.id).maybeSingle();
  if (lobbyError || !lobby) return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
  if (lobby.status !== 'waiting') return res.status(409).json({ error: 'LOBBY_NOT_WAITING' });
  const { data: member, error: memberError } = await admin.from('lobby_members').select('profile_id').eq('lobby_id', req.params.id).eq('profile_id', req.user.id).maybeSingle();
  if (memberError) return res.status(500).json({ error: 'LOBBY_MEMBER_CHECK_FAILED' });
  if (!member) return res.status(403).json({ error: 'NOT_IN_LOBBY' });
  const { error } = await admin.from('lobby_members').update({ character: safeCharacter(req.body?.character), ready: false }).eq('lobby_id', req.params.id).eq('profile_id', req.user.id);
  if (error) return res.status(500).json({ error: 'CHARACTER_UPDATE_FAILED' });
  await publishLobby(req.params.id);
  res.json({ ok: true, lobby: await getLobby(req.params.id) });
});
app.post('/api/lobbies/:id/kick', auth, async (req, res) => {
  const target = String(req.body?.userId || '');
  const { data: lobby } = await admin.from('lobbies').select('host_id').eq('id', req.params.id).maybeSingle();
  if (!lobby) return res.status(404).json({ error: 'LOBBY_NOT_FOUND' });
  if (lobby.host_id !== req.user.id) return res.status(403).json({ error: 'HOST_ONLY' });
  if (target === req.user.id) return res.status(400).json({ error: 'CANNOT_KICK_HOST' });
  const { error } = await admin.from('lobby_members').delete().eq('lobby_id', req.params.id).eq('profile_id', target);
  if (error) return res.status(500).json({ error: 'KICK_FAILED' });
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


function orderedPair(a,b){return a < b ? [a,b] : [b,a]}
app.get('/api/players/search', auth, async (req,res) => {
  const q=String(req.query.q||'').trim().slice(0,18);
  if(q.length<2)return res.json({players:[]});
  const {data,error}=await admin.from('profiles').select('id,username,rating,highest_rating,ranked_wins').ilike('username','%'+q.replace(/[,%_]/g,'')+'%').neq('id',req.user.id).limit(15);
  if(error)return res.status(500).json({error:'PLAYER_SEARCH_FAILED'});
  res.json({players:data||[]});
});
app.get('/api/friends', auth, async(req,res)=>{
  const uid=req.user.id;
  const [a,b,incoming,outgoing]=await Promise.all([
    admin.from('friendships').select('user_low,user_high').eq('user_low',uid),
    admin.from('friendships').select('user_low,user_high').eq('user_high',uid),
    admin.from('friend_requests').select('id,sender_id,created_at').eq('receiver_id',uid).eq('status','pending').order('created_at',{ascending:false}),
    admin.from('friend_requests').select('id,receiver_id,created_at').eq('sender_id',uid).eq('status','pending').order('created_at',{ascending:false})
  ]);
  if(a.error||b.error||incoming.error||outgoing.error)return res.status(500).json({error:'FRIENDS_LOAD_FAILED'});
  const ids=[...(a.data||[]).map(x=>x.user_high),...(b.data||[]).map(x=>x.user_low)];
  let friends=[];
  if(ids.length){const [p,pr]=await Promise.all([admin.from('profiles').select('id,username,rating,highest_rating,ranked_wins').in('id',ids),admin.from('player_presence').select('user_id,status,last_seen').in('user_id',ids)]);if(p.error||pr.error)return res.status(500).json({error:'FRIENDS_LOAD_FAILED'});friends=(p.data||[]).map(x=>{const presence=(pr.data||[]).find(y=>y.user_id===x.id)||{status:'offline'};if(!presence.last_seen||Date.now()-new Date(presence.last_seen).getTime()>60000)return {...x,presence:{...presence,status:'offline'}};return {...x,presence}})}
  const incomingIds=(incoming.data||[]).map(x=>x.sender_id);let incomingProfiles=[];if(incomingIds.length){const {data:p,error:pe}=await admin.from('profiles').select('id,username').in('id',incomingIds);if(pe)return res.status(500).json({error:'FRIENDS_LOAD_FAILED'});incomingProfiles=p||[]}
  res.json({friends,incoming:(incoming.data||[]).map(x=>({...x,profiles:incomingProfiles.find(p=>p.id===x.sender_id)||null})),outgoing:outgoing.data||[]});
});
app.post('/api/friends/request',auth,async(req,res)=>{
  const target=String(req.body?.userId||'');
  if(!/^[0-9a-f-]{36}$/i.test(target)||target===req.user.id)return res.status(400).json({error:'INVALID_PLAYER'});
  const [lo,hi]=orderedPair(req.user.id,target);
  const [profile,friend]=await Promise.all([admin.from('profiles').select('id').eq('id',target).maybeSingle(),admin.from('friendships').select('user_low').eq('user_low',lo).eq('user_high',hi).maybeSingle()]);
  if(!profile.data)return res.status(404).json({error:'PLAYER_NOT_FOUND'});
  if(friend.data)return res.status(409).json({error:'ALREADY_FRIENDS'});
  const {data:existing}=await admin.from('friend_requests').select('id,sender_id,receiver_id,status').eq('status','pending').or('and(sender_id.eq.'+req.user.id+',receiver_id.eq.'+target+'),and(sender_id.eq.'+target+',receiver_id.eq.'+req.user.id+')').maybeSingle();
  if(existing)return res.status(409).json({error:'REQUEST_ALREADY_EXISTS'});
  const {data,error}=await admin.from('friend_requests').insert({sender_id:req.user.id,receiver_id:target}).select('id').single();
  if(error)return res.status(500).json({error:'REQUEST_SEND_FAILED'});
  res.status(201).json({ok:true,id:data.id});
});
app.post('/api/friends/requests/:id/respond',auth,async(req,res)=>{
  const accept=req.body?.accept===true;
  const {data:r,error}=await admin.from('friend_requests').select('*').eq('id',req.params.id).eq('receiver_id',req.user.id).eq('status','pending').maybeSingle();
  if(error||!r)return res.status(404).json({error:'REQUEST_NOT_FOUND'});
  const {error:updateError}=await admin.from('friend_requests').update({status:accept?'accepted':'rejected',updated_at:new Date().toISOString()}).eq('id',r.id).eq('status','pending');
  if(updateError)return res.status(500).json({error:'REQUEST_UPDATE_FAILED'});
  if(accept){const [lo,hi]=orderedPair(r.sender_id,r.receiver_id);const {error:insertError}=await admin.from('friendships').upsert({user_low:lo,user_high:hi},{onConflict:'user_low,user_high'});if(insertError)return res.status(500).json({error:'FRIENDSHIP_CREATE_FAILED'})}
  res.json({ok:true});
});
app.delete('/api/friends/:userId',auth,async(req,res)=>{
  const [lo,hi]=orderedPair(req.user.id,String(req.params.userId));
  const {error}=await admin.from('friendships').delete().eq('user_low',lo).eq('user_high',hi);
  if(error)return res.status(500).json({error:'FRIEND_REMOVE_FAILED'});
  res.json({ok:true});
});
app.post('/api/lobbies/:id/link-invite', auth, async (req, res) => {
  const { data: lobby } = await admin.from('lobbies').select('id,host_id,status').eq('id', req.params.id).maybeSingle();
  if (!lobby || lobby.status !== 'waiting') return res.status(404).json({ error: 'LOBBY_NOT_INVITABLE' });
  if (lobby.host_id !== req.user.id) return res.status(403).json({ error: 'HOST_ONLY' });
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { error } = await admin.from('lobby_link_invites').insert({ lobby_id: lobby.id, created_by: req.user.id, token_hash: tokenHash, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), max_uses: 4 });
  if (error) return res.status(500).json({ error: 'LINK_INVITE_CREATE_FAILED' });
  res.status(201).json({ token, expiresInSeconds: 86400 });
});
app.post('/api/invite-links/redeem', auth, async (req, res) => {
  const token = String(req.body?.token || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ error: 'INVALID_INVITE_LINK' });
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const { data: invite, error } = await admin.from('lobby_link_invites').select('*').eq('token_hash', tokenHash).maybeSingle();
  if (error || !invite || invite.revoked_at || new Date(invite.expires_at).getTime() <= Date.now() || invite.uses >= invite.max_uses) return res.status(404).json({ error: 'INVITE_LINK_EXPIRED_OR_INVALID' });
  const { data: lobby } = await admin.from('lobbies').select('*').eq('id', invite.lobby_id).maybeSingle();
  if (!lobby || lobby.status !== 'waiting') return res.status(404).json({ error: 'LOBBY_NOT_JOINABLE' });
  const { data: members } = await admin.from('lobby_members').select('profile_id').eq('lobby_id', lobby.id);
  if ((members || []).length >= (lobby.mode === 'teams' ? 4 : 2) && !(members || []).some(m => m.profile_id === req.user.id)) return res.status(409).json({ error: 'LOBBY_FULL' });
  const { data: used, error: useError } = await admin.from('lobby_link_invites').update({ uses: invite.uses + 1 }).eq('id', invite.id).eq('uses', invite.uses).select('id').maybeSingle();
  if (useError || !used) return res.status(409).json({ error: 'INVITE_LINK_ALREADY_USED' });
  const { error: joinError } = await admin.from('lobby_members').upsert({ lobby_id: lobby.id, profile_id: req.user.id, character: safeCharacter(req.body?.character), ready: false }, { onConflict: 'lobby_id,profile_id' });
  if (joinError) return res.status(500).json({ error: 'LOBBY_JOIN_FAILED' });
  await publishLobby(lobby.id);
  res.json({ lobby: await getLobby(lobby.id) });
});
app.post('/api/invites/:id/accept', auth, async (req, res) => {
  const { data: invite } = await admin.from('lobby_invites').select('*').eq('id', req.params.id).eq('invitee_id', req.user.id).eq('status', 'pending').maybeSingle();
  if (!invite || new Date(invite.expires_at).getTime() <= Date.now()) return res.status(404).json({ error: 'INVITE_EXPIRED_OR_NOT_FOUND' });
  const { data: lobby } = await admin.from('lobbies').select('*').eq('id', invite.lobby_id).maybeSingle();
  if (!lobby || lobby.status !== 'waiting') return res.status(404).json({ error: 'LOBBY_NOT_JOINABLE' });
  const { data: members } = await admin.from('lobby_members').select('profile_id').eq('lobby_id', lobby.id);
  if ((members || []).length >= (lobby.mode === 'teams' ? 4 : 2) && !(members || []).some(m => m.profile_id === req.user.id)) return res.status(409).json({ error: 'LOBBY_FULL' });
  const { error } = await admin.from('lobby_members').upsert({ lobby_id: lobby.id, profile_id: req.user.id, character: safeCharacter(req.body?.character), ready: false }, { onConflict: 'lobby_id,profile_id' });
  if (error) return res.status(500).json({ error: 'LOBBY_JOIN_FAILED' });
  await admin.from('lobby_invites').update({ status: 'accepted' }).eq('id', invite.id).eq('status', 'pending');
  await publishLobby(lobby.id);
  res.json({ lobby: await getLobby(lobby.id) });
});
app.post('/api/friends/invite',auth,async(req,res)=>{
  const lobbyId=String(req.body?.lobbyId||''),invitee=String(req.body?.userId||'');
  const {data:member}=await admin.from('lobby_members').select('profile_id').eq('lobby_id',lobbyId).eq('profile_id',req.user.id).maybeSingle();
  if(!member)return res.status(403).json({error:'NOT_IN_LOBBY'});
  const [lo,hi]=orderedPair(req.user.id,invitee);
  const {data:friend}=await admin.from('friendships').select('user_low').eq('user_low',lo).eq('user_high',hi).maybeSingle();
  if(!friend)return res.status(403).json({error:'NOT_FRIENDS'});
  const {data,error}=await admin.from('lobby_invites').insert({lobby_id:lobbyId,inviter_id:req.user.id,invitee_id:invitee,expires_at:new Date(Date.now()+10*60*1000).toISOString()}).select('id').single();
  if(error)return res.status(500).json({error:'INVITE_FAILED'});
  res.status(201).json({ok:true,id:data.id});
});
app.get('/api/invites',auth,async(req,res)=>{
 const {data,error}=await admin.from('lobby_invites').select('id,lobby_id,inviter_id,created_at,lobbies(invite_code,mode,status)').eq('invitee_id',req.user.id).eq('status','pending').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(30);
 if(error)return res.status(500).json({error:'INVITES_LOAD_FAILED'});
 const ids=(data||[]).map(x=>x.inviter_id);let profiles=[];
 if(ids.length){const {data:p,error:pe}=await admin.from('profiles').select('id,username').in('id',ids);if(pe)return res.status(500).json({error:'INVITES_LOAD_FAILED'});profiles=p||[]}
 res.json({invites:(data||[]).map(x=>({...x,profiles:profiles.find(p=>p.id===x.inviter_id)||null}))});
});


app.get('/api/leaderboard',auth,async(req,res)=>{
 const scope=req.query.scope==='friends'?'friends':'global';let ids=null;
 if(scope==='friends'){
  const uid=req.user.id;
  const [a,b]=await Promise.all([admin.from('friendships').select('user_high').eq('user_low',uid),admin.from('friendships').select('user_low').eq('user_high',uid)]);
  if(a.error||b.error)return res.status(500).json({error:'LEADERBOARD_FAILED'});
  ids=[uid,...(a.data||[]).map(x=>x.user_high),...(b.data||[]).map(x=>x.user_low)];
 }
 let q=admin.from('profiles').select('id,username,rating,highest_rating,ranked_wins,ranked_losses,created_at').order('rating',{ascending:false}).order('highest_rating',{ascending:false}).limit(100);
 if(ids)q=q.in('id',ids);
 const {data,error}=await q;if(error)return res.status(500).json({error:'LEADERBOARD_FAILED'});
 res.json({scope,players:data||[]});
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const matchLobbyIds = new Map();
const matchPersistInFlight = new Set();
async function persistMatchState(state, force = false) {
  const lobbyId = matchLobbyIds.get(state.matchId);
  if (!lobbyId || (!force && state.status === 'running' && state.tick % 20 !== 0) || matchPersistInFlight.has(state.matchId)) return;
  matchPersistInFlight.add(state.matchId);
  try {
    const persistedState = JSON.parse(JSON.stringify(state));
    const { error } = await admin.from('match_states').upsert({
      match_id: state.matchId,
      lobby_id: lobbyId,
      state: persistedState,
      updated_at: new Date().toISOString()
    }, { onConflict: 'match_id' });
    if (error) console.error('Match state persistence failed:', error.message);
  } catch (error) {
    console.error('Match state persistence failed:', error?.message || error);
  } finally {
    matchPersistInFlight.delete(state.matchId);
  }
}
const matchManager = new MatchManager({ onSnapshot(state) {
  const payload = JSON.stringify(createSnapshot(state));
  for (const client of wss.clients) if (client.readyState === WebSocket.OPEN && client.matchId === state.matchId) client.send(payload);
  if (state.status !== 'running' || state.tick % 20 === 0) {
    void persistMatchState(state, state.status !== 'running');
    if (state.status !== 'running') {
      const lobbyId = matchLobbyIds.get(state.matchId);
      if (lobbyId) void admin.from('lobbies').update({ status: 'closed' }).eq('id', lobbyId).eq('status', 'playing');
    }
  }
} });
async function ensureMatchRuntime(lobby) {
  if (!lobby?.match_id || !Array.isArray(lobby.lobby_members) || !lobby.lobby_members.length) return null;
  const members = lobby.lobby_members.map(m => ({ profile_id: m.profile_id, character: m.character }));
  matchLobbyIds.set(lobby.match_id, lobby.id);
  const existing = matchManager.get(lobby.match_id);
  if (existing) return existing;
  const { data: saved, error } = await admin.from('match_states')
    .select('state,updated_at').eq('match_id', lobby.match_id).maybeSingle();
  if (error) throw error;
  let initialState = null;
  if (saved) {
    const age = Date.now() - new Date(saved.updated_at).getTime();
    const savedPlayers = saved.state?.players;
    const validRoster = savedPlayers && Object.keys(savedPlayers).length === members.length &&
      members.every(member => savedPlayers[member.profile_id]?.character === member.character);
    const validState = saved.state?.matchId === lobby.match_id && saved.state?.mode === lobby.mode &&
      Number.isSafeInteger(saved.state?.tick) && saved.state.tick >= 0 &&
      Array.isArray(saved.state?.enemies) && Array.isArray(saved.state?.projectiles) &&
      Array.isArray(saved.state?.areaEffects) && Array.isArray(saved.state?.clones) &&
      Array.isArray(saved.state?.hearts);
    if (!Number.isFinite(age) || age > 24 * 60 * 60 * 1000 || saved.state?.status !== 'running' ||
        !validState || !validRoster) {
      await admin.from('lobbies').update({ status: 'closed' }).eq('id', lobby.id).eq('status', 'playing');
      return null;
    }
    initialState = saved.state;
  }
  const state = matchManager.getOrCreate({
    matchId: lobby.match_id, mode: lobby.mode, seed: lobby.match_seed, members, initialState
  });
  await persistMatchState(state, true);
  return state;
}
async function restoreActiveMatches() {
  const { data, error } = await admin.from('lobbies')
    .select('id,match_id,match_seed,mode,status,lobby_members(profile_id,character)')
    .eq('status', 'playing').not('match_id', 'is', null).limit(100);
  if (error) throw error;
  for (const lobby of data || []) {
    try {
      const state = await ensureMatchRuntime(lobby);
      if (state) console.log('Restored active match:', state.matchId, 'at tick', state.tick);
    } catch (error) {
      console.error('Active match restore failed:', lobby.match_id, error?.message || error);
    }
  }
}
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
        await admin.from('player_presence').upsert({ user_id: socket.userId, status: 'online', lobby_id: null, last_seen: new Date().toISOString() }, { onConflict: 'user_id' });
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
        await admin.from('player_presence').upsert({ user_id: socket.userId, status: 'lobby', lobby_id: socket.lobbyId, last_seen: new Date().toISOString() }, { onConflict: 'user_id' });
        socket.send(JSON.stringify({ type: 'subscribed', lobby: await getLobby(socket.lobbyId) }));
      } else if (msg.type === 'unsubscribe_lobby') {
        socket.lobbyId = null;
        await admin.from('player_presence').upsert({ user_id: socket.userId, status: 'online', lobby_id: null, last_seen: new Date().toISOString() }, { onConflict: 'user_id' });
        socket.send(JSON.stringify({ type: 'unsubscribed' }));
      } else if (msg.type === 'heartbeat') {
        await admin.from('player_presence').upsert({ user_id: socket.userId, status: socket.lobbyId ? 'lobby' : 'online', lobby_id: socket.lobbyId || null, last_seen: new Date().toISOString() }, { onConflict: 'user_id' });
        socket.send(JSON.stringify({ type: 'heartbeat_ack', at: Date.now() }));
      } else if (msg.type === 'match_join' || msg.type === 'match_reconnect' || msg.type === 'match_resync') {
        const lobbyId = String(msg.lobbyId || socket.lobbyId || '');
        const matchId = String(msg.matchId || '');
        if (!lobbyId || !matchId) return socket.send(JSON.stringify({ type: 'match_error', error: 'MATCH_ID_REQUIRED', matchId: matchId || null, seq: 0 }));
        const [{ data: member }, { data: lobby }] = await Promise.all([
          admin.from('lobby_members').select('profile_id').eq('lobby_id', lobbyId).eq('profile_id', socket.userId).maybeSingle(),
          admin.from('lobbies').select('id,match_id,match_seed,mode,status,lobby_members(profile_id,character)').eq('id', lobbyId).maybeSingle()
        ]);
        if (!member || !lobby || lobby.match_id !== matchId) return socket.send(JSON.stringify({ type: 'match_error', error: 'NOT_MATCH_MEMBER', matchId, seq: 0 }));
        const state = await ensureMatchRuntime(lobby);
        if (!state) return socket.send(JSON.stringify({ type: 'match_error', error: 'MATCH_NOT_INITIALIZED', matchId, seq: 0 }));
        socket.lobbyId = lobbyId;
        socket.matchId = matchId;
        matchManager.markConnected(matchId, socket.userId, true);
        socket.send(JSON.stringify({ type: 'match_joined', matchId, seq: state.tick, playerId: socket.userId, snapshot: createSnapshot(state) }));
        for (const peer of wss.clients) if (peer !== socket && peer.readyState === WebSocket.OPEN && peer.matchId === matchId) peer.send(JSON.stringify({ type: 'game_event', event: 'player_connected', matchId, seq: state.tick, playerId: socket.userId, serverTime: Date.now() }));
      } else if (msg.type === 'match_ready') {
        if (!socket.matchId || msg.matchId !== socket.matchId) return socket.send(JSON.stringify({ type: 'match_error', error: 'NOT_IN_MATCH', matchId: msg.matchId || null, seq: 0 }));
        socket.send(JSON.stringify({ type: 'match_ready_ack', matchId: socket.matchId, seq: matchManager.get(socket.matchId)?.tick || 0 }));
      } else if (msg.type === 'match_start') {
        if (!socket.lobbyId) return socket.send(JSON.stringify({ type: 'match_error', error: 'NOT_IN_LOBBY', matchId: msg.matchId || null, seq: 0 }));
        const { data: lobby } = await admin.from('lobbies').select('host_id,match_id,match_seed,mode,status,lobby_members(profile_id,character)').eq('id', socket.lobbyId).maybeSingle();
        if (!lobby || lobby.host_id !== socket.userId || lobby.match_id !== msg.matchId) return socket.send(JSON.stringify({ type: 'match_error', error: 'HOST_ONLY_OR_INVALID_MATCH', matchId: msg.matchId || null, seq: 0 }));
        const state = ensureMatchRuntime(lobby);
        if (!state) return socket.send(JSON.stringify({ type: 'match_error', error: 'MATCH_NOT_INITIALIZED', matchId: msg.matchId, seq: 0 }));
        socket.matchId = state.matchId;
        socket.send(JSON.stringify({ type: 'match_started', matchId: state.matchId, seq: state.tick, snapshot: createSnapshot(state) }));
      } else if (msg.type === 'player_input') {
        const state = socket.matchId && matchManager.get(socket.matchId);
        if (!state || msg.matchId !== socket.matchId) return socket.send(JSON.stringify({ type: 'match_error', error: 'NOT_IN_MATCH', matchId: msg.matchId || null, seq: 0 }));
        const result = applyPlayerInput(state, socket.userId, msg);
        if (!result.ok) return socket.send(JSON.stringify({ type: 'match_error', error: result.error, matchId: state.matchId, seq: state.tick }));
        socket.send(JSON.stringify({ type: 'player_input_ack', matchId: state.matchId, seq: msg.seq, serverTick: state.tick }));
      } else if (msg.type === 'match_input') {
        // Legacy transport is retained for older clients; it does not control authoritative state.
        if (!socket.lobbyId || !['move','jump','box','kick','special'].includes(msg.action))
          return socket.send(JSON.stringify({ type: 'error', error: 'INVALID_MATCH_INPUT' }));
        const payload = JSON.stringify({ type: 'match_input', from: socket.userId, action: msg.action, data: msg.data || {} });
        for (const peer of wss.clients) if (peer !== socket && peer.readyState === WebSocket.OPEN && peer.lobbyId === socket.lobbyId) peer.send(payload);
      }
    } catch (e) { socket.send(JSON.stringify({ type: 'error', error: 'SERVER_ERROR' })); }
  });
  socket.on('close', async () => { clearTimeout(authTimeout); if (socket.matchId) { const stillInMatch = [...wss.clients].some(c => c !== socket && c.userId === socket.userId && c.matchId === socket.matchId && c.readyState === WebSocket.OPEN); if (!stillInMatch) matchManager.markConnected(socket.matchId, socket.userId, false); } if(socket.userId){const stillOnline=[...wss.clients].some(c=>c!==socket&&c.userId===socket.userId&&c.readyState===WebSocket.OPEN);if(!stillOnline)await admin.from('player_presence').upsert({user_id:socket.userId,status:'offline',lobby_id:null,last_seen:new Date().toISOString()},{onConflict:'user_id'});} });
});
const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.isAlive) { socket.terminate(); continue; }
    socket.isAlive = false;
    socket.ping();
  }
}, 25000);
wss.on('close', () => { clearInterval(heartbeat); matchManager.close(); });
const port = Number(process.env.PORT || 10000);
server.listen(port, '0.0.0.0', () => {
  console.log(`Legends Arena server listening on ${port}`);
  restoreActiveMatches().catch(error => console.error('Startup match recovery failed:', error?.message || error));
});
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Legends Arena shutting down (${signal}); saving active matches`);
  await Promise.allSettled([...matchManager.matches.values()].map(state => persistMatchState(state, true)));
  matchManager.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
