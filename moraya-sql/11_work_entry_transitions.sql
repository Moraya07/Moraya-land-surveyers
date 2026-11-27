-- 11_work_entry_transitions.sql
-- transition_work_entry(work_entry_id, actor_id, action, reason) -> jsonb (updated work_entries row)
--
--   SUBMIT           DRAFT | CHANGES_REQUESTED -> PENDING_VERIFICATION  (version + 1)
--   APPROVE          PENDING_VERIFICATION      -> VERIFIED
--   REQUEST_CHANGES  PENDING_VERIFICATION      -> CHANGES_REQUESTED     (reason required)
--   REJECT           PENDING_VERIFICATION      -> REJECTED              (reason required)
--   CANCEL           DRAFT | PENDING_VERIFICATION | VERIFIED -> CANCELLED (reason required)
--
-- Writes a work_entry_versions row and cascades the status to the linked expense
-- (an expense that was voided/removed stays CANCELLED).
-- Errors: NOT_FOUND, INVALID_STATE, VALIDATION_ERROR.

create or replace function public.transition_work_entry(
  p_work_entry_id uuid,
  p_actor_id      uuid,
  p_action        text,
  p_reason        text
) returns jsonb
language plpgsql
as $$
declare
  w          public.work_entries%rowtype;
  v_new      text;
  v_reason   text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into w from public.work_entries where id = p_work_entry_id for update;

  if not found then
    raise exception 'NOT_FOUND: Work entry was not found.';
  end if;

  if p_action not in ('SUBMIT', 'APPROVE', 'REQUEST_CHANGES', 'REJECT', 'CANCEL') then
    raise exception 'VALIDATION_ERROR: Unknown action.';
  end if;

  if p_action in ('REQUEST_CHANGES', 'REJECT', 'CANCEL') and v_reason is null then
    raise exception 'VALIDATION_ERROR: A reason is required.';
  end if;

  if p_action in ('APPROVE', 'REQUEST_CHANGES', 'REJECT')
     and (p_actor_id = w.surveyor_id or p_actor_id = w.created_by) then
    raise exception 'INVALID_STATE: You cannot review your own submission.';
  end if;

  if p_action = 'SUBMIT' then
    if w.status not in ('DRAFT', 'CHANGES_REQUESTED') then
      raise exception 'INVALID_STATE: Only draft or changes-requested entries can be submitted.';
    end if;
    v_new := 'PENDING_VERIFICATION';
    update public.work_entries
       set status = v_new, version = version + 1, submitted_at = now(),
           review_reason = null, verified_by = null, verified_at = null
     where id = w.id;

  elsif p_action = 'APPROVE' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'VERIFIED';
    update public.work_entries
       set status = v_new, verified_by = p_actor_id, verified_at = now(), review_reason = null
     where id = w.id;

  elsif p_action = 'REQUEST_CHANGES' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'CHANGES_REQUESTED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;

  elsif p_action = 'REJECT' then
    if w.status <> 'PENDING_VERIFICATION' then
      raise exception 'INVALID_STATE: Only pending work entries can be reviewed.';
    end if;
    v_new := 'REJECTED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;

  else -- CANCEL
    if w.status not in ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED') then
      raise exception 'INVALID_STATE: This work entry cannot be cancelled.';
    end if;
    v_new := 'CANCELLED';
    update public.work_entries
       set status = v_new, review_reason = v_reason
     where id = w.id;
  end if;

  -- Cascade to the linked expense (never revive an expense that was voided/removed).
  update public.expenses
     set status      = v_new,
         verified_by = case when v_new = 'VERIFIED' then p_actor_id else null end,
         verified_at = case when v_new = 'VERIFIED' then now() else null end,
         void_reason = case when v_new = 'CANCELLED'
                            then coalesce(void_reason, 'Work entry cancelled')
                            else void_reason end
   where work_entry_id = w.id
     and status <> 'CANCELLED';

  select * into w from public.work_entries where id = p_work_entry_id;

  insert into public.work_entry_versions (work_entry_id, version, action, snapshot, actor_id, reason)
  values (w.id, w.version, p_action, to_jsonb(w), p_actor_id, v_reason);

  return to_jsonb(w);
end;
$$;
