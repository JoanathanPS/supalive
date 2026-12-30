-- Removes everything keepalive_ping.sql created, and nothing else.
drop function if exists public.keepalive_ping();
drop function if exists public.keepalive_status();
drop table if exists keepalive.beat;
drop schema if exists keepalive; -- refuses if you put something else in it
notify pgrst, 'reload schema';
