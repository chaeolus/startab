import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'

await mkdir('dist', { recursive: true })
await build({
  entryPoints: ['app.jsx'], bundle: true, minify: true,
  jsx: 'automatic', target: 'es2022', outdir: 'dist', legalComments: 'eof',
})
for (const file of ['index.html', 'favicon.svg', '_headers']) {
  await copyFile(file, 'dist/' + file)
}
