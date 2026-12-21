// Public synthetic display data only; no signer keys or blockchain operations.
const hash = (digit) => `sha256:${digit.repeat(64)}`;
const now = "2026-10-25T10:00:00Z";
const expires = "2099-12-31T23:59:59Z";
export const ids = {
  signer: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
  vault: "16c6ee75-77c9-48d4-8bc0-27d19438561d",
  invitation: "aaaaaaaa-bbbb-4ccc-addd-eeeeeeeeeeee",
  account: "11de69a5-fae6-4d8b-a4a6-e5b6cbbe0172",
  transactions: [
    "ee6bdc6e-ddd0-4550-a266-afe339eac602",
    "22488e57-a8d3-4d91-a439-813a6793fca7",
    "79907980-dd77-4776-a85a-8d0dd4162743",
  ],
};
const vault = {
  vault_id: ids.vault,
  state: "accepted",
  vault_hash: hash("1"),
  participants: [
    {
      signer_id: ids.signer,
      required: true,
      identity_fingerprint: hash("2"),
      encryption_fingerprint: hash("3"),
    },
    {
      signer_id: "eeeeeeee-eeee-4eee-aeee-eeeeeeeeeeee",
      required: false,
      identity_fingerprint: hash("e"),
      encryption_fingerprint: hash("f"),
    },
  ],
  access_rule: {
    required_signer_ids: [ids.signer],
    additional_signer_ids: ["eeeeeeee-eeee-4eee-aeee-eeeeeeeeeeee"],
    threshold_k: 1,
  },
  received_at: now,
  expires_at: expires,
  decided_at: now,
};
const account = {
  account_id: ids.account,
  vault_id: ids.vault,
  address_format: "evm",
  chain_family: "evm",
  suite: "cb-mpc-ecdsa-mpa-c-v1",
  key_epoch: 1,
  state: "active",
  public_key:
    "0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798",
  address: "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf",
  certificate_hash: hash("4"),
  created_at: now,
  updated_at: now,
};
const to = "0x9f26238F0e11D91603d3c1a0A11aDB8a3Bd3b2f6";
const payment = {
  mode: "self",
  nonce: "7",
  gas_limit: "21000",
  max_fee_per_gas: "30000000000",
  max_priority_fee_per_gas: "1000000000",
};
const transactions = ["signing", "participation_completed", "signed"].map(
  (state, index) => ({
    transaction_id: ids.transactions[index],
    account_id: ids.account,
    kind: "transfer",
    chain_gid: "eip155:11155111",
    view: {
      family: "evm",
      action: {
        kind: "transfer",
        chain_id: "11155111",
        payment: { ...payment, nonce: String(7 + index) },
        event: { to, value: "1000" },
        built: {
          type: 2,
          to,
          value: "1000",
          calldata: "0x",
          nonce: String(7 + index),
          gas_limit: payment.gas_limit,
          max_fee_per_gas: payment.max_fee_per_gas,
          max_priority_fee_per_gas: payment.max_priority_fee_per_gas,
          authorization_list: [],
        },
      },
    },
    result_form: "transaction",
    digests: [`0x${String(index + 1).repeat(64)}`],
    intent_hash: hash(String(index + 5)),
    state,
    decision: "approved",
    decision_source: "manager",
    signing_attempt_id: `bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbb${index}`,
    ...(state === "signed"
      ? {
          transaction_hash: `0x${"9".repeat(64)}`,
          result_payload_hash: hash("9"),
        }
      : {}),
    received_at: "2026-10-25T09:00:00Z",
    expires_at: expires,
    decided_at: now,
    created_at: now,
    updated_at: now,
  }),
);
const invitation = {
  ...vault,
  vault_id: ids.invitation,
  state: "invited",
  decided_at: undefined,
  vault_hash: hash("a"),
};
const pending = {
  ...transactions[0],
  transaction_id: "ffffffff-ffff-4fff-afff-ffffffffffff",
  view: {
    ...transactions[0].view,
    action: {
      ...transactions[0].view.action,
      payment: { ...payment, nonce: "10" },
      built: { ...transactions[0].view.action.built, nonce: "10" },
    },
  },
  state: "pending_decision",
  decision: undefined,
  decision_source: undefined,
  signing_attempt_id: undefined,
  decided_at: undefined,
};
const tronTo = "TJRabPrwbZy45sbavfcjinPJC18kjpRTv8";
const tronAccount = { ...account, account_id: "77777777-7777-4777-a777-777777777777", address_format: "tron", chain_family: "tron", address: tronTo };
const tronActions = [
  { kind: "transfer", to: tronTo, amount: "9007199254740993", fee_limit: "0" },
  { kind: "trc20_transfer", token: "TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8", to: tronTo, amount: "115792089237316195423570985008687907853269984665640564039457584007913129639935", fee_limit: "100000000" },
  { kind: "account_create", to: tronTo },
  { kind: "stake", resource: "energy", amount: "9223372036854775807" },
  { kind: "delegate_resource", to: tronTo, resource: "bandwidth", amount: "9007199254740993" },
  { kind: "undelegate_resource", to: tronTo, resource: "energy", amount: "9007199254740993" },
  { kind: "unstake", resource: "bandwidth", amount: "9007199254740993" },
  { kind: "withdraw_unstaked" },
  { kind: "contract_call", to: tronTo, value: "0", data: "0xdeadbeef", fee_limit: "100000000" },
];
const tronTransactions = tronActions.map((action, index) => ({
  ...pending,
  transaction_id: `88888888-8888-4888-a888-88888888888${index}`,
  account_id: tronAccount.account_id,
  chain_gid: "tron:3448148188",
  kind: action.kind,
  view: { family: "tron", network: "Nile (tron:3448148188)", ref_block_bytes: "abcd", ref_block_hash: "0123456789abcdef", timestamp_unix_ms: 1794700000000, expiration_unix_ms: 4102444799000, action },
  digests: [`0x${(index + 16).toString(16).padStart(64, "0")}`],
  intent_hash: `sha256:${(index + 32).toString(16).padStart(64, "0")}`,
}));
const opaque = {
  ...pending, transaction_id: "99999999-9999-4999-a999-999999999999", kind: "contract_call",
  view: { family: "evm", action: { kind: "contract_call", chain_id: "11155111", payment: { ...payment, gas_limit: "180000" }, event: { to, value: "0", data: "0xdeadbeef" }, built: { ...transactions[0].view.action.built, gas_limit: "180000", value: "0", calldata: "0xdeadbeef" } } },
};
const bitcoinAccount = { ...account, account_id: "66666666-6666-4666-a666-666666666666", address_format: "bitcoin", chain_family: "bitcoin", address: "tb1qfm7yfh25dh6t9s3gwv4ghwypgl38w8ut0fr8yj" };
const bitcoinTransactions = ["transfer", "transaction"].map((kind, index) => ({
  ...pending, transaction_id: `55555555-5555-4555-a555-55555555555${index}`, account_id: bitcoinAccount.account_id, chain_gid: "bip122:000000000933ea01ad0ee984209779ba", kind,
  view: { family: "bitcoin", network: "Bitcoin testnet", action: { kind, version: 2, lock_time: 0,
    inputs: [0, 1, 2].map((vout) => ({ txid: "ab".repeat(32), vout, amount: "10000", script_pubkey: "0014" + "12".repeat(20), sequence: 4294967293 })),
    outputs: [{ amount: "18000", address: null, script_pubkey: "6a02abcd" }, { amount: "11000", address: bitcoinAccount.address, script_pubkey: "0014" + "34".repeat(20) }],
    fee: "1000", vsize: 340,
  } },
}));
export const workSeed = {
  vaults: [vault, invitation],
  accounts: [account, tronAccount, bitcoinAccount],
  transactions: [...transactions, pending, opaque, ...tronTransactions, ...bitcoinTransactions],
  settings: { name: "Demo signer", max_accounts: 100, updated_at: now },
  hubSupportSeed: "supported",
  rpcSources: { "bip122:000000000933ea01ad0ee984209779ba": { chain_gid: "bip122:000000000933ea01ad0ee984209779ba", source_id: "44444444-4444-4444-a444-444444444444" } },
  status: {
    state: "ready",
    signer_id: ids.signer,
    name: "Demo signer",
    identity_fingerprint: hash("2"),
    encryption_fingerprint: hash("3"),
    pairing_state: "paired",
    hub_name: "Demo signer",
    hub_name_status: "accepted",
    observed_at: now,
  },
  pairing: {
    state: "paired",
    hub_id: "cccccccc-cccc-4ccc-accc-cccccccccccc",
    identity_public_key: "PUBLIC-DEMO-IDENTITY",
    identity_fingerprint: hash("b"),
    endpoint: "https://hub.example.invalid",
    paired_at: now,
  },
  audit: [
    {
      audit_event_id: "dddddddd-dddd-4ddd-addd-dddddddddddd",
      signer_id: ids.signer,
      vault_id: ids.vault,
      account_id: ids.account,
      sequence: 1,
      actor: { kind: "system" },
      event_type: "demo.seeded",
      event_payload_hash: hash("c"),
      canonical_hash: hash("d"),
      explanation: "Synthetic UI data; no signing or broadcast occurred.",
      created_at: now,
    },
  ],
};

