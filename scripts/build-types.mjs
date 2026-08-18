// Emit the bento/slides document-model types as a single .d.ts alongside the
// single-file build. shadcn-ui-lib consumes this file to type the embedding
// surface (loadDoc/getDoc payloads are BentoDoc). model.ts is self-contained
// (no imports), so the bundle is just that one module.
import { execSync } from 'child_process'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const dir = dirname(fileURLToPath(import.meta.url))
const slidesDir = resolve(dir, '../slides')
const modelSrc = resolve(slidesDir, 'src/model.ts')
const outFile = resolve(slidesDir, 'dist-single/bento.d.ts')

execSync(
  `node_modules/.bin/dts-bundle-generator --out-file "${outFile}" --no-banner --export-referenced-types false "${modelSrc}"`,
  { cwd: slidesDir, stdio: 'inherit' },
)

console.log('generated dist-single/bento.d.ts from slides/src/model.ts')
