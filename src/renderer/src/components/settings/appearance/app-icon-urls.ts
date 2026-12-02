import { useEffect, useState } from 'react'
import { isMacUserAgent } from '@/app-shell/platform/user-agent-platform'
import classicIconUrl from '../../../../../../resources/icon.png?url'
import classicDevMacIconUrl from '../../../../../../resources/icon-dev-mac.png?url'
import watercolorIconUrl from '../../../assets/app-icons/orca-watercolor-preview.webp?url'
import blueIconUrl from '../../../assets/app-icons/orca-blue-preview.webp?url'
import {
  CUSTOM_APP_ICON_ID,
  DEFAULT_APP_ICON_ID,
  normalizeAppIconId,
  type BuiltInAppIconId
} from '../../../../../shared/app-lifecycle/identity/app-icon'

export type AppIconUrlOptions = {
  isDev?: boolean
  isMac?: boolean
}

let cachedAppIdentityIsDev: boolean | null = null
let pendingAppIdentityIsDev: Promise<boolean | null> | null = null

function isMacPlatform(): boolean {
  if (typeof window !== 'undefined') {
    const platform = window.api?.platform?.get?.().platform
    if (platform !== undefined) {
      return platform === 'darwin'
    }
  }
  return isMacUserAgent()
}

function getDefaultIsDev(): boolean {
  return cachedAppIdentityIsDev ?? import.meta.env.DEV
}

export function readAppIdentityIsDev(): Promise<boolean | null> {
  if (cachedAppIdentityIsDev !== null) {
    return Promise.resolve(cachedAppIdentityIsDev)
  }
  if (typeof window === 'undefined' || typeof window.api?.app?.getIdentity !== 'function') {
    return Promise.resolve(null)
  }
  if (!pendingAppIdentityIsDev) {
    pendingAppIdentityIsDev = window.api.app
      .getIdentity()
      .then((identity) => {
        cachedAppIdentityIsDev = identity.isDev
        return identity.isDev
      })
      .catch(() => null)
      .finally(() => {
        pendingAppIdentityIsDev = null
      })
  }
  return pendingAppIdentityIsDev
}

export function getBuiltInAppIconUrls(
  options: AppIconUrlOptions = {}
): Record<BuiltInAppIconId, string> {
  const isDev = options.isDev ?? getDefaultIsDev()
  const isMac = options.isMac ?? isMacPlatform()
  return {
    classic: isDev && isMac ? classicDevMacIconUrl : classicIconUrl,
    watercolor: watercolorIconUrl,
    blue: blueIconUrl
  }
}

export const APP_ICON_URLS = getBuiltInAppIconUrls()

function resolveBuiltInAppIconUrl(value: unknown, urls: Record<BuiltInAppIconId, string>): string {
  const id = normalizeAppIconId(value)
  return urls[id === CUSTOM_APP_ICON_ID ? DEFAULT_APP_ICON_ID : id]
}

/** The built-in icon the app shows; a custom icon falls back to Classic, as main does when its file is gone. */
export function getBuiltInAppIconUrl(value: unknown, options?: AppIconUrlOptions): string {
  return resolveBuiltInAppIconUrl(value, options ? getBuiltInAppIconUrls(options) : APP_ICON_URLS)
}

export function useBuiltInAppIconUrls(): Record<BuiltInAppIconId, string> {
  const [isDev, setIsDev] = useState<boolean>(getDefaultIsDev)

  useEffect(() => {
    let active = true
    void readAppIdentityIsDev().then((resolvedIsDev) => {
      if (active && resolvedIsDev !== null) {
        setIsDev(resolvedIsDev)
      }
    })
    return () => {
      active = false
    }
  }, [])

  return getBuiltInAppIconUrls({ isDev })
}

export function useBuiltInAppIconUrl(value: unknown): string {
  return resolveBuiltInAppIconUrl(value, useBuiltInAppIconUrls())
}
