import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pilot } from "../../../ekza-rust-server/e2e/compute/fixture.mjs";

const schema = readFileSync(new URL("../characters/billing/kitten.sql", import.meta.url), "utf8");

test(
  "Kitten shadow accounting · last unit, retry, lost owner, expiry and immutable batch",
  { timeout: 45000 },
  async (t) => {
    const p = await pilot(t);
    await p.stop(); // Drive the real SQL events manually after the scheduler releases its lease.
    const sql = p.sql;
    sql("SET ekza.disposable_billing='yes'; " + schema);
    // Exported budgets must also pass the Devnet crank and program constraints.
    sql(`DO $$ DECLARE units bigint; BEGIN
      FOREACH units IN ARRAY ARRAY[0, 999, 1001, 5001000] LOOP
        BEGIN
          PERFORM kitten_shadow.fund(units);
          RAISE EXCEPTION 'accepted invalid budget %', units;
        EXCEPTION WHEN check_violation THEN NULL;
        END;
      END LOOP;
    END $$`);
    sql("SELECT kitten_shadow.fund(1000)");
    const job = (n) =>
      sql(`INSERT INTO jobs(id,turn_id,fingerprint,owner_epoch,created_ms,deadline_ms,subject_ref,author_ref,policy_version,state)
    VALUES ('j${n}','t${n}','demo',1,1,4102444800000,'orbit-kitten','studio-1',7,'queued')`);
    const balance = (account) =>
      Number(sql(`SELECT amount FROM kitten_shadow.balances WHERE account='${account}'`));
    const order = (n) => sql(`SELECT state FROM kitten_shadow.orders WHERE job='j${n}'`);
    job(1);
    job(2);
    assert.equal(order(1), "reserved");
    assert.equal(order(2), "unfunded");
    assert.equal(balance("available"), 0);
    assert.equal(balance("held"), 1000);
    sql(
      "UPDATE jobs SET state='running',fence=1 WHERE id='j1'; UPDATE jobs SET state='queued',fence=2 WHERE id='j1'"
    );
    assert.equal(balance("held"), 1000);
    sql(`DO $$ BEGIN
    PERFORM kitten_shadow.seal(); RAISE EXCEPTION 'sealed unresolved hold';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'unresolved jobs' THEN RAISE; END IF; END $$`);
    await p.start();
    assert.equal(order(1), "released");
    assert.equal(order(2), "unfunded");
    await p.stop();
    assert.equal(balance("available"), 1000);
    job(3);
    sql("UPDATE jobs SET withdrawn=true WHERE id='j3'; UPDATE jobs SET state='cancelled' WHERE id='j3'");
    assert.equal(order(3), "released");
    assert.equal(balance("held"), 0);
    job(4);
    sql("UPDATE kitten_shadow.orders SET reconcile_by=now()-interval '1 second' WHERE job='j4'");
    sql("SELECT kitten_shadow.reconcile(); SELECT kitten_shadow.reconcile()");
    assert.equal(order(4), "released");
    assert.equal(balance("available"), 1000);
    assert.equal(sql("SELECT count(*) FROM kitten_shadow.transfers WHERE kind='release'"), "3");
    const sealed = JSON.parse(sql("SELECT kitten_shadow.seal()"));
    assert.equal(sealed.remaining, 1000);
    assert.equal(sealed.fee, 0);
    assert.deepEqual(sealed.operators, []);
    job(5);
    assert.equal(order(5), "unfunded");
    sql("DELETE FROM jobs");
    assert.deepEqual(JSON.parse(sql("SELECT kitten_shadow.seal()")), sealed);
    sql(`DO $$ BEGIN
    UPDATE kitten_shadow.transfers SET amount=1000; RAISE EXCEPTION 'edited transfers';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'append-only shadow transfers' THEN RAISE; END IF; END $$`);
  }
);
