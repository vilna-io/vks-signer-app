// The generated client models every operation as a discriminated union of
// response variants. The single networking boundary throws on any non-2xx
// status, so a resolved query or mutation is always the success variant and
// this helper is the one place that narrowing happens.
type SuccessStatus = 200 | 201 | 202 | 204

export type SuccessData<TResponse> = TResponse extends { data: infer TBody; status: SuccessStatus }
  ? TBody
  : never

export function successData<TResponse>(response: TResponse): SuccessData<TResponse> {
  return (response as { data: unknown }).data as SuccessData<TResponse>
}
