export type PageTextField = HTMLInputElement | HTMLTextAreaElement
let imeSuppressed = false
export function pageImeSuppressed(): boolean {
  return imeSuppressed
}

export function isPageTextField(node: unknown): node is PageTextField {
  return (
    (node instanceof HTMLTextAreaElement ||
      (node instanceof HTMLInputElement &&
        ['text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(node.type))) &&
    !node.disabled &&
    !node.readOnly
  )
}

export function editPageText(field: PageTextField, key: string): void {
  if (!field.isConnected || !isPageTextField(field)) {
    return
  }
  const enter = key === 'Enter'
  if (
    enter &&
    !field.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        bubbles: true,
        cancelable: true
      })
    )
  ) {
    return
  }
  const deletion = key === 'Backspace'
  const data = deletion ? null : enter ? '\n' : key
  const inputType = deletion ? 'deleteContentBackward' : enter ? 'insertLineBreak' : 'insertText'
  if (
    !field.dispatchEvent(
      new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType,
        data
      })
    )
  ) {
    return
  }
  if (enter && field instanceof HTMLInputElement) {
    field.form?.requestSubmit()
    return
  }
  const start = field.selectionStart ?? field.value.length
  const end = field.selectionEnd ?? start
  const from =
    deletion && start === end
      ? start - (Array.from(field.value.slice(0, start)).at(-1)?.length ?? 0)
      : start
  const inserted = data ?? ''
  const value = field.value.slice(0, from) + inserted + field.value.slice(end)
  if (field.maxLength >= 0 && value.length > field.maxLength) {
    return
  }
  const prototype =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, value)
  if (field.selectionStart !== null) {
    field.setSelectionRange(from + inserted.length, from + inserted.length)
  }
  field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data }))
}

export function suppressPageIme(): () => void {
  imeSuppressed = true
  const original = new Map<HTMLElement, string | null>()
  const suppress = (node: unknown): void => {
    if (!isPageTextField(node)) {
      return
    }
    if (!original.has(node)) {
      original.set(node, node.getAttribute('inputmode'))
    }
    if (node.getAttribute('inputmode') !== 'none') {
      node.setAttribute('inputmode', 'none')
    }
  }
  const scan = (): void => {
    for (const node of original.keys()) {
      if (!node.isConnected) {
        original.delete(node)
      }
    }
    document.querySelectorAll('input,textarea').forEach(suppress)
  }
  scan()
  const focused = document.activeElement
  if (isPageTextField(focused)) {
    focused.blur()
    focused.focus({ preventScroll: true })
  }
  const onFocus = (event: FocusEvent): void => suppress(event.target)
  document.addEventListener('focusin', onFocus, true)
  const observer = new MutationObserver(scan)
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['inputmode']
  })
  return () => {
    imeSuppressed = false
    observer.disconnect()
    document.removeEventListener('focusin', onFocus, true)
    for (const [node, mode] of original) {
      if (mode === null) {
        node.removeAttribute('inputmode')
      } else {
        node.setAttribute('inputmode', mode)
      }
    }
  }
}
