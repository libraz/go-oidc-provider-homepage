/**
 * Checks every page's frontmatter for the fields the site head is built from:
 * a title and a description, the description unique within its locale and
 * short enough that search results show it whole.
 *
 * Usage: node scripts/check-meta.ts. Exits 1 on any violation.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const srcDir = join(import.meta.dirname, '../src')
// Result snippets cut off around 160 Latin characters and 120 Japanese ones.
const maxDescription = { en: 160, ja: 120 } as const

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.') || e.name === 'public') return []
    const path = join(dir, e.name)
    return e.isDirectory() ? pages(path) : e.name.endsWith('.md') ? [path] : []
  })
}

function field(frontmatter: string, name: string): string | undefined {
  const m = frontmatter.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))
  return m?.[1].trim().replace(/^(['"])(.*)\1$/, '$2')
}

const problems: string[] = []
const seen = new Map<string, string>()

for (const path of pages(srcDir)) {
  const rel = relative(srcDir, path)
  const locale = rel.startsWith('ja/') ? 'ja' : 'en'
  const frontmatter = readFileSync(path, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
  const title = field(frontmatter, 'title')
  const description = field(frontmatter, 'description')

  // An unquoted YAML scalar may not contain ": " or " #"; VitePress then fails to start.
  for (const line of frontmatter.split('\n')) {
    const value = line.match(/^[a-zA-Z]+:\s+(.+)$/)?.[1]
    if (value && !/^['"[{|>]/.test(value) && /: | #/.test(value)) {
      problems.push(`${rel}: quote the frontmatter value "${line.slice(0, 40)}…"`)
    }
  }

  if (!title) problems.push(`${rel}: no title`)
  if (!description) {
    problems.push(`${rel}: no description`)
    continue
  }
  const length = [...description].length
  if (length > maxDescription[locale]) {
    problems.push(`${rel}: description is ${length} characters (max ${maxDescription[locale]})`)
  }
  const key = `${locale}\0${description}`
  const other = seen.get(key)
  if (other) problems.push(`${rel}: same description as ${other}`)
  else seen.set(key, rel)
}

for (const p of problems) console.error(p)
console.log(`${problems.length === 0 ? 'ok' : 'FAIL'}: ${seen.size} descriptions checked`)
process.exit(problems.length === 0 ? 0 : 1)
