-- Single disposable Orbit Kitten experiment. No production migration, wallets or real assets.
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

-- One prefunded test allowance, 6 decimals, one immutable tariff per experiment.
CREATE TABLE budget (
  agent text PRIMARY KEY CHECK (agent = 'orbit-kitten'),
  funded bigint NOT NULL CHECK (funded BETWEEN 1000 AND 5000000 AND funded % 1000 = 0),
  available bigint NOT NULL CHECK (available BETWEEN 0 AND funded),
  period uuid NOT NULL DEFAULT gen_random_uuid(),
  sealed boolean NOT NULL DEFAULT false
);
CREATE TABLE orders (
  job text PRIMARY KEY, turn_id text NOT NULL UNIQUE,
  reconcile_by timestamptz NOT NULL,
  state text NOT NULL CHECK (state IN ('unfunded','reserved','accepted','released','captured')),
  reason text, attempt text UNIQUE, reply text UNIQUE, operator_ref text,
  CHECK (state NOT IN ('accepted','captured') OR
    (attempt IS NOT NULL AND reply IS NOT NULL AND operator_ref IS NOT NULL))
);
CREATE INDEX open_kitten_orders ON orders(reconcile_by) WHERE state IN ('reserved','accepted');

-- A transfer is a single balanced pair. Test amounts are integer microcredits.
-- The ledger deliberately has no cascading relationship to disposable Compute data.
CREATE TABLE transfers (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ref text NOT NULL, kind text NOT NULL, src text NOT NULL, dst text NOT NULL,
  amount bigint NOT NULL CHECK(amount > 0),
  UNIQUE (ref,kind),
  CHECK (CASE kind
    WHEN 'fund' THEN src='test-issuer' AND dst='available' AND ref='orbit-kitten'
    WHEN 'reserve' THEN src='available' AND dst='held' AND amount=1000
    WHEN 'release' THEN src='held' AND dst='available' AND amount=1000
    WHEN 'operator' THEN src='held' AND dst LIKE 'operator:%' AND amount=900
    WHEN 'fee' THEN src='held' AND dst='ekza' AND amount=100
    ELSE false END)
);
CREATE FUNCTION immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append-only shadow transfers'; END $$;
CREATE TRIGGER immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON transfers
FOR EACH STATEMENT EXECUTE FUNCTION immutable();

CREATE FUNCTION fund(units bigint) RETURNS void LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
BEGIN
  INSERT INTO budget(agent,funded,available) VALUES ('orbit-kitten',units,units);
  INSERT INTO transfers(ref,kind,src,dst,amount) VALUES ('orbit-kitten','fund','test-issuer','available',units);
END $$;

CREATE FUNCTION release_hold(key text, why text) RETURNS void LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
BEGIN
  UPDATE orders SET state='released',reason=why WHERE job=key AND state IN ('reserved','accepted');
  IF FOUND THEN
    UPDATE budget SET available=available+1000;
    INSERT INTO transfers(ref,kind,src,dst,amount) VALUES (key,'release','held','available',1000);
  END IF;
END $$;

