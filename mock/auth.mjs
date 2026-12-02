import { route, response, condition, list } from "./helpers.mjs";

// Public, deliberately non-secure UI simulation. All mutations below run in Mockoon.
const logins = [
  "owner",
  "ux-review-1027",
  "demo-operator",
  "demo.operator.with.a.long.login.for.mobile.20261027",
];
export const authState = {
  users: {},
  access: {},
  sessions: {},
  setups: {},
  policy: "optional",
};
for (const [index, login] of logins.entries()) {
  const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
  authState.users[id] = {
    user_id: id,
    login,
    role: index ? "operator" : "owner",
    status: "active",
    totp_enabled: false,
    created_at: "2026-10-27T00:00:00Z",
    updated_at: "2026-10-27T00:00:00Z",
  };
  authState.access[id] = { password: "11111111" };
}
const token = `(replace (header 'Authorization') 'Bearer ' '')`;
const current = `(dataRaw 'auth' (concat 'sessions.' ${token} '.session'))`;
const uid = `(objectPath ${current} 'user.user_id')`;
const user = `(dataRaw 'auth' (concat 'users.' ${uid}))`;
const access = `(dataRaw 'auth' (concat 'access.' ${uid}))`;
const policy = `(dataRaw 'auth' 'policy')`;
const flow = `(objectPath ${current} 'flow.state')`;
const target = `(dataRaw 'auth' (concat 'users.' (urlParam 'userId')))`;
const now = `(now "yyyy-MM-dd'T'HH:mm:ss.SSSxxx")`;
const expiry = `(dateTimeShift hours=12)`;
const valid = `{{#if ${current}}}{{#if (gt (dateFormat (objectPath ${current} 'expires_at') 'T') (now 'T'))}}{{#if (gt (dateFormat (objectPath ${current} 'idle_expires_at') 'T') (now 'T'))}}true{{/if}}{{/if}}{{/if}}`;
const full = `{{#if (eq ${flow} 'authenticated')}}true{{/if}}`;
const owner = `{{#if (eq (objectPath ${current} 'user.role') 'owner')}}true{{/if}}`;
const confirmation = `{{#if (objectPath ${user} 'totp_enabled')}}{{#if (eq (bodyRaw 'confirmation.kind') 'totp')}}{{#if (eq (bodyRaw 'confirmation.code') '123456')}}true{{/if}}{{/if}}{{else}}{{#if (eq (bodyRaw 'confirmation.kind') 'password')}}{{#if (eq (bodyRaw 'confirmation.password') (objectPath ${access} 'password'))}}true{{/if}}{{/if}}{{/if}}`;
function problem(status, code, detail) {
  return {
    type: `urn:vks:signer:error:${code}`,
    title: detail,
    status,
    code,
    detail,
  };
}
const err = (status, code, detail, template, value = "true") =>
  response(status, problem(status, code, detail), {
    rules: [condition(template, value)],
    default: false,
  });
const unauthorized = () =>
  err(401, "auth.unauthorized", "Authentication required", valid, "");
const restricted = () =>
  err(403, "auth.forbidden", "Authenticated session required", full, "");
const ownerOnly = () =>
  err(403, "auth.forbidden", "Owner access required", owner, "");
const badConfirmation = () =>
  err(401, "auth.unauthorized", "Invalid confirmation", confirmation, "");
const missingTarget = () =>
  err(
    404,
    "user.not_found",
    "User not found",
    `{{#if ${target}}}true{{/if}}`,
    "",
  );
const ok = (status, body) => response(status, body, { default: true });
const guards = (isOwner = false, confirm = false) => [
  unauthorized(),
  restricted(),
  ...(isOwner ? [ownerOnly()] : []),
  ...(confirm ? [badConfirmation()] : []),
];
const set = (path, value) => `{{setData 'set' 'auth' ${path} ${value}}}`;
const del = (path) => `{{setData 'del' 'auth' ${path}}}`;
const userPath = `(concat 'users.' ${uid})`;
const sessionPath = `(concat 'sessions.' ${token} '.session')`;
const setupPath = `(concat 'setups.' ${token})`;
const invalidate = (id) =>
  `{{#each (dataRaw 'auth' 'sessions')}}{{#if (eq session.user.user_id ${id})}}{{setData 'del' 'auth' (concat 'sessions.' @key)}}{{/if}}{{/each}}`;
const authenticatedFlow = `(object state='authenticated' totp_enabled=(objectPath ${user} 'totp_enabled') totp_policy=${policy})`;
const rotateSession = `{{setVar 's' ${current}}}
{{setVar 't' (uuid)}}${del(`(concat 'sessions.' ${token})`)}
{{setVar 'issued' (object token=(getVar 't') session=(getVar 's'))}}${set("(concat 'sessions.' (getVar 't'))", "(getVar 'issued')")}{"item":{{{stringify (getVar 'issued')}}} }`;
const returnSession = `{"item":{{{stringify ${current}}}} }`;
const duplicate = (login) =>
  `{{#each (dataRaw 'auth' 'users')}}{{#if (eq login ${login})}}{{#unless (eq status 'deleted')}}true{{/unless}}{{/if}}{{/each}}`;
