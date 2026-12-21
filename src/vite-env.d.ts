/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SIGNER_API_URL?: string
  readonly VITE_RELEASE_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  readonly __VKS_SIGNER_CONFIG__?: {
    readonly signerAPIURL?: unknown
  }
}