// Hub support answers, one per demo seed. Times are Mockoon templates relative
// to the request, so deadlines stay in the future. Switch the served seed with
// `PUT /v1/demo/hub-support/<name>`; the instance starts on "supported".
const at = (shift) => `{{dateTimeShift ${shift}}}`;
const policy = (current) => ({
  issued_at: at("hours=-6"),
  lines: [
    { line: "0.14", released_at: "2026-10-01T09:00:00Z", supported_until: at("days=-2"), latest_patch: 4, detail: "Superseded by 0.15." },
    { line: "0.15", released_at: "2026-11-20T09:00:00Z", latest_patch: 3, ...current },
    { line: "0.16", released_at: at("days=-1"), latest_patch: 0 },
  ],
});
// Exactly 256 bytes with no break opportunity, the contract's `detail` limit.
export const unbrokenHubWord = "https://hub.example.invalid/notes/" + "a".repeat(256 - 34);
export const markupHubText =
  '<script>alert("hub")</script> <b>bold</b> **markdown** [link](https://example.invalid) &amp; <img src=x onerror=alert(1)>';
export const hubSupportSeeds = {
  supported: {
    release_version: "0.16.0",
    capabilities: ["transaction.sign.v1"],
    hub_release_version: "0.16.2",
    state: "supported",
    latest_release: "0.16.0",
    update_required: false,
    observed_at: at("minutes=-2"),
    policy: policy({}),
  },
  "no-answer": { state: "unknown", update_required: false },
  "update-available": {
    release_version: "0.15.1",
    capabilities: ["transaction.sign.v1"],
    hub_release_version: "0.16.2",
    state: "update_available",
    latest_release: "0.16.0",
    supported_until: at("days=3 hours=2"),
    update_required: false,
    reason: "line_expired",
    detail: "Release line 0.15 reaches the end of support. Move to 0.16.",
    observed_at: at("minutes=-2"),
    policy: policy({ supported_until: at("days=3 hours=2"), detail: "Ends after 0.16 has been out for a week." }),
  },
  "mandatory-patch": {
    release_version: "0.15.1",
    capabilities: ["transaction.sign.v1"],
    hub_release_version: "0.16.2",
    state: "update_available",
    latest_release: "0.15.3",
    supported_until: at("days=2"),
    update_required: true,
    reason: "patch_required",
    detail: "0.15.3 fixes a signing session timeout. Earlier 0.15 patches are refused from the deadline.",
    observed_at: at("minutes=-2"),
    policy: policy({ minimum_patch: 3, minimum_patch_from: at("days=2") }),
  },
  refused: {
    release_version: "0.14.4",
    capabilities: ["transaction.sign.v1"],
    state: "update_required",
    minimum_release: "0.15.0",
    update_required: true,
    reason: "line_expired",
    detail: "Release line 0.14 is no longer supported.",
    observed_at: at("minutes=-2"),
    policy: policy({}),
  },
  unrecognized: {
    release_version: "0.16.0",
    capabilities: ["transaction.sign.v1"],
    state: "unknown",
    update_required: false,
    observed_at: at("minutes=-2"),
  },
  "hub-text": {
    release_version: "0.15.1",
    capabilities: ["transaction.sign.v1"],
    hub_release_version: "0.16.2",
    state: "update_available",
    latest_release: "0.16.0",
    supported_until: at("days=1"),
    update_required: false,
    reason: "<b>future_reason</b>",
    detail: unbrokenHubWord,
    observed_at: at("minutes=-2"),
    policy: policy({ detail: markupHubText }),
  },
};
