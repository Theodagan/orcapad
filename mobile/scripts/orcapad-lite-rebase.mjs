#!/usr/bin/env node
// Re-applies Orcapad Lite on an upstream `android-v*` tag; upstream rewrites main, so there is no merging.

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, posix, resolve } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'

const REMOTE = 'upstream'
const TAG_PATTERN = /^android-v(\d+)\.(\d+)\.(\d+)$/
const ARCHITECTURE = 'mobile/src/pad/ARCHITECTURE.md'
const PORT = 'mobile/src/pad/orca-port/'
// Paths ending in `/` are folders.
const FORK_OWNED = [
  'mobile/src/pad/',
  'mobile/modules/pocketdeck-pad/',
  'mobile/scripts/orcapad-lite-rebase.mjs',
  '.github/workflows/orcapad-lite.yml',
  '.github/README.md',
  '.github/readme/'
]
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm
const MODULE_SUFFIXES = ['.ts', '.tsx', '.native.ts', '.native.tsx', '.android.ts', '.android.tsx']

const USAGE =
  'usage: node mobile/scripts/orcapad-lite-rebase.mjs [--onto android-vX.Y.Z] [--from <base tag>] [--worktree <path>] [--check]'

let root = process.cwd()

function git(args, cwd = root) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

function succeeds(args) {
  return spawnSync('git', args, { cwd: root, stdio: 'ignore' }).status === 0
}

function paths(args, cwd = root) {
  return git(args, cwd).split('\0').filter(Boolean)
}

function owned(path) {
  return FORK_OWNED.some((entry) => (entry.endsWith('/') ? path.startsWith(entry) : path === entry))
}

function newestRemoteTag() {
  const tags = git(['ls-remote', '--tags', '--refs', REMOTE, 'refs/tags/android-v*'])
    .split('\n')
    .map((line) => line.split('refs/tags/')[1])
    .filter((tag) => tag && TAG_PATTERN.test(tag))
  if (tags.length === 0) {
    throw new Error(`no android-v* tag on remote "${REMOTE}"`)
  }
  const version = (tag) => TAG_PATTERN.exec(tag).slice(1).map(Number)
  return tags.sort((a, b) => {
    const [left, right] = [version(a), version(b)]
    return left[0] - right[0] || left[1] - right[1] || left[2] - right[2]
  })[tags.length - 1]
}

// Fetches one tag when it is missing; `keep: false` leaves no ref behind.
function tagCommit(tag, keep) {
  const ref = `refs/tags/${tag}`
  if (!succeeds(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])) {
    console.log(`Fetching ${tag} from ${REMOTE}...`)
    git(['fetch', '--no-tags', REMOTE, keep ? `${ref}:${ref}` : ref])
    if (!keep) {
      return git(['rev-parse', 'FETCH_HEAD^{commit}']).trim()
    }
  }
  return git(['rev-parse', `${ref}^{commit}`]).trim()
}

