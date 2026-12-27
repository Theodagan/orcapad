import { useEffect, useMemo, useState } from 'react'
import { usePathname } from 'expo-router'
import { replaceEqualDeep } from '@tanstack/react-query'
import {
  selectConnectableHostProfiles,
  sortHostsByLastConnected
} from '../../host-catalog/host-catalog-selection'
import type { HostProfile } from '../../host-catalog/host-profile'
import { loadHostCatalog } from '../../host-catalog/host-store'

/** The paired desktops, read again on each navigation since pairing changes happen on screens. */
export function usePadHostCatalog(): readonly HostProfile[] {
  const pathname = usePathname()
  const [hosts, setHosts] = useState<HostProfile[]>([])
  useEffect(() => {
    let stale = false
    void loadHostCatalog().then(
      (catalog) => {
        if (!stale) {
          const next = selectConnectableHostProfiles(catalog)
          setHosts((previous) => replaceEqualDeep(previous, next))
        }
      },
      // A failed read proves nothing about the desktops; keep the ones already listed.
      () => {}
    )
    return () => {
      stale = true
    }
  }, [pathname])
  return useMemo(() => sortHostsByLastConnected(hosts), [hosts])
}
