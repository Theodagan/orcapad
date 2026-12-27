import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const PAD = import.meta.dirname
const MOBILE = resolve(PAD, '../..')
const PAD_MODULE = join(MOBILE, 'modules/pocketdeck-pad')
// The one door besides orca-port/: Orca's theme tokens.
const THEME_TOKENS = join(MOBILE, 'src/theme/mobile-theme')

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm

function inside(path: string, folder: string): boolean {
  return path === folder || path.startsWith(folder + sep)
}

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) {
      return path === join(PAD, 'orca-port') ? [] : sources(path)
    }
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

describe('pad boundary', () => {
  it('reaches Orca only through orca-port and the theme tokens', () => {
    const crossings = sources(PAD).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
        .map((match) => match[1]!)
        .filter((specifier) => {
          // Aliases into the app are not packages.
          if (specifier.startsWith('@/') || specifier.startsWith('@orca/test-')) {
            return true
          }
          if (!specifier.startsWith('.')) {
            return false
          }
          const target = resolve(dirname(file), specifier)
          return !inside(target, PAD) && !inside(target, PAD_MODULE) && target !== THEME_TOKENS
        })
        .map((specifier) => `${relative(PAD, file)} -> ${specifier}`)
    )
    expect(crossings).toEqual([])
  })
})
