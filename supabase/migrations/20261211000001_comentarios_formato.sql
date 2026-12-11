-- Comentarios de tareas con formato (editor tipo Gmail).
-- `texto` sigue guardando el texto plano (menciones, avisos, vistas previas);
-- `texto_html` guarda el mismo mensaje con formato, ya limpio en el navegador.
alter table public.comentarios_tarea
  add column if not exists texto_html text;