const protect = () =>
  err(
    422,
    "user.owner_protected",
    "Owner access is protected",
    `{{#if (eq (objectPath ${target} 'role') 'owner')}}true{{/if}}`,
  );
const setupValid = (field = "setup_id") =>
  `{{#if (dataRaw 'auth' (concat 'setups.' ${token}))}}{{#if (eq (bodyRaw '${field}') (dataRaw 'auth' (concat 'setups.' ${token} '.setup_id')))}}{{#if (gt (dateFormat (dataRaw 'auth' (concat 'setups.' ${token} '.expires_at')) 'T') (now 'T'))}}true{{/if}}{{/if}}{{/if}}`;
const codeError = (field = "code") =>
  err(
    401,
    "auth.unauthorized",
    "Invalid confirmation",
    `{{#if (eq (bodyRaw '${field}') '123456')}}true{{/if}}`,
    "",
  );

export const authRoutes = [
  route("POST", "/sessions", [
    err(
      401,
      "auth.unauthorized",
      "Invalid login or password",
      `{{#each (dataRaw 'auth' 'users')}}{{#unless (eq status 'deleted')}}{{#if (eq login (bodyRaw 'login'))}}{{#if (eq (dataRaw 'auth' (concat 'access.' user_id '.password')) (bodyRaw 'password'))}}true{{/if}}{{/if}}{{/unless}}{{/each}}`,
      "",
    ),
    ok(
      201,
      `{{setVar 'u' (find (jsonParse (stringify (dataRaw 'auth' '$.users.*'))) (object login=(bodyRaw 'login') status='active') (object login=(bodyRaw 'login') status='pending'))}}
{{setVar 't' (uuid)}}
{{setVar 'f' (object state='authenticated' totp_enabled=(objectPath (getVar 'u') 'totp_enabled') totp_policy=${policy})}}
{{#if (eq (objectPath (getVar 'u') 'status') 'pending')}}
{{setVar 'f' (object state='activation_required' can_change_login=(eq (objectPath (getVar 'u') 'role') 'owner') activation_expires_at=(objectPath (getVar 'u') 'activation_expires_at') totp_policy=${policy})}}
{{else}}
{{#if (objectPath (getVar 'u') 'totp_enabled')}}
{{setVar 'f' (object state='totp_required')}}
{{else}}
{{#if (eq ${policy} 'required')}}
{{setVar 'f' (object state='totp_setup_required' totp_policy=${policy})}}
{{/if}}
{{/if}}
{{/if}}
{{setVar 's' (object user=(object user_id=(objectPath (getVar 'u') 'user_id') login=(objectPath (getVar 'u') 'login') role=(objectPath (getVar 'u') 'role')) flow=(getVar 'f') expires_at=${expiry} idle_expires_at=(dateTimeShift minutes=30))}}
{{setVar 'issued' (object token=(getVar 't') session=(getVar 's'))}}
${set("(concat 'sessions.' (getVar 't'))", "(getVar 'issued')")}{"item":{{{stringify (getVar 'issued')}}} }`,
    ),
  ]),
  route("GET", "/sessions/current", [unauthorized(), ok(200, returnSession)]),
  route("DELETE", "/sessions/current", [
    unauthorized(),
    ok(204, del(`(concat 'sessions.' ${token})`) + del(setupPath)),
  ]),
  route("POST", "/sessions/current/actions/verify-totp", [
    unauthorized(),
    err(
      403,
      "auth.forbidden",
      "TOTP verification not available",
      `{{#if (eq ${flow} 'totp_required')}}true{{/if}}`,
      "",
    ),
    codeError(),
    ok(
      200,
      set(`(concat ${sessionPath} '.flow')`, authenticatedFlow) + rotateSession,
    ),
  ]),
  route("POST", "/sessions/current/actions/activate", [
    unauthorized(),
    err(
      422,
      "auth.state_conflict",
      "Choose a permanent password different from the temporary password",
      `{{#if (eq (bodyRaw 'password') (objectPath ${access} 'password'))}}true{{/if}}`,
    ),
    err(
      422,
      "totp.disabled",
      "OTP is disabled by policy",
      `{{#if (eq ${policy} 'disabled')}}{{#if (bodyRaw 'totp')}}true{{/if}}{{/if}}`,
    ),
    err(
      403,
      "auth.forbidden",
      "Activation not available",
      `{{#if (eq ${flow} 'activation_required')}}true{{/if}}`,
      "",
    ),
    err(
      403,
      "auth.forbidden",
      "Only owner may change login",
      `{{#if (bodyRaw 'login')}}{{#unless (eq (objectPath ${user} 'role') 'owner')}}true{{/unless}}{{/if}}`,
    ),
    err(
      409,
      "user.login_conflict",
      "Login already exists",
      `{{#if (bodyRaw 'login')}}${duplicate("(bodyRaw 'login')")}{{/if}}`,
    ),
    err(
      409,
      "auth.state_conflict",
      "OTP setup is expired or belongs to another session",
      `{{#if (bodyRaw 'totp')}}${setupValid("totp.setup_id")}{{else}}true{{/if}}`,
      "",
    ),
    err(
      401,
      "auth.unauthorized",
      "Invalid confirmation",
      `{{#if (bodyRaw 'totp')}}{{#if (eq (bodyRaw 'totp.code') '123456')}}true{{/if}}{{else}}true{{/if}}`,
      "",
    ),
    err(
      422,
      "totp.setup_required",
      "Complete demo OTP setup first",
      `{{#if (eq ${policy} 'required')}}{{#unless (eq (bodyRaw 'totp.code') '123456')}}true{{/unless}}{{/if}}`,
    ),
    ok(
      200,
      `{{setVar 'id' ${uid}}}${set(`(concat 'access.' (getVar 'id') '.password')`, "(bodyRaw 'password')")}
${set(`(concat ${userPath} '.status')`, "'active'")}
${set(`(concat ${userPath} '.updated_at')`, now)}
${del(`(concat ${userPath} '.activation_expires_at')`)}
{{#if (bodyRaw 'login')}}${set(`(concat ${userPath} '.login')`, "(bodyRaw 'login')")}
${set(`(concat ${sessionPath} '.user.login')`, "(bodyRaw 'login')")}
{{/if}}
{{#if (bodyRaw 'totp')}}${set(`(concat ${userPath} '.totp_enabled')`, "true")}
{{/if}}${set(`(concat ${sessionPath} '.flow')`, authenticatedFlow)}
${del(setupPath)}
${rotateSession}`,
    ),
  ]),
  route("POST", "/me/totp/setup", [
    unauthorized(),
    err(
      403,
      "auth.forbidden",
      "Complete OTP verification before changing OTP",
      `{{#if (eq ${flow} 'totp_required')}}true{{/if}}`,
    ),
    err(
      422,
      "totp.disabled",
      "OTP is disabled by policy",
      `{{#if (eq ${policy} 'disabled')}}true{{/if}}`,
    ),
    ok(
      201,
      `{{setVar 'setup' (object setup_id=(uuid) expires_at=(dateTimeShift minutes=10) otpauth_uri='otpauth://totp/Vilna%20DEMO:public-demo?secret=JBSWY3DPEHPK3PXP&issuer=Vilna%20DEMO')}}${set(setupPath, "(getVar 'setup')")}{"item":{{{stringify (getVar 'setup')}}} }`,
    ),
  ]),
  route("POST", "/me/totp/setup/actions/confirm", [
    unauthorized(),
    err(
      403,
      "auth.forbidden",
      "Use activation to confirm OTP",
      `{{#if (eq ${flow} 'activation_required')}}true{{/if}}`,
    ),
    err(
      409,
      "auth.state_conflict",
      "OTP setup is expired or belongs to another session",
      setupValid(),
      "",
    ),
    codeError(),
    err(
      401,
      "auth.unauthorized",
      "Invalid confirmation",
      `{{#if (eq ${flow} 'authenticated')}}${confirmation}{{else}}true{{/if}}`,
      "",
    ),
    ok(
      200,
      `{{setVar 'wasFull' (eq ${flow} 'authenticated')}}{{setVar 'id' ${uid}}}` +
        set(`(concat ${userPath} '.totp_enabled')`, "true") +
        set(`(concat ${userPath} '.updated_at')`, now) +
        set(`(concat ${sessionPath} '.flow')`, authenticatedFlow) +
        del(setupPath) +
        `{{#if (getVar 'wasFull')}}{{status 204}}${invalidate("(getVar 'id')")}{{else}}${rotateSession}{{/if}}`,
    ),
  ]),
  route("POST", "/me/totp/actions/disable", [
    ...guards(false, true),
    err(
      422,
      "totp.required",
      "OTP is required by policy",
      `{{#if (eq ${policy} 'required')}}true{{/if}}`,
    ),
    ok(
      204,
      `{{setVar 'id' ${uid}}}` +
        set(`(concat ${userPath} '.totp_enabled')`, "false") +
        set(`(concat ${userPath} '.updated_at')`, now) +
        invalidate("(getVar 'id')"),
    ),
  ]),
  route("POST", "/me/actions/change-password", [
    ...guards(false, true),
    ok(
      204,
      `{{setVar 'id' ${uid}}}${set("(concat 'access.' (getVar 'id') '.password')", "(bodyRaw 'password')")}${set("(concat 'users.' (getVar 'id') '.updated_at')", now)}${invalidate("(getVar 'id')")}`,
    ),
  ]),
  route("GET", "/users", [
    ...guards(true),
    ok(
      200,
      list("$.users.*", "-created_at", false, "auth"),
    ),
  ]),
  route("POST", "/users", [
    ...guards(true, true),
    err(
      409,
      "user.login_conflict",
      "Login already exists",
      duplicate("(bodyRaw 'login')"),
    ),
    ok(
      201,
      `{{setVar 'id' (uuid)}}
{{setVar 'created' ${now}}}
{{setVar 'u' (object user_id=(getVar 'id') login=(bodyRaw 'login') role='operator' status='pending' totp_enabled=false created_at=(getVar 'created') updated_at=(getVar 'created') activation_expires_at=(dateTimeShift hours=24))}}
${set("(concat 'users.' (getVar 'id'))", "(getVar 'u')")}
${set("(concat 'access.' (getVar 'id'))", "(object password='11111111')")}{"item":{"user":{{{stringify (getVar 'u')}}},"credentials":{"temporary_password":"11111111","expires_at":"{{dateTimeShift hours=24}}"}}}`,
    ),
  ]),
  route("GET", "/users/:userId", [
    ...guards(true),
    missingTarget(),
    ok(200, `{"item":{{{stringify ${target}}}} }`),
  ]),
  route("POST", "/users/:userId/actions/reset-access", [
    ...guards(true, true),
    missingTarget(),
    protect(),
    ok(
      200,
      `{{setVar 'id' (urlParam 'userId')}}
${set("(concat 'users.' (getVar 'id') '.status')", "'pending'")}
${set("(concat 'users.' (getVar 'id') '.updated_at')", now)}
${set("(concat 'users.' (getVar 'id') '.totp_enabled')", "false")}
${set("(concat 'users.' (getVar 'id') '.activation_expires_at')", "(dateTimeShift hours=24)")}
${set("(concat 'access.' (getVar 'id') '.password')", "'11111111'")}${invalidate("(getVar 'id')")}{"item":{"user":{{{stringify ${target}}}},"credentials":{"temporary_password":"11111111","expires_at":"{{dateTimeShift hours=24}}"}}}`,
    ),
  ]),
  route("POST", "/users/:userId/actions/delete", [
    ...guards(true, true),
    missingTarget(),
    protect(),
    ok(
      204,
      `{{setVar 'id' (urlParam 'userId')}}${set("(concat 'users.' (getVar 'id') '.status')", "'deleted'")}${set("(concat 'users.' (getVar 'id') '.updated_at')", now)}${del("(concat 'access.' (getVar 'id'))")}${invalidate("(getVar 'id')")}`,
    ),
  ]),
  route("GET", "/auth-settings", [
    ...guards(true),
    ok(200, `{"item":{"totp_policy":"{{data 'auth' 'policy'}}" }}`),
  ]),
  route("PUT", "/auth-settings", [
    ...guards(true),
    err(
      401,
      "auth.unauthorized",
      "Invalid confirmation",
      `{{#if (eq (bodyRaw 'totp_policy') ${policy})}}true{{else}}${confirmation}{{/if}}`,
      "",
    ),
    err(
      422,
      "totp.setup_required",
      "Owner must enable OTP before requiring it",
      `{{#if (eq (bodyRaw 'totp_policy') 'required')}}{{#unless (objectPath ${user} 'totp_enabled')}}true{{/unless}}{{/if}}`,
    ),
    ok(
      200,
      `{{#unless (eq (bodyRaw 'totp_policy') ${policy})}}${set("'policy'", "(bodyRaw 'totp_policy')")}
{{#if (eq (bodyRaw 'totp_policy') 'optional')}}
{{#each (dataRaw 'auth' 'sessions')}}
{{#unless (eq session.flow.state 'totp_required')}}
{{setData 'set' 'auth' (concat 'sessions.' @key '.session.flow.totp_policy') 'optional'}}
{{/unless}}
{{/each}}
{{else}}${set("'sessions'", "(object)")}
${set("'setups'", "(object)")}
{{#if (eq (bodyRaw 'totp_policy') 'disabled')}}
{{#each (dataRaw 'auth' 'users')}}
{{#if totp_enabled}}
{{setData 'set' 'auth' (concat 'users.' @key '.totp_enabled') false}}
{{setData 'set' 'auth' (concat 'users.' @key '.updated_at') ${now}}}
{{/if}}
{{/each}}
{{/if}}
{{/if}}
{{/unless}}{"item":{"totp_policy":"{{data 'auth' 'policy'}}" }}`,
    ),
  ]),
];
