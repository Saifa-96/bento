import { copyFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(root, 'dist')

// Copy the generated model types into dist so consumers resolve them correctly.
copyFileSync(join(root, 'src', 'model.gen.d.ts'), join(distDir, 'model.gen.d.ts'))

// Copy the official bento agent skill.
const skillDest = join(root, 'skills')
mkdirSync(skillDest, { recursive: true })
copyFileSync(join(root, '..', 'docs', 'agents.md'), join(skillDest, 'SKILL.md'))

console.log('copied model.gen.d.ts → dist/')
console.log('copied docs/agents.md → skills/SKILL.md')