function listedUpstreamEdits() {
  const document = git(['show', `HEAD:${ARCHITECTURE}`])
  const section = document.split(/^## Upstream edits\s*$/m)[1]?.split(/^## /m)[0]
  if (!section) {
    throw new Error(`${ARCHITECTURE} has no "Upstream edits" section`)
  }
  return new Set([...section.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map((match) => match[1]))
}

function upstreamEdits(base) {
  const edited = paths(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD']).filter(
    (path) => !owned(path)
  )
  const listed = listedUpstreamEdits()
  const unlisted = edited.filter((path) => !listed.has(path))
  if (unlisted.length > 0) {
    throw new Error(
      `upstream files edited but missing from the "Upstream edits" table in ${ARCHITECTURE}:\n  ${unlisted.join('\n  ')}`
    )
  }
  return edited
}

function missingPortImports(onto) {
  const files = new Set(paths(['ls-tree', '-r', '--name-only', '-z', onto]))
  const exists = (path) =>
    files.has(path) ||
    MODULE_SUFFIXES.some(
      (suffix) => files.has(path + suffix) || files.has(`${path}/index${suffix}`)
    )
  const missing = []
  for (const file of paths(['ls-tree', '-r', '--name-only', '-z', 'HEAD', '--', PORT])) {
    for (const [, specifier] of git(['show', `HEAD:${file}`]).matchAll(SPECIFIER)) {
      if (!specifier.startsWith('.')) {
        continue
      }
      const target = posix.join(posix.dirname(file), specifier)
      // A folder import of the pad module has no trailing slash.
      if (!owned(target) && !owned(`${target}/`) && !exists(target)) {
        missing.push(`${posix.basename(file)} -> ${target}`)
      }
    }
  }
  return missing
}

function routerVersion(commit) {
  const manifest = JSON.parse(git(['show', `${commit}:mobile/package.json`]))
  return manifest.dependencies?.['expo-router'] ?? 'absent'
}

function printReport(base, onto) {
  const missing = missingPortImports(onto.commit)
  const [before, after] = [routerVersion(base.commit), routerVersion(onto.commit)]
  console.log(`\nCompatibility of ${onto.tag} (from ${base.tag})`)
  console.log(
    missing.length === 0
      ? '  orca-port imports: every upstream module still exists'
      : `  orca-port imports that no longer exist:\n    ${missing.join('\n    ')}`
  )
  console.log(
    before === after
      ? `  expo-router: ${after} (unchanged)`
      : `  expo-router: ${before} -> ${after}; check expo-router/build/global-state/routingQueueContext`
  )
}

// Returns the upstream files that could not be applied cleanly.
function applyUpstreamEdits(base, edited, worktree) {
  const scratch = mkdtempSync(join(tmpdir(), 'orcapad-lite-rebase-'))
  const patch = join(scratch, 'edit.patch')
  const failed = []
  try {
    for (const path of edited) {
      writeFileSync(
        patch,
        execFileSync(
          'git',
          [
            'diff',
            '--binary',
            '--full-index',
            '--no-renames',
            '--no-ext-diff',
            '--no-textconv',
            '--src-prefix=a/',
            '--dst-prefix=b/',
            base.commit,
            'HEAD',
            '--',
            path
          ],
          { cwd: root, maxBuffer: 512 * 1024 * 1024 }
        )
      )
      const applied = spawnSync('git', ['apply', '--3way', '--whitespace=nowarn', patch], {
        cwd: worktree,
        encoding: 'utf8'
      })
      if (applied.status !== 0) {
        const unmerged = paths(
          ['diff', '--name-only', '--diff-filter=U', '-z', '--', path],
          worktree
        )
        failed.push(
          unmerged.length > 0
            ? `${path} (conflict markers)`
            : `${path} (not applied, port by hand: ${applied.stderr.trim().split('\n')[0]})`
        )
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
  return failed
}

function printNextCommands(worktree) {
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
  console.log(`
Next:
  cd "${worktree}"
  pnpm install --frozen-lockfile
  cd mobile && pnpm install --frozen-lockfile
  npx tsc --noEmit -p .
  npx vitest run src/pad
  npx expo prebuild --platform android --no-install
  cd android && ${gradlew} assembleRelease -PreactNativeArchitectures=arm64-v8a`)
}

function main() {
  const { values } = parseArgs({
    options: {
      onto: { type: 'string' },
      from: { type: 'string' },
      worktree: { type: 'string' },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false }
    }
  })
  if (values.help) {
    console.log(USAGE)
    return
  }
  root = git(['rev-parse', '--show-toplevel']).trim()

  const baseTag =
    values.from ??
    // First parent only: `main` also carries the histories it replaced, with older tags.
    git([
      'describe',
      '--tags',
      '--abbrev=0',
      '--first-parent',
      '--match',
      'android-v*',
      'HEAD'
    ]).trim()
  const ontoTag = values.onto ?? newestRemoteTag()
  for (const tag of [baseTag, ontoTag]) {
    if (!TAG_PATTERN.test(tag)) {
      throw new Error(`"${tag}" is not an android-vX.Y.Z tag`)
    }
  }
  const base = { tag: baseTag, commit: tagCommit(baseTag, !values.check) }
  const onto = { tag: ontoTag, commit: tagCommit(ontoTag, !values.check) }
  console.log(`Base ${base.tag}, onto ${onto.tag}`)

  const edited = upstreamEdits(base.commit)
  if (values.check) {
    printReport(base, onto)
    return
  }
  if (base.commit === onto.commit) {
    console.log(`Already based on ${onto.tag}; nothing to create.`)
    printReport(base, onto)
    return
  }

  const branch = `lite-on-${onto.tag}`
  const worktree = resolve(values.worktree ?? join(dirname(root), `${basename(root)}-${branch}`))
  if (succeeds(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])) {
    throw new Error(`branch ${branch} already exists; remove or rename it first`)
  }
  if (existsSync(worktree)) {
    throw new Error(`worktree path ${worktree} already exists; pass another --worktree`)
  }
  const ownedPaths = FORK_OWNED.map((entry) => entry.replace(/\/$/, ''))
  const introduced = paths(['ls-tree', '-r', '--name-only', '-z', onto.commit, '--', ...ownedPaths])
  if (introduced.length > 0) {
    throw new Error(`upstream now has files at fork-owned paths:\n  ${introduced.join('\n  ')}`)
  }
  if (git(['status', '--porcelain']).trim()) {
    console.warn('Warning: uncommitted changes are not carried over; only HEAD is.')
  }

  git(['worktree', 'add', '-b', branch, worktree, onto.commit])
  const carried = ownedPaths.filter((path) => succeeds(['cat-file', '-e', `HEAD:${path}`]))
  git(['checkout', git(['rev-parse', 'HEAD']).trim(), '--', ...carried], worktree)

  const failed = applyUpstreamEdits(base, edited, worktree)
  if (failed.length > 0) {
    console.error(`\nNothing was committed. Resolve in ${worktree}:\n  ${failed.join('\n  ')}`)
    console.error(`Then: git add -A && git commit -m "feat(pad): Orcapad Lite on ${onto.tag}"`)
    process.exitCode = 1
  } else {
    git(['commit', '--quiet', '-m', `feat(pad): Orcapad Lite on ${onto.tag}`], worktree)
    console.log(`\nCreated branch ${branch} in ${worktree}`)
  }
  printReport(base, onto)
  if (failed.length === 0) {
    printNextCommands(worktree)
  }
}

try {
  main()
} catch (error) {
  console.error(`orcapad-lite-rebase: ${error.stderr?.toString().trim() || error.message}`)
  process.exitCode = 1
}
