-- Atomic, race-safe job creation with a per-user hourly rate limit.
-- A naive count-then-insert in the app is not race-safe: concurrent requests
-- can all read count < cap and then all insert. This RPC serializes per user
-- with a transaction-scoped advisory lock and does the count + insert in one
-- transaction. SECURITY INVOKER (default) so RLS still applies and identity is
-- taken from auth.uid(), never a parameter.

create or replace function create_job(p_params jsonb, p_cap int)
returns uuid
language plpgsql
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- Serialize concurrent job creation for this user within the transaction.
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select count(*) into v_count
  from jobs
  where user_id = v_uid
    and created_at >= now() - interval '1 hour';

  if v_count >= p_cap then
    return null; -- caller maps null -> HTTP 429
  end if;

  insert into jobs (user_id, params, status)
  values (v_uid, p_params, 'pending')
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function create_job(jsonb, int) from public;
grant execute on function create_job(jsonb, int) to authenticated;
