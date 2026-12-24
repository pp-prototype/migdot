-- Run after setting the two named Vault secrets and deploying the Edge Function.
-- Runs every minute all day, so the executioner's parking calls (0, 5, 10, 15 … minutes over) arrive on time: each user picks the time of each daily notice (claim_push_batch),
-- and the claims decide what is due, so most runs send nothing. Re-running updates the existing job of the same name.
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
      where name in ('execution_push_url', 'execution_push_cron_secret')
        and length(decrypted_secret) > 0) <> 2 then
    raise exception 'Set execution_push_url and execution_push_cron_secret in Vault before scheduling';
  end if;
end
$$;

select cron.schedule(
  'send-execution-reminders',
  '* * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'execution_push_url')
        || '/functions/v1/send-execution-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-execution-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'execution_push_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$
);
