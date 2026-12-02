import { createHash } from "node:crypto";
let sequence = 0;
export const uuid = (name = String(sequence++)) => {
  const h = createHash("sha256").update(`signer-ui-mock:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
export const condition = (template, value, operator = "equals") => ({
  target: "templating",
  modifier: template,
  value: String(value),
  invert: false,
  operator,
});
export const response = (status, body, options = {}) => ({
  uuid: uuid(),
  body: typeof body === "string" ? body : JSON.stringify(body),
  latency: 0,
  statusCode: status,
  label: "",
  headers: [
    {
      key: "Content-Type",
      value: status >= 400 ? "application/problem+json" : "application/json",
    },
  ],
  bodyType: "INLINE",
  filePath: "",
  databucketID: "",
  sendFileAsBody: false,
  rules: [],
  rulesOperator: "AND",
  disableTemplating: false,
  fallbackTo404: false,
  default: false,
  crudKey: "id",
  callbacks: [],
  ...options,
});
export const route = (method, path, responses) => ({
  uuid: uuid(),
  type: "http",
  documentation: "",
  method: method.toLowerCase(),
  endpoint: path.replace(/^\//, ""),
  responses,
  responseMode: null,
  streamingMode: null,
  streamingInterval: 0,
});

// Filter before counting and paging, matching the collection envelopes.
// Expand the contract-bounded repeated state slots into native OR predicates.
export const list = (collection, defaultSort, pendingOnly = false, bucket = "work") =>
  `{{setVar 'limit' (parseInt (queryParam 'limit' '30'))}}
{{#if (gt (getVar 'limit') 100)}}
{{setVar 'limit' 100}}
{{/if}}
{{#if (lt (getVar 'limit') 1)}}
{{setVar 'limit' 30}}
{{/if}}
{{setVar 'page' (parseInt (queryParam 'page' '1'))}}
{{#if (lt (getVar 'page') 1)}}
{{setVar 'page' 1}}
{{/if}}
{{setVar 'sort' (queryParam 'sort' '${defaultSort}')}}
{{setVar 'field' (replace (getVar 'sort') '-' '')}}
{{setVar 'order' 'asc'}}
{{#if (eq (substr (getVar 'sort') 0 1) '-')}}
{{setVar 'order' 'desc'}}
{{/if}}
{{setVar 'items' ${pendingOnly ? `(filter (dataRaw '${bucket}' '${collection}') (object state='invited'))` : `(dataRaw '${bucket}' '${collection}')`}}}
${!pendingOnly && (collection === "transactions" || collection === "vaults") ? `{{#if (gt (len (queryParamRaw 'state' (array))) 0)}}
{{setVar 'items' (filter (getVar 'items') (object state=(queryParamRaw 'state')) ${Array.from({ length: collection === 'transactions' ? 8 : 4 }, (_, index) => `(object state=(queryParamRaw 'state.${index}'))`).join(' ')})}}
{{/if}}` : ""}
{{setVar 'start' (multiply (subtract (getVar 'page') 1) (getVar 'limit'))}}{"items":{{{stringify (slice (sortBy (getVar 'items') (getVar 'field') (getVar 'order')) (getVar 'start') (add (getVar 'start') (getVar 'limit')))}}} ,"pager":{"page":{{getVar 'page'}},"limit":{{getVar 'limit'}},"order_by":"{{getVar 'field'}}","desc":{{#if (eq (getVar 'order') 'desc')}}true{{else}}false{{/if}},"total":{{len (getVar 'items')}},"total_pages":{{#if (len (getVar 'items'))}}
{{ceil (divide (len (getVar 'items')) (getVar 'limit'))}}
{{else}}1{{/if}} } }`;
