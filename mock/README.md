# Native Mockoon UI demo

Run `mise install`, `mise run install`, `mise run mock`, and in another terminal `mise run dev`.
The UI stays on http://127.0.0.1:5188 and uses http://127.0.0.1:18280/v1.
This is the single default Mockoon instance, providing demo data for UI/UX work.
Restart it to reset all demo changes.

Mockoon CLI is pinned in the application npm lockfile. Scoped overrides in
`package.json` address upstream dependency advisories, including
[Joi](https://github.com/advisories/GHSA-4528-x5fx-h6hg) and
[Minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249).
`mise run vuln` audits the full application and tool graph, including development dependencies.
No custom HTTP server is involved. `mise run mock:generate` checks finite fixture
invariants and emits the portable committed `mock/signer.json`.
Import `mock/signer.json` directly
into Mockoon Desktop if preferred. `mise run mock:check` checks demo data consistency
and detects committed JSON drift without writing files; it does not validate
authorization or backend behavior. JavaScript modules are build-time generators;
all request-time operations use native Mockoon templates and data buckets.
The CLI tasks bind loopback, enable local CORS and disable the admin API.

Demo logins: `owner`, `demo-operator`, `ux-review-1027`, and
`demo.operator.with.a.long.login.for.mobile.20261027`; password `11111111`.
The first login is owner, the others operators. OTP always uses `123456` with
an explicitly public demo QR secret. This simulates screens and session flows;
it does not verify a real authenticator, authorize real operations, contact a
Hub, run MPC, sign, broadcast or qualify backend security. Never enter real
passwords, keys or sensitive data into this environment.

Work data has an accepted vault, active EVM account, and linked transactions in
`signing`, `participation_completed`, and `signed`. Only `signed` contains final
result/transaction hashes. A fourth EVM pending-decision transaction supports approve/reject. Eight additional pending Tron transactions cover native transfer, TRC-20 transfer, activation, stake, delegation, recall, unstake and withdrawal. The Tron account and addresses are synthetic display examples. They include zero native fee limit, both resources, values beyond JavaScript safe integers and a uint256 maximum raw token amount; no token metadata or execution is asserted. A separate pending invitation supports owner
accept/reject UI. Transaction decision endpoints return a conflict for the three
already-decided seeded transactions. Invitation and vault reads share one record, so decisions remain consistent across lists and details. Hub pairing is explicitly displayed as
paired; begin/confirm/cancel return a clear demo conflict and perform no network
activity. Settings changes persist for the lifetime of the instance.

The source generator also seeds opaque EVM/Tron calls and both nested Bitcoin
action kinds, including every input/sequence, a null-address script output and
an own-account output. Tron examples include full TAPOS and timestamp fields.
Owner Settings can create, fully replace and delete RPC source identities;
mock writes discard endpoint/headers rather than store demo credentials.
Bitcoin context includes available, not-found and unavailable results; other
families return an empty collection. These are synthetic UI observations, not
network verification. Regenerate `mock/signer.json` before the browser journey.

Work lists support native sort and page/limit over the small seeded data set
(default30, maximum100); supported fields follow the current generated contract.
Pagination beyond the final page returns an empty list. Repeated `state` parameters on transactions and vaults select their union before counting and paging; duplicates do not duplicate rows. The user list uses the same sorting and pagination envelope. Native
responses cover every route used by the app; unknown routes and entity IDs
return problem envelopes. Requests without a full session receive401; owner
surfaces reject operators with403. GET status is available to fully authenticated
owners and operators; it reports configured pairing, not current Hub connectivity.
GET status returns401 for absent/expired sessions and403 for valid limited flows. Expired or limited auth flows are simulated,
not a substitute for real backend contract/security qualification.

Hub support (`GET /v1/hub-support`) serves one of several seeds, `supported`
by default: `no-answer` (`unknown` before the Hub's first answer),
`update-available` (deadline in about three days), `mandatory-patch`,
`refused`, `unrecognized` (`unknown` after an answer) and `hub-text` (markup-like
Hub text and a 256-byte word). Select one with
`curl -X PUT http://127.0.0.1:18280/v1/demo/hub-support/refused`; deadlines are
relative to the request time.

Stable vault/account/transaction IDs support saved detail links. Public hashes,
addresses and public keys are synthetic display material; no private material
is included.
