import { execSync } from 'child_process'
import { writeFileSync, readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const dir = dirname(fileURLToPath(import.meta.url))
const modelSrc = resolve(dir, '../../slides/src/model.ts')
const outFile = resolve(dir, '../src/model.gen.d.ts')

execSync(
  `node_modules/.bin/dts-bundle-generator --out-file "${outFile}" --no-banner --export-referenced-types false "${modelSrc}"`,
  { cwd: resolve(dir, '..'), stdio: 'inherit' },
)

// Strip the 'export {}' that dts-bundle-generator adds when there are no exports to re-wrap
const content = readFileSync(outFile, 'utf8')
writeFileSync(outFile, content)

console.log('generated src/model.gen.d.ts from slides/src/model.ts')
