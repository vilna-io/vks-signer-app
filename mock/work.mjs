import { route, response, condition, list } from "./helpers.mjs";
import { hubSupportSeeds, workSeed } from "./seed.mjs";
export const workState = workSeed;
const token = `(replace (header 'Authorization') 'Bearer ' '')`;
const session = `(dataRaw 'auth' (concat 'sessions.' ${token} '.session'))`;
const full = `{{#if ${session}}}
{{#if (gt (dateFormat (dataRaw 'auth' (concat 'sessions.' ${token} '.session.expires_at')) 't') (now 't'))}}
{{#if (gt (dateFormat (dataRaw 'auth' (concat 'sessions.' ${token} '.session.idle_expires_at')) 't') (now 't'))}}
{{#if (eq (dataRaw 'auth' (concat 'sessions.' ${token} '.session.flow.state')) 'authenticated')}}true{{/if}}
{{/if}}
{{/if}}
{{/if}}`.replaceAll("\n", "");
const validSession = `{{#if ${session}}}{{#if (gt (dateFormat (objectPath ${session} 'expires_at') 'T') (now 'T'))}}{{#if (gt (dateFormat (objectPath ${session} 'idle_expires_at') 'T') (now 'T'))}}true{{/if}}{{/if}}{{/if}}`;
const statusGuards = () => [
  response(401, problem(401, "session.required", "A valid demo session is required"), {
    rules: [{ ...condition(validSession, "true"), invert: true }],
  }),
  response(403, problem(403, "auth.forbidden", "Authenticated session required"), {
    rules: [{ ...condition(`{{objectPath ${session} 'flow.state'}}`, "authenticated"), invert: true }],
  }),
];
const owner = `{{data 'auth' (concat 'sessions.' ${token} '.session.user.role')}}`;
const problem = (status, code, detail) => ({
  type: `urn:vks:signer:error:${code}`,
  title: detail,
  status,
  code,
  detail,
});
const guards = (ownerOnly = false) => [
  response(
    401,
    problem(401, "session.required", "A full demo session is required"),
    {
      rules: [condition(full, "true", "equals")].map((r) => ({
        ...r,
        invert: true,
      })),
    },
  ),
  ...(ownerOnly
    ? [
        response(403, problem(403, "user.forbidden", "Owner access required"), {
          rules: [{ ...condition(owner, "owner"), invert: true }],
        }),
      ]
    : []),
];
const missing = () =>
  response(404, problem(404, "entity.not_found", "Demo entity not found"), {
    default: true,
  });
export const workRoutes = [];
workRoutes.push(
  route("GET", "/settings/rpc-sources", [
    ...guards(true),
    response(200, `{"items":[{{#each (dataRaw 'work' 'rpcSources')}}{{#unless @first}},{{/unless}}{{{stringify this}}}{{/each}}]}`, { default: true }),
  ]),
  route("PUT", "/settings/rpc-sources/:chain", [
    ...guards(true),
    response(200, `{{setData 'set' 'work' (concat 'rpcSources.' (urlParam 'chain')) (object chain_gid=(urlParam 'chain') source_id=(uuid))}}{{{stringify (dataRaw 'work' (concat 'rpcSources.' (urlParam 'chain')))}}}`, { default: true }),
  ]),
  route("DELETE", "/settings/rpc-sources/:chain", [
    ...guards(true),
    response(204, `{{setData 'del' 'work' (concat 'rpcSources.' (urlParam 'chain'))}}`, { default: true }),
  ]),
);
for (const transaction of workState.transactions) {
  const isBitcoin = transaction.view?.family === "bitcoin";
  const items = isBitcoin ? transaction.view.action.inputs.map((input, input_index) => {
    const result = input_index === 0 ? { status: "available", amount: input.amount, script_pubkey: input.script_pubkey, best_block_hash: "cd".repeat(32) }
      : input_index === 1 ? { status: "not_found" } : { status: "unavailable", reason: "timeout" };
    return `{"kind":"bitcoin_prevout","input_index":${input_index},"source_id":{{#if (getVar 'source')}}"{{objectPath (getVar 'source') 'source_id'}}"{{else}}null{{/if}},"observed_at":"{{now "yyyy-MM-dd'T'HH:mm:ss.SSSxxx"}}","result":{{#if (getVar 'source')}}${JSON.stringify(result)}{{else}}{"status":"unavailable","reason":"not_configured"}{{/if}} }`;
  }).join(",") : "";
  const body = `{{setVar 'source' (dataRaw 'work' 'rpcSources.${transaction.chain_gid}')}}{"intent_hash":${JSON.stringify(transaction.intent_hash)},"items":[${items}]}`;
  workRoutes.push(route("GET", `/transactions/${transaction.transaction_id}/context`, [
    ...guards(),
    response(200, body, { default: true }),
  ]));
}
for (const [path, collection, key, ownerOnly, sort] of [
  ["vaults", "vaults", "vault_id", false, "-received_at"],
  ["accounts", "accounts", "account_id", false, "-created_at"],
  ["transactions", "transactions", "transaction_id", false, "-received_at"],
  ["invitations", "vaults", "vault_id", true, "-received_at"],
  ["audit-events", "audit", "audit_event_id", true, "-created_at"],
]) {
  workRoutes.push(
    route("GET", `/${path}`, [
      ...guards(ownerOnly),
      response(200, list(collection, sort, path === "invitations"), {
        default: true,
      }),
    ]),
  );
  if (collection === "audit") continue;
  const found = `(find (dataRaw 'work' '${collection}') (object ${key}=(urlParam 'id')))`;
  workRoutes.push(
    route("GET", `/${path}/:id`, [
      ...guards(ownerOnly),
      response(200, `{"item":{{{stringify ${found}}}} }`, {
        rules: [condition(`{{#if ${found}}}true{{/if}}`, "true")],
      }),
      missing(),
    ]),
  );
}
for (const [path, property] of [
  ["settings", "settings"],
  ["status", "status"],
  ["hub-pairing", "pairing"],
])
  workRoutes.push(
    route("GET", `/${path}`, [
      ...(path === "status" ? statusGuards() : guards(true)),
      response(200, `{"item":{{data 'work' '${property}'}} }`, {
        default: true,
      }),
    ]),
  );
