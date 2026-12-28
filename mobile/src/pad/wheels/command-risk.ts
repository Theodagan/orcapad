// A warning, never a gate: it reads the command text like a shell would, but runs no shell.

type Pipeline = { fetches: boolean; sqlClient: boolean; sqlText: boolean }

type Command = {
  words: string[]
  pipeline: Pipeline
  /** A `$(curl …)` or `<(curl …)` feeds it. */
  fetched: boolean
}

type Frame = {
  command: Command
  word: string
  quote: string
  redirect: boolean
  closer: string
  /** One of its commands downloads. */
  fetches: boolean
}

type Split = { commands: Command[]; diskWrite: boolean; openQuote: boolean }

const DISK = /^\/dev\/(?:sd|hd|vd|xvd|nvme|disk|rdisk|mmcblk|mapper\/)/i

const newPipeline = (): Pipeline => ({ fetches: false, sqlClient: false, sqlText: false })
const newCommand = (pipeline = newPipeline()): Command => ({ words: [], pipeline, fetched: false })
const newFrame = (closer: string): Frame => ({
  command: newCommand(),
  word: '',
  quote: '',
  redirect: false,
  closer,
  fetches: false
})

/** One pass over the text into simple commands; substitutions use a stack, not recursion. */
// oxlint-disable-next-line complexity -- one state machine: the order of its cases is the shell's grammar.
function split(text: string, readQuotes: boolean): Split {
  const commands: Command[] = []
  const stack: Frame[] = []
  let frame = newFrame('')
  let diskWrite = false

  const endWord = (): void => {
    if (!frame.word) {
      return
    }
    if (frame.redirect) {
      diskWrite ||= DISK.test(frame.word)
      frame.redirect = false
    } else {
      frame.command.words.push(frame.word)
    }
    frame.word = ''
  }
  const endCommand = (piped: boolean): void => {
    endWord()
    frame.redirect = false
    const { command } = frame
    if (command.words.length) {
      frame.fetches ||=
        command.fetched || command.words.some((word) => /(?:^|\/)(?:curl|wget)$/i.test(word))
      commands.push(command)
      frame.command = newCommand(piped ? command.pipeline : newPipeline())
    }
  }
  const open = (closer: string): void => {
    stack.push(frame)
    frame = newFrame(closer)
  }
  const close = (): void => {
    endCommand(false)
    const inner = frame
    frame = stack.pop()!
    frame.command.fetched ||= inner.fetches
    frame.word += '$'
  }

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    const next = text[i + 1] ?? ''
    if (frame.quote === "'") {
      if (char === "'") {
        frame.quote = ''
      } else {
        frame.word += char
      }
    } else if (char === '\\') {
      i++
      if (next !== '\n' && next !== '\r') {
        // `\rm` is rm, while `C:\tools\rm` keeps its separators.
        frame.word += frame.word && /[a-z0-9]/i.test(next) ? char + next : next
      }
    } else if (char === frame.closer && char === '`') {
      close()
    } else if (char === '`') {
      open('`')
    } else if (char === '$' && next === '(') {
      i++
      open(')')
    } else if (frame.quote) {
      if (char === frame.quote) {
        frame.quote = ''
      } else {
        frame.word += char
      }
    } else if (readQuotes && (char === '"' || char === "'")) {
      frame.quote = char
    } else if (char === '#' && !frame.word) {
      while (i + 1 < text.length && text[i + 1] !== '\n') {
        i++
      }
    } else if (char === '(') {
      open(')')
    } else if (char === ')') {
      if (frame.closer === ')') {
        close()
      } else {
        endCommand(false)
      }
    } else if (char === '>' || (char === '&' && next === '>')) {
      if (/^\d+$/.test(frame.word)) {
        frame.word = ''
      }
      endWord()
      while ('>&|'.includes(text[i + 1] || ' ')) {
        i++
      }
      frame.redirect = true
    } else if (char === '|') {
      const or = next === '|'
      if (or || next === '&') {
        i++
      }
      endCommand(!or)
    } else if (char === ';' || char === '&' || char === '\n') {
      // A line break right after a pipe keeps the pipeline: no words yet, so nothing resets.
      endCommand(false)
    } else if (char === '<' || /\s/.test(char)) {
      endWord()
    } else {
      frame.word += char
    }
  }

  const openQuote = frame.quote !== '' || stack.some((outer) => outer.quote !== '')
  while (stack.length) {
    close()
  }
  endCommand(false)
  return { commands, diskWrite, openQuote }
}

