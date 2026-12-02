import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const directory = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'distribution-notices',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'LICENSE',
          source: readFileSync(path.join(directory, 'LICENSE'), 'utf8'),
        })

        // Fonts are CSS/assets, so Vite's bundled JavaScript license report
        // does not reliably include their copyright and full OFL text.
        const { dependencies } = JSON.parse(
          readFileSync(path.join(directory, 'package.json'), 'utf8'),
        ) as { dependencies: Record<string, string> }
        for (const name of Object.keys(dependencies).sort()) {
          if (!name.startsWith('@fontsource/') && !name.startsWith('@fontsource-variable/')) continue
          this.emitFile({
            type: 'asset',
            fileName: `licenses/${name}/LICENSE`,
            source: readFileSync(path.join(directory, 'node_modules', name, 'LICENSE'), 'utf8'),
          })
        }
      },
    },
  ],
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
  },
  resolve: {
    alias: {
      '@': path.resolve(directory, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3200,
  },
})
