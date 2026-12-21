import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { authRoutes, authState } from "./auth.mjs";
import { workRoutes, workState } from "./work.mjs";
import { route, response, uuid } from "./helpers.mjs";
import { hubSupportSeeds, unbrokenHubWord } from "./seed.mjs";
// Finite fixture invariants, independent of a running backend or testing framework.
const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const hashPattern = /^sha256:[0-9a-f]{64}$/;
for (const vault of workState.vaults) {
  assert.match(vault.vault_id, idPattern);
  assert(["accepted", "invited", "rejected", "expired"].includes(vault.state));
  assert(vault.participants.length >= 2);
  assert(
    vault.access_rule.required_signer_ids.length +
      vault.access_rule.threshold_k >=
      2,
  );
  assert.match(vault.vault_hash, hashPattern);
  assert(
    vault.participants.some((p) => p.signer_id === workState.status.signer_id),
  );
}
for (const account of workState.accounts) {
  assert.match(account.account_id, idPattern);
  assert(
    workState.vaults.some(
      (v) => v.vault_id === account.vault_id && v.state === "accepted",
    ),
  );
  assert.equal(account.state, "active");
  assert(account.address && account.public_key && account.certificate_hash);
}
assert.deepEqual(
  workState.transactions.slice(0, 3).map((t) => t.state),
  ["signing", "participation_completed", "signed"],
);
for (const transaction of workState.transactions) {
  assert.match(transaction.transaction_id, idPattern);
  assert(
    workState.accounts.some((a) => a.account_id === transaction.account_id),
  );
  assert.match(transaction.intent_hash, hashPattern);
  assert(transaction.digests.every((d) => /^0x[0-9a-f]{64}$/.test(d)));
  assert.equal(
    Boolean(transaction.transaction_hash),
    transaction.state === "signed",
  );
  assert.equal(
    Boolean(transaction.result_payload_hash),
    transaction.state === "signed",
  );
  assert(transaction.received_at <= transaction.expires_at);
  if (transaction.decided_at)
    assert(transaction.received_at <= transaction.decided_at);
  if (transaction.view.family === "evm") {
  assert.match(transaction.view.action.event.to, /^0x[0-9a-fA-F]{40}$/);
  assert.match(transaction.view.action.event.value, /^[0-9]+$/);
  assert.equal(transaction.view.action.payment.mode, "self");
  assert.equal(transaction.view.action.built.type, 2);
  assert.equal(
    transaction.view.action.event.to,
    transaction.view.action.built.to,
  );
  } else if (transaction.view.family === "bitcoin") {
    const action = transaction.view.action;
    assert.equal(transaction.kind, action.kind);
    assert(["transfer", "transaction"].includes(action.kind));
    assert(action.inputs.length > 0 && action.outputs.length > 0);
    const total = (items) => items.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    assert.equal(total(action.inputs) - total(action.outputs), BigInt(action.fee));
    assert(action.inputs.every(input => Number.isInteger(input.sequence)));
    assert(action.outputs.every(output => typeof output.script_pubkey === "string"));
  } else {
    assert.equal(transaction.view.family, "tron");
    assert.equal(transaction.kind, transaction.view.action.kind);
    assert.equal(transaction.chain_gid, "tron:3448148188");
    assert.equal(workState.accounts.find((a) => a.account_id === transaction.account_id).chain_family, "tron");
    assert.equal(transaction.state, "pending_decision");
    assert.equal(transaction.decision, undefined);
  }
}
// Hub support seeds stay inside the contract's text limits; the long word is
// exactly the 256-byte `detail` maximum.
assert.equal(Buffer.byteLength(unbrokenHubWord), 256);
assert.equal(hubSupportSeeds.supported.state, "supported");
for (const item of Object.values(hubSupportSeeds)) {
  assert.equal(typeof item.update_required, "boolean");
  if (item.detail !== undefined) assert(item.detail.length <= 256);
  if (item.reason !== undefined) assert(item.reason.length <= 64);
  for (const line of item.policy?.lines ?? [])
    if (line.detail !== undefined) assert(line.detail.length <= 256);
  if (item.state === "update_required") assert(item.minimum_release && !item.latest_release);
}
const routes = [
  ...authRoutes,
  ...workRoutes,
  // Preflight must succeed before the unsupported-route fallback can match.
  route("OPTIONS", "/*", [response(204, "", { default: true })]),
  route("ALL", "/*", [
    response(
      404,
      {
        type: "urn:vks:signer:error:route.not_found",
        title: "Unsupported demo route",
        status: 404,
        code: "route.not_found",
        detail: "This route is not supported by the UI demo.",
      },
      { default: true },
    ),
  ]),
];
const environment = {
  uuid: uuid("environment"),
  lastMigration: 33,
  name: "Signer UI demo (native Mockoon)",
  endpointPrefix: "v1",
  latency: 0,
  port: 18280,
  hostname: "127.0.0.1",
  folders: [],
  routes,
  rootChildren: routes.map((r) => ({ type: "route", uuid: r.uuid })),
  proxyMode: false,
  proxyHost: "",
  proxyRemovePrefix: false,
  tlsOptions: {
    enabled: false,
    type: "CERT",
    pfxPath: "",
    certPath: "",
    keyPath: "",
    caPath: "",
    passphrase: "",
  },
  cors: true,
  headers: [
    { key: "Content-Type", value: "application/json" },
    { key: "Access-Control-Allow-Origin", value: "*" },
    {
      key: "Access-Control-Allow-Headers",
      value: "Content-Type, Authorization, X-Signer-Activity",
    },
    {
      key: "Access-Control-Allow-Methods",
      value: "GET, POST, PUT, DELETE, OPTIONS",
    },
  ],
  proxyReqHeaders: [],
  proxyResHeaders: [],
  data: [
    ["auth", authState],
    ["work", workState],
  ].map(([name, value]) => ({
    uuid: uuid(name),
    id: name,
    name,
    documentation: "Demo state reset on restart",
    value: JSON.stringify(value, null, 2),
  })),
  callbacks: [],
};
const primaryFile = new URL("./signer.json", import.meta.url);
const primaryJSON = JSON.stringify(environment, null, 2) + "\n";
if (process.argv.includes("--check")) {
  assert.equal(
    await readFile(primaryFile, "utf8"),
    primaryJSON,
    "Committed Mockoon configuration has drifted; run mise run mock:generate",
  );
  console.log(
    "Committed native configuration matches sources; fixture invariants passed.",
  );
} else {
  await writeFile(primaryFile, primaryJSON);
  console.log(
    "Generated native UI demo configuration; fixture invariants passed.",
  );
}
