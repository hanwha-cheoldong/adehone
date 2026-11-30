import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export const starNagApi = {
  onShow: (callback: (payload?: { mode?: 'gh' | 'web' }) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload?: { mode?: 'gh' | 'web' }): void =>
      callback(payload)
    ipcRenderer.on('star-nag:show', listener)
    return () => ipcRenderer.removeListener('star-nag:show', listener)
  },
  dismiss: (): Promise<void> => ipcRenderer.invoke('star-nag:dismiss'),
  later: (): Promise<void> => ipcRenderer.invoke('star-nag:later'),
  complete: (): Promise<void> => ipcRenderer.invoke('star-nag:complete'),
  disable: (): Promise<void> => ipcRenderer.invoke('star-nag:disable'),
  openWeb: (): Promise<void> => ipcRenderer.invoke('star-nag:openWeb'),
  starOrca: (): Promise<boolean> => ipcRenderer.invoke('star-nag:starOrca'),
  forceShow: (): Promise<void> => ipcRenderer.invoke('star-nag:forceShow'),
  agentValueMoment: (): Promise<{ status: 'ready'; mode: 'gh' | 'web' } | { status: 'skipped' }> =>
    ipcRenderer.invoke('star-nag:agentValueMoment'),
  showAgentValueMoment: (): Promise<void> => ipcRenderer.invoke('star-nag:showAgentValueMoment')
} satisfies PreloadApi['starNag']
