-- =====================================================================
-- Basecamp Torices · Editar tickets y mensajes del ticket
-- El ticket ya se podía actualizar (admin, asignado o quien lo pidió);
-- aquí se agrega editar los mensajes propios de la conversación.
-- =====================================================================

alter table public.comentarios_ticket
  add column if not exists editado_at timestamptz;

-- Solo el autor edita su mensaje; no puede moverlo de ticket ni de autor.
drop policy if exists comentarios_ticket_update on public.comentarios_ticket;
create policy comentarios_ticket_update on public.comentarios_ticket for update to authenticated
  using (miembro_id = public.miembro_actual_id())
  with check (miembro_id = public.miembro_actual_id());

create or replace function public.comentarios_ticket_antes_editar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.ticket_id  := old.ticket_id;
  new.miembro_id := old.miembro_id;
  new.created_at := old.created_at;
  if new.texto is distinct from old.texto or new.adjuntos is distinct from old.adjuntos then
    new.editado_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists comentarios_ticket_antes_editar on public.comentarios_ticket;
create trigger comentarios_ticket_antes_editar
before update on public.comentarios_ticket
for each row execute function public.comentarios_ticket_antes_editar();
