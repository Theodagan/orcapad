// What in an approval is a command: a file's path or diff must not read as one.
import { isDestructiveCommand, requote } from './command-risk'

type Asked = Readonly<{
  kind: 'approval' | 'question'
  tool?: string
  title: string
  detail: string
}>

// Their input is a path, a pattern or a file's text.
const NOT_SHELL =
  /^(?:read|write|edit|multiedit|notebookedit|apply_patch|grep|glob|ls|webfetch|websearch|read_file|write_file|edit_file|str_replace_editor|exitplanmode|plan)$/i
const PATCH = /^\s*(?:apply_patch\b.*\s)?\*\*\* Begin Patch/
const DIFF_HUNK = /(?:^|\n\n)@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/
const CUT_COMMAND = /"(?:command|cmd)"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)/

/** The command in a tool's input shown as JSON, whole or cut short; other text is the command. */
function commandIn(text: string): string | null {
  if (!/^\s*\{\s*"/.test(text)) {
    return text
  }
  try {
    const input: { command?: unknown; cmd?: unknown } = JSON.parse(text)
    const command = input.command ?? input.cmd
    if (Array.isArray(command)) {
      return command.map((part) => requote(String(part))).join(' ')
    }
    return typeof command === 'string' ? command : null
  } catch {
    const cut = CUT_COMMAND.exec(text)?.[1]
    return cut?.replace(/\\(.)/g, (_, char) => (char === 'n' ? '\n' : char)) ?? null
  }
}

export function isDestructiveRequest({ kind, tool, title, detail }: Asked): boolean {
  if (kind !== 'approval' || (tool && NOT_SHELL.test(tool)) || DIFF_HUNK.test(detail)) {
    return false
  }
  const command = commandIn(detail || title)
  return command !== null && !PATCH.test(command) && isDestructiveCommand(command)
}
