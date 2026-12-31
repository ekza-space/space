-- Mutually exclusive with kitten.sql. The same schema name is intentional.
-- One test pool has one mode for the entire period, including retries.
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'ekza_compute_pilot'
     OR current_setting('ekza.disposable_billing', true) IS DISTINCT FROM 'yes'
     OR EXISTS (SELECT FROM compute.jobs) THEN
    RAISE EXCEPTION 'expected empty, explicitly opted-in Compute test fixture';
  END IF;
END $$;
CREATE SCHEMA kitten_shadow;
REVOKE ALL ON SCHEMA kitten_shadow FROM PUBLIC;
SET LOCAL search_path = kitten_shadow, pg_catalog;

CREATE TABLE donation (
  agent text PRIMARY KEY CHECK (agent='orbit-kitten'),
  period uuid NOT NULL DEFAULT gen_random_uuid(),
  sealed jsonb
);
INSERT INTO donation(agent) VALUES ('orbit-kitten');

-- No deposit, payment rows or fee accounts. Never include a prompt, ticket,
-- session, nickname or message id in the public contribution report.
CREATE TABLE contributions (
  job text PRIMARY KEY,
  turn_id text NOT NULL UNIQUE,
  reply text NOT NULL UNIQUE,
  operator_ref text NOT NULL CHECK (operator_ref IN ('owner-a','owner-b'))
);
CREATE FUNCTION credit_donor() RETURNS trigger LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
BEGIN
  IF OLD.outcome <> 'published' OR NEW.outcome <> 'acknowledged'
     OR NEW.committed_ms IS NULL OR NEW.published_ms IS NULL OR NEW.ack_ms IS NULL
     OR OLD.reply_id <> NEW.reply_id OR OLD.attempt_id <> NEW.attempt_id
     OR OLD.job_id <> NEW.job_id THEN RETURN NEW; END IF;
  -- Serialize with sealing. A late acknowledgment cannot reopen a closed period.
  PERFORM FROM donation WHERE sealed IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  INSERT INTO contributions(job,turn_id,reply,operator_ref)
    SELECT j.id,j.turn_id,NEW.reply_id,a.operator_ref
    FROM compute.jobs j JOIN compute.attempts a ON (a.job_id,a.id)=(j.id,j.winner)
    WHERE j.id=NEW.job_id AND a.id=NEW.attempt_id AND j.state='candidate'
      AND NOT j.withdrawn AND a.started_ms IS NOT NULL AND a.ended_ms IS NOT NULL
      AND j.subject_ref='orbit-kitten' AND j.author_ref='studio-1' AND j.policy_version=7
      AND a.operator_ref IN ('owner-a','owner-b') AND a.operator_ref<>j.author_ref
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER kitten_donation AFTER UPDATE OF outcome ON compute.receipts
FOR EACH ROW EXECUTE FUNCTION credit_donor();

CREATE FUNCTION seal() RETURNS jsonb LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
DECLARE d donation%ROWTYPE; outputs jsonb;
BEGIN
  SELECT * INTO STRICT d FROM donation FOR UPDATE;
  IF d.sealed IS NOT NULL THEN RETURN d.sealed; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('operator',seller,'count',n) ORDER BY seller),'[]')
    INTO outputs FROM (SELECT operator_ref AS seller,count(*) AS n FROM contributions GROUP BY 1) s;
  UPDATE donation SET sealed=jsonb_build_object('format','ekza.kitten.donation/v1',
    'agent',d.agent,'creator','studio-1','period',d.period,'operators',outputs)
    RETURNING sealed INTO d.sealed;
  RETURN d.sealed;
END $$;
COMMIT;
