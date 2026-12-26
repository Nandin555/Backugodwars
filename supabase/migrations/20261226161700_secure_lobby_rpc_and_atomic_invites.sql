-- These RPCs are called only by the authenticated backend using the service role.
-- SECURITY INVOKER prevents the public functions from bypassing RLS.
alter function public.join_lobby_member(uuid, uuid, text) security invoker;
alter function public.set_lobby_ready(uuid, uuid, boolean) security invoker;
alter function public.start_lobby_match(uuid, uuid) security invoker;

revoke all on function public.join_lobby_member(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.set_lobby_ready(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.start_lobby_match(uuid, uuid) from public, anon, authenticated;
grant execute on function public.join_lobby_member(uuid, uuid, text) to service_role;
grant execute on function public.set_lobby_ready(uuid, uuid, boolean) to service_role;
grant execute on function public.start_lobby_match(uuid, uuid) to service_role;

create or replace function public.redeem_lobby_link_invite(
  p_token_hash text,
  p_user_id uuid,
  p_character text
) returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  invite_row public.lobby_link_invites%rowtype;
begin
  select * into invite_row
    from public.lobby_link_invites
   where token_hash = p_token_hash
   for update;

  if not found or invite_row.revoked_at is not null
     or invite_row.expires_at <= now()
     or invite_row.uses >= invite_row.max_uses then
    raise exception 'INVITE_LINK_EXPIRED_OR_INVALID';
  end if;

  perform public.join_lobby_member(invite_row.lobby_id, p_user_id, p_character);
  update public.lobby_link_invites
     set uses = uses + 1
   where id = invite_row.id;

  return invite_row.lobby_id;
end;
$function$;

create or replace function public.accept_lobby_invite(
  p_invite_id uuid,
  p_user_id uuid,
  p_character text
) returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $function$
declare
  invite_row public.lobby_invites%rowtype;
begin
  select * into invite_row
    from public.lobby_invites
   where id = p_invite_id
     and invitee_id = p_user_id
   for update;

  if not found or invite_row.status <> 'pending'
     or invite_row.expires_at <= now() then
    raise exception 'INVITE_EXPIRED_OR_NOT_FOUND';
  end if;

  perform public.join_lobby_member(invite_row.lobby_id, p_user_id, p_character);
  update public.lobby_invites
     set status = 'accepted'
   where id = invite_row.id and status = 'pending';

  return invite_row.lobby_id;
end;
$function$;

revoke all on function public.redeem_lobby_link_invite(text, uuid, text) from public, anon, authenticated;
revoke all on function public.accept_lobby_invite(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_lobby_link_invite(text, uuid, text) to service_role;
grant execute on function public.accept_lobby_invite(uuid, uuid, text) to service_role;
