// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import classicIconUrl from '../../../../../../resources/icon.png?url'
import classicDevMacIconUrl from '../../../../../../resources/icon-dev-mac.png?url'
import watercolorIconUrl from '../../../assets/app-icons/orca-watercolor-preview.webp?url'
import blueIconUrl from '../../../assets/app-icons/orca-blue-preview.webp?url'
import { getBuiltInAppIconUrl, getBuiltInAppIconUrls, useBuiltInAppIconUrls } from './app-icon-urls'

describe('app-icon-urls', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'api')
  })

  it('uses icon-dev-mac.png for classic only when dev mode and macOS', () => {
    const devMac = getBuiltInAppIconUrls({ isDev: true, isMac: true })
    expect(devMac.classic).toBe(classicDevMacIconUrl)
    expect(devMac.watercolor).toBe(watercolorIconUrl)
    expect(devMac.blue).toBe(blueIconUrl)
    expect(getBuiltInAppIconUrl('classic', { isDev: true, isMac: true })).toBe(classicDevMacIconUrl)
    expect(getBuiltInAppIconUrl('custom', { isDev: true, isMac: true })).toBe(classicDevMacIconUrl)
    expect(getBuiltInAppIconUrl('watercolor', { isDev: true, isMac: true })).toBe(watercolorIconUrl)
    expect(getBuiltInAppIconUrl('blue', { isDev: true, isMac: true })).toBe(blueIconUrl)
  })

  it.each([
    { label: 'packaged macOS', isDev: false, isMac: true },
    { label: 'dev Windows/Linux', isDev: true, isMac: false },
    { label: 'packaged Windows/Linux', isDev: false, isMac: false }
  ])('uses icon.png for classic on $label', ({ isDev, isMac }) => {
    const urls = getBuiltInAppIconUrls({ isDev, isMac })
    expect(urls.classic).toBe(classicIconUrl)
    expect(urls.watercolor).toBe(watercolorIconUrl)
    expect(urls.blue).toBe(blueIconUrl)
    expect(getBuiltInAppIconUrl('classic', { isDev, isMac })).toBe(classicIconUrl)
    expect(getBuiltInAppIconUrl('custom', { isDev, isMac })).toBe(classicIconUrl)
  })

  it('resolves isDev from window.api.app.getIdentity and platform from window.api.platform', async () => {
    const getIdentity = vi.fn().mockResolvedValue({
      name: 'Adehone Dev',
      isDev: true,
      devLabel: 'dev',
      devBranch: null,
      devWorktreeName: null,
      devRepoRoot: null,
      dockBadgeLabel: 'D'
    })
    Reflect.set(window, 'api', {
      app: { getIdentity },
      platform: { get: () => ({ platform: 'darwin' }) }
    })

    const { result } = renderHook(() => useBuiltInAppIconUrls())
    await waitFor(() => {
      expect(getIdentity).toHaveBeenCalledTimes(1)
      expect(result.current.classic).toBe(classicDevMacIconUrl)
    })
  })
})
