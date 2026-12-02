const CONTROLS =
  'button,a[href],input,textarea,select,[role="button"],[role="tab"],[role="menuitem"],[tabindex]'

function visible(node: HTMLElement): boolean {
  return (
    !node.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"],[disabled]') &&
    node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== 'hidden'
  )
}

function controls(): HTMLElement[] {
  const dialogs = [
    ...document.querySelectorAll<HTMLElement>('[aria-modal="true"],[role="dialog"]')
  ].filter(visible)
  const root = dialogs.at(-1) ?? document
  return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (node) => node.tabIndex >= 0 && visible(node) && !node.closest('[data-controller-keys]')
  )
}

export function focusPageControl(node: HTMLElement): void {
  document.querySelector('[data-controller-focus]')?.removeAttribute('data-controller-focus')
  node.setAttribute('data-controller-focus', '')
  node.focus({ preventScroll: true })
  node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

export function movePageFocus(direction: 'up' | 'down' | 'left' | 'right'): boolean {
  const candidates = controls()
  const current = document.activeElement
  if (!(current instanceof HTMLElement) || !candidates.includes(current)) {
    const first = candidates[0]
    if (!first) {
      return false
    }
    focusPageControl(first)
    return true
  }
  const box = current.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  let best: HTMLElement | undefined
  let distance = Infinity
  for (const node of candidates) {
    if (node === current) {
      continue
    }
    const rect = node.getBoundingClientRect()
    const dx = rect.left + rect.width / 2 - x
    const dy = rect.top + rect.height / 2 - y
    const along =
      direction === 'up' ? -dy : direction === 'down' ? dy : direction === 'left' ? -dx : dx
    const across = direction === 'up' || direction === 'down' ? dx : dy
    const score = along + Math.abs(across) * 2
    if (along > 1 && score < distance) {
      best = node
      distance = score
    }
  }
  if (best) {
    focusPageControl(best)
  }
  return true
}

export function activatePageFocus(): boolean {
  const node = document.activeElement
  if (!(node instanceof HTMLElement) || !controls().includes(node)) {
    return false
  }
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
    node.focus()
  } else {
    node.click()
  }
  return true
}