/** Programs that run the rest of their line; the list holds their options that take a value. */
const WRAPPERS = new Map<string, readonly string[]>([
  ['!', []],
  ['{', []],
  ['builtin', []],
  ['bunx', []],
  ['command', []],
  ['do', []],
  ['elif', []],
  ['else', []],
  ['env', ['-u', '-C', '--unset', '--chdir']],
  ['exec', ['-a']],
  ['if', []],
  ['nice', ['-n']],
  ['nohup', []],
  ['npx', ['-p', '--package']],
  ['setsid', []],
  ['stdbuf', ['-i', '-o', '-e']],
  ['then', []],
  ['time', ['-o', '-f']],
  ['timeout', ['-s', '-k', '--signal', '--kill-after']],
  ['until', []],
  ['watch', ['-n', '--interval']],
  ['while', []],
  ['xargs', ['-I', '-n', '-P', '-L', '-d', '-s', '-a', '-E', '--max-args', '--max-procs']]
])

const POSIX_SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'su'])
const WINDOWS_SHELLS = new Set(['cmd', 'powershell', 'pwsh'])
const SQL_CLIENTS = new Set([
  'psql',
  'mysql',
  'mariadb',
  'sqlite',
  'sqlite3',
  'sqlcmd',
  'duckdb',
  'clickhouse',
  'clickhouse-client',
  'cockroach'
])
const SQL = /\b(?:drop\s+(?:table|database|schema|view|index)|delete\s+from|truncate)\b/i

function programName(word: string): string {
  const base = word.slice(Math.max(word.lastIndexOf('/'), word.lastIndexOf('\\')) + 1)
  return base.toLowerCase().replace(/\.(?:exe|cmd|bat)$/, '')
}

/** Index of the program that really runs, past assignments and wrappers. */
function programIndex(words: readonly string[]): number {
  let i = 0
  while (i < words.length) {
    if (/^[a-z_]\w*\+?=/i.test(words[i]!)) {
      i++
      continue
    }
    const name = programName(words[i]!)
    const valued = WRAPPERS.get(name)
    if (!valued || (name === 'command' && /^-v$/i.test(words[i + 1] ?? ''))) {
      break
    }
    i++
    while (words[i]?.startsWith('-')) {
      i += valued.includes(words[i]!) ? 2 : 1
    }
    if (name === 'timeout') {
      i++
    }
  }
  return i
}

/** `-f`, `-rf`: a letter inside a short-option cluster. */
const short = (args: readonly string[], letter: string): boolean =>
  args.some((arg) => /^-[a-z0-9]+$/.test(arg) && arg.includes(letter))
const has = (args: readonly string[], ...wanted: string[]): boolean =>
  args.some((arg) => wanted.includes(arg))
const windowsSwitch = (args: readonly string[], letter: string): boolean =>
  args.some((arg) => arg.startsWith('/') && arg.split('/').includes(letter))

const GIT_VALUED = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace'])

