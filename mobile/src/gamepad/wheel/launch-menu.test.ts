import { describe, expect, it, vi } from 'vitest'
import type { MobileNewTabAgentOption } from '../../session/agent-launch/mobile-new-tab-agent-options'
import { launchMenuBinding } from './launch-menu'
import { gatheredMenu } from './wheel-menu'
import { createWheelRegistry } from './wheel-registry'

const OPTIONS: readonly MobileNewTabAgentOption[] = [
  { agent: 'claude', label: 'Claude' },
  { agent: 'codex', label: 'Codex' }
]

const entries = async (menu: ReturnType<typeof launchMenuBinding>) => {
  const result = menu.menu()
  return 'then' in result ? await result : result
}

describe('the launch menu', () => {
  it('lists the agents the drawer would offer, and runs the one committed', async () => {
    const onLaunch = vi.fn()
    const menu = launchMenuBinding({ options: OPTIONS, availability: 'available', onLaunch })

    const listed = await entries(menu)
    expect(listed.map((entry) => entry.label)).toEqual(['Claude', 'Codex'])
    expect(listed.map((entry) => entry.availability)).toEqual(['available', 'available'])
    listed[1]?.run()
    expect(onLaunch).toHaveBeenCalledWith(OPTIONS[1])
  })

  it('offers what the host has not disproved, and refuses only what it answered against', async () => {
    const unchecked = await entries(
      launchMenuBinding({ options: OPTIONS, availability: 'checking', onLaunch: () => {} })
    )
    expect(unchecked.map((entry) => entry.availability)).toEqual(['unknown', 'unknown'])
    expect(
      launchMenuBinding({ options: OPTIONS, availability: 'checking', onLaunch: () => {} }).reason
    ).toBe('Checking the host…')

    const old = launchMenuBinding({
      options: OPTIONS,
      availability: 'update-required',
      onLaunch: () => {}
    })
    expect(old.availability).toBe('unavailable')
    expect(old.reason).toBe('The host needs an update')
    expect((await entries(old)).map((entry) => entry.availability)).toEqual([
      'unavailable',
      'unavailable'
    ])
  })

  it('is empty, not wrong, when the host reported no agents', async () => {
    expect(
      await entries(
        launchMenuBinding({ options: [], availability: 'available', onLaunch: () => {} })
      )
    ).toEqual([])
  })
})

describe('a gathered menu', () => {
  it('reads its entries from whoever registered them, when it opens', () => {
    const registry = createWheelRegistry()
    const menu = gatheredMenu({
      id: 'go.pages',
      label: 'Pages',
      gathering: ['go.files', 'go.changes', 'go.settings'],
      lookup: registry.lookup
    })

    expect(menu.menu()).toEqual([])

    const run = vi.fn()
    registry.register({ id: 'go.files', label: 'Files', availability: 'available', run })
    registry.register({
      id: 'go.changes',
      label: 'Changes',
      availability: 'unavailable',
      reason: 'Open a workspace first',
      run: () => {}
    })
    // A gathered entry that is itself a menu is left out rather than offered as an action.
    registry.register({
      id: 'go.settings',
      label: 'Settings',
      availability: 'available',
      menu: () => []
    })

    const listed = menu.menu() as readonly { id: string; label: string; availability: string }[]
    expect(listed.map((entry) => entry.id)).toEqual(['go.files', 'go.changes'])
    expect(listed.map((entry) => entry.label)).toEqual(['Files', 'Changes'])
    expect(listed.map((entry) => entry.availability)).toEqual(['available', 'unavailable'])
  })
})
