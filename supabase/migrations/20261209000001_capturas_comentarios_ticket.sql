-- =====================================================================
-- Basecamp Torices · Capturas en la conversación de tickets
-- Los mensajes del ticket aceptan imágenes/archivos (pegar, arrastrar o
-- clip), igual que los comentarios de tareas. Usa el bucket "adjuntos".
-- =====================================================================

alter table public.comentarios_ticket
  add column if not exists adjuntos jsonb not null default '[]'::jsonb;

-- Un mensaje puede ser solo captura (sin texto).
alter table public.comentarios_ticket drop constraint if exists comentarios_ticket_texto_check;
alter table public.comentarios_ticket alter column texto set default '';
alter table public.comentarios_ticket
  add constraint comentarios_ticket_texto_check
  check (length(trim(texto)) > 0 or jsonb_array_length(adjuntos) > 0);

-- La notificación dice "📎 captura" cuando el mensaje no trae texto.
create or replace function public.notificar_comentario_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tickets;
  v_txt text;
begin
  select * into t from public.tickets where id = new.ticket_id;
  v_txt := case
    when length(trim(new.texto)) = 0 then
      '📎 ' || jsonb_array_length(new.adjuntos)::text ||
      case when jsonb_array_length(new.adjuntos) = 1 then ' captura' else ' capturas' end
    when length(new.texto) > 100 then left(new.texto, 100) || '…'
    else new.texto
  end;
  insert into public.notificaciones (miembro_id, actor_id, ticket_id, tipo, texto)
  select distinct x.id, new.miembro_id, t.id, 'ticket',
         'comentó en ' || public.folio_ticket(t.numero) || ': ' || v_txt
    from (values (t.solicitante_id), (t.asignado_id)) as x (id)
   where x.id is not null and x.id is distinct from new.miembro_id;
  return new;
end;
$$;
