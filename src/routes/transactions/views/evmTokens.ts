import type { DisplayContext } from '@vilna/vks-actions/display'

// Display metadata is app-owned and scoped to an explicit network, never an EVM-wide ETH default.
export const displayAssets: DisplayContext['assets'] = {
  'eip155:1:native': { symbol: 'ETH', decimals: 18, rawUnit: 'wei' },
  'eip155:11155111:native': { symbol: 'ETH', decimals: 18, rawUnit: 'wei' },
  'eip155:137:native': { symbol: 'POL', decimals: 18, rawUnit: 'wei' },
  'tron:728126428:native': { symbol: 'TRX', decimals: 6, rawUnit: 'sun' },
  'tron:3448148188:native': { symbol: 'TRX', decimals: 6, rawUnit: 'sun' },
  'eip155:11155111:0x1c7d4b196cb0c7b01d743fbc6116a902379c7238': { symbol: 'USDC', decimals: 6 },
}
