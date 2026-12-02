// Native routing serves existing assets and SPA navigations first. Only an
// unmatched non-navigation request reaches this handler (for example stale JS).
export default {
  fetch() {
    return new globalThis.Response(null, {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    })
  },
}
