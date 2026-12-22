-- Better Auth inserts the credential account in its sign-up transaction.
-- Record the registration event in that transaction, even if the web process exits.
CREATE FUNCTION enqueue_registration_confirmation() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  delivery text := 'registration-confirmation:' || NEW.user_id::text;
  correlation uuid := gen_random_uuid();
BEGIN
  IF NEW.provider_id = 'credential' AND NEW.password IS NOT NULL AND EXISTS (
    SELECT 1 FROM users WHERE id = NEW.user_id
      AND global_role = 'PARTICIPANT' AND status = 'ACTIVE'
  ) THEN
    INSERT INTO notification_outbox (delivery_key, correlation_id, payload)
    VALUES (
      delivery, correlation,
      jsonb_build_object(
        'version', 1,
        'template', 'registration-confirmation',
        'deliveryKey', delivery,
        'recipientUserId', NEW.user_id,
        'correlationId', correlation
      )
    )
    ON CONFLICT (delivery_key) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER auth_accounts_registration_confirmation
AFTER INSERT ON auth_accounts
FOR EACH ROW EXECUTE FUNCTION enqueue_registration_confirmation();