workRoutes.push(
  route("PUT", "/settings", [
    ...guards(true),
    response(
      200,
      `{{setData 'merge' 'work' 'settings' (bodyRaw)}}
{{setData 'set' 'work' 'settings.updated_at' (now "yyyy-MM-dd'T'HH:mm:ss.SSSxxx")}}
{{setData 'set' 'work' 'status.name' (dataRaw 'work' 'settings.name')}}{"item":{{data 'work' 'settings'}} }`,
      { default: true },
    ),
  ]),
);
for (const action of ["begin", "confirm", "cancel"])
  workRoutes.push(
    route("POST", `/hub-pairing/actions/${action}`, [
      ...guards(true),
      response(
        409,
        problem(
          409,
          "hub_pairing.already_paired",
          "Demo node is paired; no Hub connection is performed",
        ),
        { default: true },
      ),
    ]),
  );
for (const [path, collection, key, ownerOnly, actions] of [
  ["invitations", "vaults", "vault_id", true, ["accept", "reject"]],
  [
    "transactions",
    "transactions",
    "transaction_id",
    false,
    ["approve", "reject"],
  ],
]) {
  for (const action of actions) {
    const responses = [...guards(ownerOnly)];
    workState[collection].forEach((item, index) => {
      const allowed = path === "invitations" ? "invited" : "pending_decision";
      const rules = [condition("{{urlParam 'id'}}", item[key])];
      responses.push(
        response(
          409,
          problem(
            409,
            "decision.invalid_state",
            "Demo entity already has a decision",
          ),
          {
            rules: [
              ...rules,
              {
                ...condition(
                  `{{data 'work' '${collection}.${index}.state'}}`,
                  allowed,
                ),
                invert: true,
              },
            ],
          },
        ),
      );
      const state =
        action === "accept"
          ? "accepted"
          : action === "approve"
            ? "approved"
            : "rejected";
      responses.push(
        response(
          path === "transactions" ? 200 : 204,
          `{{setData 'set' 'work' '${collection}.${index}.state' '${state}'}}
{{setData 'set' 'work' '${collection}.${index}.decided_at' (now "yyyy-MM-dd'T'HH:mm:ss.SSSxxx")}}${path === "transactions" ? `{{setData 'set' 'work' '${collection}.${index}.updated_at' (dataRaw 'work' '${collection}.${index}.decided_at')}}{{setData 'set' 'work' '${collection}.${index}.decision' '${action === "approve" ? "approved" : "rejected"}'}}{{setData 'set' 'work' '${collection}.${index}.decision_source' 'manager'}}{"item":{{data 'work' '${collection}.${index}'}} }` : ""}`,
          { rules },
        ),
      );
    });
    workRoutes.push(
      route("POST", `/${path}/:id/actions/${action}`, [
        ...responses,
        missing(),
      ]),
    );
  }
}

// GET answers the selected Hub support seed; the demo-only PUT selects it.
// Selection needs no session: it changes only what this local demo serves.
workRoutes.push(
  route("GET", "/hub-support", [
    ...guards(),
    ...Object.entries(hubSupportSeeds)
      .filter(([name]) => name !== "supported")
      .map(([name, item]) =>
        response(200, JSON.stringify({ item }), {
          rules: [condition(`{{data 'work' 'hubSupportSeed'}}`, name)],
        }),
      ),
    response(200, JSON.stringify({ item: hubSupportSeeds.supported }), { default: true }),
  ]),
  route("PUT", "/demo/hub-support/:seed", [
    response(404, problem(404, "entity.not_found", "Unknown Hub support seed"), {
      rules: [condition(`{{#if (includes ' ${Object.keys(hubSupportSeeds).join(" ")} ' (concat ' ' (urlParam 'seed') ' '))}}true{{/if}}`, "true")].map((r) => ({ ...r, invert: true })),
    }),
    response(204, `{{setData 'set' 'work' 'hubSupportSeed' (urlParam 'seed')}}`, { default: true }),
  ]),
);