const GIT: Record<string, (args: readonly string[]) => boolean> = {
  push: (args) =>
    short(args, 'f') ||
    short(args, 'd') ||
    has(args, '--delete', '--mirror', '--prune') ||
    args.some((arg) => arg.startsWith('--force') || /^[+:]./.test(arg)),
  reset: (args) => has(args, '--hard'),
  clean: (args) =>
    (short(args, 'f') || has(args, '--force')) && !short(args, 'n') && !has(args, '--dry-run'),
  checkout: (args) => short(args, 'f') || has(args, '--', '.', './', '--force'),
  switch: (args) => short(args, 'f') || has(args, '--force', '--discard-changes'),
  restore: () => true,
  branch: (args) => short(args, 'd') || short(args, 'f') || has(args, '--delete', '--force'),
  tag: (args) => short(args, 'd') || has(args, '--delete'),
  stash: (args) => has(args, 'drop', 'clear'),
  rebase: () => true,
  'filter-branch': () => true,
  'filter-repo': () => true,
  reflog: (args) => has(args, 'expire', 'delete'),
  'update-ref': (args) => has(args, '-d'),
  worktree: (args) => has(args, 'remove'),
  rm: (args) => !has(args, '--cached', '--dry-run')
}

function gitDestroys(words: readonly string[]): boolean {
  let i = 0
  while (words[i]?.startsWith('-')) {
    i += GIT_VALUED.has(words[i]!) ? 2 : 1
  }
  const sub = words[i]?.toLowerCase() ?? ''
  return Object.hasOwn(GIT, sub) && GIT[sub]!(words.slice(i + 1).map((w) => w.toLowerCase()))
}

const always = (): boolean => true
const recursiveMode = (args: readonly string[]): boolean =>
  short(args, 'r') || has(args, '--recursive')
const publishes = (args: readonly string[]): boolean =>
  has(args, 'publish') && !has(args, '--dry-run')
const containers = (args: readonly string[]): boolean =>
  has(args, 'rm', 'rmi', 'prune') || (has(args, 'down') && has(args, '-v', '--volumes'))
const terraform = (args: readonly string[]): boolean => {
  const sub = args.find((arg) => !arg.startsWith('-'))
  return (
    sub === 'destroy' ||
    (sub === 'apply' && has(args, '-destroy', '--destroy')) ||
    (sub === 'state' && has(args, 'rm'))
  )
}
const windowsDelete = (args: readonly string[]): boolean =>
  windowsSwitch(args, 's') || has(args, '-recurse', '-force')

/** What makes each program destructive, given its lower-cased arguments. */
const RULES: Record<string, (args: readonly string[]) => boolean> = {
  sudo: always,
  doas: always,
  rm: always,
  rmdir: always,
  rimraf: always,
  unlink: always,
  shred: always,
  truncate: always,
  wipefs: always,
  dropdb: always,
  pkill: always,
  killall: always,
  'remove-item': always,
  ri: always,
  rd: windowsDelete,
  del: windowsDelete,
  erase: windowsDelete,
  format: (args) => args.some((arg) => /^[a-z]:/.test(arg)),
  dd: (args) => args.some((arg) => arg.startsWith('of=') && arg !== 'of=/dev/null'),
  diskutil: (args) => args.some((arg) => arg.startsWith('erase') || arg === 'partitiondisk'),
  kill: (args) =>
    has(args, '-9', '-kill', '-sigkill') ||
    (has(args, '-s', '--signal') && has(args, '9', 'kill', 'sigkill')),
  taskkill: (args) => has(args, '/f'),
  chmod: recursiveMode,
  chown: recursiveMode,
  chgrp: recursiveMode,
  rsync: (args) => args.some((arg) => arg.startsWith('--delete')),
  docker: containers,
  podman: containers,
  'docker-compose': containers,
  kubectl: (args) => has(args, 'delete'),
  helm: (args) => has(args, 'uninstall', 'delete'),
  gh: (args) => has(args, 'delete'),
  terraform,
  tofu: terraform,
  npm: publishes,
  pnpm: publishes,
  yarn: publishes,
  cargo: publishes,
  // SQL typed on its own line, as in a heredoc.
  drop: (args) => has(args.slice(0, 1), 'table', 'database', 'schema'),
  delete: (args) => args[0] === 'from'
}

