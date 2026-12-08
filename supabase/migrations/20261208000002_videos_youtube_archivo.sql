-- Basecamp Torices · Planificador de YouTube: enlace al archivo de video
-- (Drive / WeTransfer) entre el guión y el video publicado.
alter table public.videos_youtube add column if not exists archivo_url text;
