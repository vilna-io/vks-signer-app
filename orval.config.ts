import { defineConfig } from 'orval'

// The generator fetches signer/public.gen.yaml at the full commit in package.json.
// No adjacent checkout or private contract is consulted.
const contractInput = process.env.VKS_SIGNER_OPENAPI

if (typeof contractInput !== 'string' || contractInput === '') {
  throw new Error(
    'VKS_SIGNER_OPENAPI is not set — use `mise run generate:api`',
  )
}

export default defineConfig({
  signer: {
    input: contractInput,
    output: {
      mode: 'tags-split',
      target: 'src/api/generated',
      schemas: 'src/api/generated/models',
      client: 'react-query',
      mock: false,
      clean: true,
      override: {
        mutator: {
          path: './src/api/fetcher.ts',
          name: 'signerFetch',
        },
        query: {
          usePrefetch: true,
          useInvalidate: true,
          signal: true,
          shouldSplitQueryKey: true,
          useOperationIdAsQueryKey: true,
        },
      },
    },
  },
})
