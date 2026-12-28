import { contextBridge, ipcRenderer } from 'electron'
import type { Api, Settings } from '../shared/types'

const api: Api = {
  load: () => ipcRenderer.invoke('data:load'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  saveEvent: (event) => ipcRenderer.invoke('event:save', event),
  deleteEvent: (id) => ipcRenderer.invoke('event:delete', id),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
  saveIssue: (issue) => ipcRenderer.invoke('issue:save', issue),
  deleteIssue: (id) => ipcRenderer.invoke('issue:delete', id),
  resizeWindow: (width, height) => ipcRenderer.send('window:resize', width, height),
  onSettingsChanged: (cb) => {
    const listener = (_e: unknown, settings: Settings): void => cb(settings)
    ipcRenderer.on('settings:changed', listener)
    return () => ipcRenderer.removeListener('settings:changed', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
