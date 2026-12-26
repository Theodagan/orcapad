import { useCallback } from 'react'
import { useQueries, type QueryObserverResult } from '@tanstack/react-query'
import {
  loadMobileAgentLaunchContext,
  newTabAgentOptionsFrom
} from '../../session/agent-launch/mobile-new-tab-agent-loader'
import type { PadHostLink } from './use-pad-sessions'

/** One place agents are installed: a desktop, or an SSH target behind it. */
export type PadAgentPlace = Readonly<{ key: string; hostId: string; worktreeId: string }>

/** The agents installed at each place, as Orca's "+" sheet lists them. Read once per connection. */
export function usePadHostAgents(
  places: readonly PadAgentPlace[],
  links: ReadonlyMap<string, PadHostLink>
): Readonly<Record<string, readonly string[]>> {
  const combine = useCallback(
    (results: QueryObserverResult<string[]>[]): Record<string, readonly string[]> =>
      Object.fromEntries(places.map((place, at) => [place.key, results[at]?.data ?? []])),
    [places]
  )
  return useQueries({
    queries: places.map((place) => {
      const link = links.get(place.hostId)
      return {
        queryKey: ['pad-host-agents', place.key, link?.client.getLastConnectedAt() ?? 0],
        enabled: link?.connected === true,
        staleTime: 10 * 60_000,
        retry: false,
        queryFn: async (): Promise<string[]> => {
          const context = await loadMobileAgentLaunchContext({
            client: link!.client,
            worktreeId: place.worktreeId
          })
          return newTabAgentOptionsFrom(context.settings, context.detectedAgents).map(
            (option) => option.agent
          )
        }
      }
    }),
    combine
  })
}
