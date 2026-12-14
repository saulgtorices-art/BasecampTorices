-- =====================================================================
-- Basecamp Torices · @menciones en la conversación de tickets
-- Igual que en las tareas: el mensaje guarda a quién mencionó y a esa
-- persona le llega una notificación "mencion" que abre el ticket.
-- Al editar un mensaje, solo se avisa a las menciones nuevas.
-- =====================================================================

alter table public.comentarios_ticket
  add column if not exists menciones uuid[] not null default '{}';

-- Comentario nuevo: los mencionados reciben "te mencionó"; quien pidió y el
-- asignado reciben "comentó" (si no fueron mencionados, para no duplicar).
create or replace function public.notificar_comentario_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets;
  v_txt text;
  v_folio text;
begin
  if public.avisos_silenciados() then
    return new;
  end if;

  select * into t from public.tickets where id = new.ticket_id;
  v_folio := public.folio_ticket(t.numero);
  v_txt := case
    when length(trim(new.texto)) = 0 then
      '📎 ' || jsonb_array_length(new.adjuntos)::text ||
      case when jsonb_array_length(new.adjuntos) = 1 then ' captura' else ' capturas' end
    when length(new.texto) > 100 then left(new.texto, 100) || '…'
    else new.texto
  end;

  insert into public.notificaciones (miembro_id, actor_id, ticket_id, tipo, texto)
  select distinct m.id, new.miembro_id, t.id, 'mencion',
         'te mencionó en ' || v_folio || ' "' || t.titulo || '": ' || v_txt
    from public.miembros m
   where m.id = any (new.menciones)
     and m.activo
     and m.id is distinct from new.miembro_id;

  insert into public.notificaciones (miembro_id, actor_id, ticket_id, tipo, texto)
  select distinct x.id, new.miembro_id, t.id, 'ticket',
         'comentó en ' || v_folio || ': ' || v_txt
    from (values (t.solicitante_id), (t.asignado_id)) as x (id)
   where x.id is not null
     and x.id is distinct from new.miembro_id
     and not (x.id = any (new.menciones));
  return new;
end;
$$;

-- Mensaje editado: avisa solo a quien se agregó como mención.
create or replace function public.notificar_mencion_editada_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets;
  v_txt text;
begin
  if public.avisos_silenciados() or new.menciones is not distinct from old.menciones then
    return new;
  end if;
  select * into t from public.tickets where id = new.ticket_id;
  v_txt := case when length(new.texto) > 100 then left(new.texto, 100) || '…' else new.texto end;

  insert into public.notificaciones (miembro_id, actor_id, ticket_id, tipo, texto)
  select distinct m.id, new.miembro_id, t.id, 'mencion',
         'te mencionó en ' || public.folio_ticket(t.numero) || ' "' || t.titulo || '": ' || v_txt
    from public.miembros m
   where m.id = any (new.menciones)
     and not (m.id = any (old.menciones))
     and m.activo
     and m.id is distinct from new.miembro_id;
  return new;
end;
$$;

drop trigger if exists comentarios_ticket_mencion_editada on public.comentarios_ticket;
create trigger comentarios_ticket_mencion_editada
after update of menciones on public.comentarios_ticket
for each row execute function public.notificar_mencion_editada_ticket();
