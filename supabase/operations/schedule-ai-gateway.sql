-- Run after setting the two named Vault secrets and deploying ai-gateway, once an app queues overnight jobs (R9).
-- Every 10 minutes: collects finished batches, then sends what is queued. With an empty queue it costs nothing.
-- Re-running updates the existing job of the same name.
do $$
begin
  if (select count(distinct name) from vault.decrypted_secrets
      where name in ('execution_push_url', 'ai_cron_secret')
        and length(decrypted_secret) > 0) <> 2 then
    raise exception 'Set execution_push_url (the project URL) and ai_cron_secret in Vault before scheduling';
  end if;
end
$$;

select cron.schedule(
  'ai-gateway-queue',
  '*/10 * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'execution_push_url')
        || '/functions/v1/ai-gateway',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-ai-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $job$
);
