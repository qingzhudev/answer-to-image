import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// Bundle formula fonts as data URLs; the renderer never reloads page font URLs.
const directory = resolve('node_modules/katex/dist')
const original = await readFile(resolve(directory,'katex.css'),'utf8')
const faces = original.match(/@font-face\s*\{[^}]+\}/g) ?? []
const bundled = await Promise.all(faces.map(async face => {
  const match = face.match(/url\(["']?(fonts\/[^"')]+\.woff2)["']?\)/)
  if (!match) throw new Error('Expected a bundled KaTeX WOFF2 font')
  const data = (await readFile(resolve(directory,match[1]))).toString('base64')
  return face.replace(/src:[^;]+;/,`src:url(data:font/woff2;base64,${data}) format('woff2');`)
}))
await writeFile('math-fonts.ts',`// Generated from pinned KaTeX; see THIRD_PARTY_NOTICES.md.\nexport const MATH_FONTS = ${JSON.stringify(bundled.join('\n'))}\n`)