const DELETERS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'truncate', 'rimraf'])
const REMOTE_RUNNERS = new Set(['ssh', 'docker', 'podman', 'docker-compose', 'kubectl'])

/** Text a command hands to another shell. */
function nestedScripts(name: string, args: readonly string[]): string[] {
  const commandFlag = args.findIndex((arg) =>
    POSIX_SHELLS.has(name) ? /^-[a-z]*c$/i.test(arg) : /^(?:\/c|\/k|-c|-command)$/i.test(arg)
  )
  if (POSIX_SHELLS.has(name)) {
    return commandFlag === -1 ? [] : args.slice(commandFlag + 1, commandFlag + 2)
  }
  if (WINDOWS_SHELLS.has(name)) {
    return commandFlag === -1 && name === 'cmd' ? [] : [args.slice(commandFlag + 1).join(' ')]
  }
  if (name === 'eval') {
    return [args.join(' ')]
  }
  if (name === 'find') {
    return args.flatMap((arg, i) =>
      /^-(?:exec|execdir|ok)$/.test(arg) && POSIX_SHELLS.has(programName(args[i + 1] ?? ''))
        ? args.slice(i + 3, i + 4)
        : []
    )
  }
  if (REMOTE_RUNNERS.has(name)) {
    const inner = args.findIndex((arg) => {
      const program = programName(arg)
      return POSIX_SHELLS.has(program) || SQL_CLIENTS.has(program) || DELETERS.has(program)
    })
    const quoted = name === 'ssh' ? args.filter((arg) => /\s/.test(arg)) : []
    return inner === -1 ? quoted : [...quoted, args.slice(inner).map(requote).join(' ')]
  }
  return []
}

export const requote = (word: string): string =>
  /[\s;&|]/.test(word) ? `'${word.replaceAll("'", `'\\''`)}'` : word

function findDeletes(args: readonly string[]): boolean {
  return args.some(
    (arg, i) =>
      arg === '-delete' ||
      (/^-(?:exec|execdir|ok)$/.test(arg) && DELETERS.has(programName(args[i + 1] ?? '')))
  )
}

function commandDestroys(command: Command, scripts: string[]): boolean {
  const start = programIndex(command.words)
  const word = command.words[start]
  if (word === undefined) {
    return false
  }
  const name = programName(word)
  const rest = command.words.slice(start + 1)
  const args = rest.map((arg) => arg.toLowerCase())
  const shell = POSIX_SHELLS.has(name) || name === 'source' || name === '.' || name === 'eval'
  const { pipeline } = command
  if (shell && (pipeline.fetches || command.fetched)) {
    return true
  }
  pipeline.fetches ||= name === 'curl' || name === 'wget'
  pipeline.sqlClient ||= SQL_CLIENTS.has(name)
  pipeline.sqlText ||= SQL.test(args.join(' '))
  if (pipeline.sqlClient && pipeline.sqlText) {
    return true
  }
  for (const script of nestedScripts(name, rest)) {
    scripts.push(script)
  }
  if (name === 'git') {
    return gitDestroys(rest)
  }
  if (name === 'find') {
    return findDeletes(args)
  }
  return name.startsWith('mkfs') || (Object.hasOwn(RULES, name) && RULES[name]!(args))
}

export function isDestructiveCommand(text: string): boolean {
  const scripts = [text]
  // Bounds pathological self-nesting; running out warns.
  let budget = text.length * 4 + 1000
  for (let next = 0; next < scripts.length; next++) {
    const script = scripts[next]!
    budget -= script.length
    if (budget < 0) {
      return true
    }
    let parsed = split(script, true)
    const readings = [parsed]
    // A stray apostrophe (a heredoc, say) must not hide what follows it.
    if (parsed.openQuote) {
      parsed = split(script, false)
      readings.push(parsed)
    }
    for (const { commands, diskWrite } of readings) {
      if (diskWrite || commands.some((command) => commandDestroys(command, scripts))) {
        return true
      }
    }
  }
  return false
}
