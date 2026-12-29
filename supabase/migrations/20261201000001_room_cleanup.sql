-- Optional: hourly removal of expired rooms (the app also removes them whenever a
-- new room is opened). Enable the pg_cron extension first: Database > Extensions.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rm-room-cleanup', '17 * * * *', 'delete from public.rm_rooms where expires_at < now()');
  end if;
end $$;
