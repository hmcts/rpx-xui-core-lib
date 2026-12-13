# Core Lib migration factory

Run the factory alongside EXUI-5327 delivery. It records upstream changes and
checks Core results for a specific attempt. An XUI orchestrator assigns and
repeats the analysis, implementation, review and validation work. Each agent
receives pinned revisions, a bounded slice, owned paths, and a specific output.

## Run a slice

1. Start from a fresh Core checkout and complete the locked setup in
   [Development](development.md). Update the four upstream Git object stores
   through the approved remotes. Keep their worktrees and local changes intact.
2. Observe upstream tips and compare their committed paths with the current
   legacy disposition ledger. Each receipt uses a new path outside Core.

   ```sh
   node scripts/migration-factory.mjs discover "$upstream_checkouts" "$attempt_dir/discovery.json"
   ```

   The directory must contain the four repository roots named in the ledger.
   Refresh missing Git objects through the approved remote and retry with a new
   receipt. Reobserve tips before accepting a slice. The diff is an input to
   analysis. Advance a source pin only after relevant behaviour has an assessed
   disposition.
3. Have the analyser map each in-scope legacy assertion to Core's required test
   ID, consumer and intended behaviour. Record unassessed, skipped and partial
   scenarios explicitly. Agree intentional behaviour changes with the owning
   team. Assign the builder only the files needed for that slice. Have a
   separately assigned reviewer check the pinned legacy behaviour, candidate
   diff and test inventory. The reviewer owns the acceptance criteria.
4. Complete focused proof, then freeze the reviewed Core candidate. The
   supervisor captures its checkout SHA, source snapshot and dirty flag and
   allocates a fresh UUID before running the full suite in an isolated checkout.

   ```sh
   CORE_EVIDENCE_RUN_ID="$invocation_id" node scripts/core-yarn.mjs test:all
   ```

   Retain the
   suite log and `test-results/` with the same attempt. The existing full
   runner clears `test-results/` on each execution.
5. From the same reviewed Core checkout, verify the retained run. Supply the
   anticipated source SHA, source snapshot and dirty flag independently, and
   obtain the run, invocation and attempt identities from the supervisor's
   execution record. The expected-identity file has the six fields in
   `test-results/lane-provenance/run.json`. Keep it and the retained reports
   outside builder control. Keep the checkout content fixed during verification.

   ```sh
   node scripts/migration-factory.mjs verify-core "$attempt_dir" \
     "$attempt_dir/expected.json" "$attempt_dir/core-verification.json"
   ```

   Use an attempt root containing the retained `test-results/`. Only a verified
   receipt identifies the archive to hand to the consumer worker. Copy that
   archive to the consumer's evidence directory and match SHA-256 before and
   after install. A separate compatibility matrix can diagnose differences in
   the dependency graph. It builds a different archive.
6. Run baseline, candidate and rollback against one pinned application checkout,
   with synthetic data and a frozen scenario. Verify candidate package
   resolution, production bundle selection and actual behaviour. Prove the
   scenario catches a relevant fault in isolation, then restore the checked
   content. For the first shadow replay, use AO Reinvite's role validation and
   submission flow. My Work needs a broader follow-up covering the shared
   compilation scope, service token, ownership key and task/case-list refresh.
7. Return failures to the responsible builder and start a new attempt with a
   fresh evidence directory. Keep the earlier failure and its original
   classification. Stop retries when there is no meaningful change in the
   candidate or failure mechanism. Retain exact package, application and
   environment identities, executed and skipped counts, review findings and
   any approved variance.

Local receipts and their hashes correlate evidence within the controlled
checkout. They carry no signature. Keep expected inputs, test selection,
verifier code and retained reports under reviewer or supervisor control.
A Core verification receipt covers the Core run. The consumer rehearsal and
human sign-off have their own evidence.

## Handoff

Use an advisory checkpoint until takeover is approved. Record the incumbent
and proposed owners, ownership epoch, Core and application SHAs, assessed
source refs, active slices, PR heads and run identities, blocked decisions and
shadow evidence digests. Reconcile that checkpoint with current Git and CI
state after the incumbent drains overlapping work. Both owners must
acknowledge the same checkpoint and adopt one shared ownership control
before either process can make further overlapping changes. Shadow runs can
continue independently while the handoff is pending.

Core remains private. Registry/channel, supported peer and Translation identity
decisions, exact application acceptance, release and deployment remain subject
to their existing owner approvals. Use the tested artifact digest in future
release decisions.
