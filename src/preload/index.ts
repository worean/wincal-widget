import { contextBridge, ipcRenderer } from 'electron'
import type { Api, ExternalData, IssueData, Settings, UpdateStatus } from '../shared/types'

const api: Api = {
  load: () => ipcRenderer.invoke('data:load'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  saveEvent: (event) => ipcRenderer.invoke('event:save', event),
  deleteEvent: (id) => ipcRenderer.invoke('event:delete', id),
  saveProject: (project) => ipcRenderer.invoke('project:save', project),
  saveIssue: (issue) => ipcRenderer.invoke('issue:save', issue),
  deleteIssue: (id) => ipcRenderer.invoke('issue:delete', id),
  deleteProject: (id) => ipcRenderer.invoke('project:delete', id),
  saveIssues: (issues) => ipcRenderer.invoke('issue:saveMany', issues),
  saveIssueLink: (link) => ipcRenderer.invoke('issueLink:save', link),
  deleteIssueLink: (id) => ipcRenderer.invoke('issueLink:delete', id),
  openIssueWindow: () => ipcRenderer.send('issueWindow:open'),
  onIssuesChanged: (cb) => {
    const listener = (_e: unknown, data: IssueData): void => cb(data)
    ipcRenderer.on('issues:changed', listener)
    return () => ipcRenderer.removeListener('issues:changed', listener)
  },
  addIcsCalendar: (input) => ipcRenderer.invoke('calendar:addIcs', input),
  updateCalendar: (patch) => ipcRenderer.invoke('calendar:update', patch),
  removeCalendar: (id) => ipcRenderer.invoke('calendar:remove', id),
  refreshCalendars: () => ipcRenderer.invoke('calendar:refresh'),
  connectGoogle: () => ipcRenderer.invoke('google:connect'),
  cancelGoogleConnect: () => ipcRenderer.send('google:cancelConnect'),
  disconnectGoogle: () => ipcRenderer.invoke('google:disconnect'),
  saveGoogleEvent: (draft) => ipcRenderer.invoke('google:saveEvent', draft),
  deleteGoogleEvent: (target) => ipcRenderer.invoke('google:deleteEvent', target),
  pickIcsFile: () => ipcRenderer.invoke('calendar:pickFile'),
  onExternalChanged: (cb) => {
    const listener = (_e: unknown, data: ExternalData): void => cb(data)
    ipcRenderer.on('external:changed', listener)
    return () => ipcRenderer.removeListener('external:changed', listener)
  },
  checkForUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.send('update:download'),
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdateChanged: (cb) => {
    const listener = (_e: unknown, status: UpdateStatus): void => cb(status)
    ipcRenderer.on('update:changed', listener)
    return () => ipcRenderer.removeListener('update:changed', listener)
  },
  resizeWindow: (width, height) => ipcRenderer.send('window:resize', width, height),
  onSettingsChanged: (cb) => {
    const listener = (_e: unknown, settings: Settings): void => cb(settings)
    ipcRenderer.on('settings:changed', listener)
    return () => ipcRenderer.removeListener('settings:changed', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