CREATE FUNCTION job_event() RETURNS trigger LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
DECLARE paid boolean;
BEGIN
  IF NEW.subject_ref <> 'orbit-kitten' OR NEW.author_ref <> 'studio-1' OR NEW.policy_version <> 7 THEN
    RETURN NEW;
  END IF;
  IF TG_OP='INSERT' THEN
    -- Conditional debit serializes simultaneous last-unit reservations.
    UPDATE budget SET available=available-1000 WHERE available>=1000 AND NOT sealed;
    paid := FOUND;
    INSERT INTO orders(job,turn_id,reconcile_by,state)
    VALUES (NEW.id,NEW.turn_id,to_timestamp(NEW.deadline_ms/1000.0)+interval '24 hours',
      CASE WHEN paid THEN 'reserved' ELSE 'unfunded' END);
    IF paid THEN
      INSERT INTO transfers(ref,kind,src,dst,amount) VALUES (NEW.id,'reserve','available','held',1000);
    END IF;
  END IF;
  IF NEW.withdrawn OR NEW.state IN ('cancelled','failed','expired') THEN
    PERFORM release_hold(NEW.id,CASE WHEN NEW.withdrawn THEN 'withdrawn' ELSE NEW.state END);
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION receipt_event() RETURNS trigger LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
DECLARE seller text; current_order orders%ROWTYPE;
BEGIN
  SELECT * INTO current_order FROM orders WHERE job=NEW.job_id FOR UPDATE;
  IF NOT FOUND OR current_order.state NOT IN ('reserved','accepted') THEN RETURN NEW; END IF;
  IF clock_timestamp() >= current_order.reconcile_by THEN
    PERFORM release_hold(NEW.job_id,'timeout');
    RETURN NEW;
  END IF;
  SELECT a.operator_ref INTO seller FROM compute.jobs j
    JOIN compute.attempts a ON (a.job_id,a.id)=(j.id,j.winner)
    WHERE j.id=NEW.job_id AND a.id=NEW.attempt_id AND j.state='candidate'
    AND NOT j.withdrawn AND a.started_ms IS NOT NULL AND a.ended_ms IS NOT NULL;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.outcome='discarded' THEN
    PERFORM release_hold(NEW.job_id,'discarded');
  ELSIF NEW.outcome='committed' AND NEW.committed_ms IS NOT NULL THEN
    UPDATE orders SET state='accepted',attempt=NEW.attempt_id,reply=NEW.reply_id,operator_ref=seller
      WHERE job=NEW.job_id AND state='reserved';
  ELSIF NEW.outcome='published' AND NEW.published_ms IS NOT NULL THEN
    UPDATE orders SET state='captured'
      WHERE job=NEW.job_id AND state='accepted' AND attempt=NEW.attempt_id
      AND reply=NEW.reply_id AND operator_ref=seller;
    IF FOUND THEN
      INSERT INTO transfers(ref,kind,src,dst,amount) VALUES
        (NEW.job_id,'operator','held','operator:'||seller,900),
        (NEW.job_id,'fee','held','ekza',100);
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER kitten_job AFTER INSERT OR UPDATE OF state,withdrawn ON compute.jobs
FOR EACH ROW EXECUTE FUNCTION job_event();
CREATE TRIGGER kitten_receipt AFTER INSERT OR UPDATE OF outcome ON compute.receipts
FOR EACH ROW EXECUTE FUNCTION receipt_event();

CREATE FUNCTION reconcile() RETURNS void LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
DECLARE item record;
BEGIN
  FOR item IN SELECT job FROM orders WHERE state IN ('reserved','accepted')
    AND reconcile_by <= clock_timestamp() ORDER BY job FOR UPDATE LOOP
    PERFORM release_hold(item.job,'timeout');
  END LOOP;
END $$;

CREATE VIEW balances AS
SELECT account, sum(delta)::bigint AS amount FROM (
  SELECT src AS account,-amount AS delta FROM transfers
  UNION ALL SELECT dst,amount FROM transfers
) AS movements GROUP BY account;

-- Repeated exports return the same totals. One operator line covers every accepted publication.
CREATE FUNCTION seal() RETURNS jsonb LANGUAGE plpgsql
SET search_path = kitten_shadow, pg_catalog AS $$
DECLARE b budget%ROWTYPE; outputs jsonb; gross bigint; fee bigint;
BEGIN
  PERFORM reconcile();
  SELECT * INTO STRICT b FROM budget FOR UPDATE;
  IF EXISTS (SELECT FROM orders WHERE state IN ('reserved','accepted')) THEN
    RAISE EXCEPTION 'unresolved jobs';
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('operator',seller,'count',n,'net',net) ORDER BY seller),'[]'),
         COALESCE(sum(net),0) INTO outputs,gross
    FROM (SELECT substring(dst FROM 10) AS seller,count(*) AS n,sum(amount) AS net
          FROM transfers WHERE kind='operator' GROUP BY dst) s;
  SELECT COALESCE(sum(amount),0) INTO fee FROM transfers WHERE kind='fee';
  IF b.funded<>b.available+gross+fee OR gross<>9*fee
     OR fee<>100*(SELECT count(*) FROM orders WHERE state='captured')
     OR (SELECT amount FROM balances WHERE account='available') IS DISTINCT FROM b.available
     OR EXISTS (SELECT FROM balances WHERE account='held' AND amount<>0) THEN
    RAISE EXCEPTION 'shadow reconciliation failed';
  END IF;
  UPDATE budget SET sealed=true;
  RETURN jsonb_build_object('format','ekza.kitten.shadow/v1','agent',b.agent,'period',b.period,'funded',b.funded,
    'remaining',b.available,'fee',fee,'operators',outputs);
END $$;
COMMIT;
