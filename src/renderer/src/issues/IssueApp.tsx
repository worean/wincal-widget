import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildBriefing, type ProjectSummary } from '../../../shared/briefing'
import { statusBlockReason } from '../../../shared/links'
import { DEFAULT_ISSUE_HIERARCHY, type Issue, type IssueData, type IssueHierarchy, type IssueLink, type IssueStatus, type IssueType, type Project, type Theme } from '../../../shared/types'
import { Icon } from '../components/Icon'
import { IssueDialog } from '../components/IssueDialog'
import { ymd } from '../lib/date'
import { useTheme } from '../lib/theme'
import { Board } from './Board'
import { HierarchyDialog } from './HierarchyDialog'
import { IssueList } from './IssueList'
import { buildMarks } from './Marks'
import { Overview } from './Overview'
import { ProjectDialog } from './ProjectDialog'
import { WbsTable } from './WbsTable'
import './issues.css'

/** JIRA 처럼 프로젝트마다 같은 이슈를 세 가지로 본다. */
type Tab = 'list' | 'board' | 'wbs'
/** 'all' 은 전체 현황, 그 외에는 프로젝트 id */
type Selection = 'all' | string

export function dday(daysLeft: number): string {
  if (daysLeft === 0) return 'D-Day'
  return daysLeft > 0 ? `D-${daysLeft}` : `D+${-daysLeft}`
}

export function newIssue(projectId: string, over: Partial<Issue> = {}): Issue {
  return {
    id: crypto.randomUUID(),
    projectId,
    key: '',
    type: 'task',
    title: '',
    status: 'todo',
    priority: 'medium',
    createdAt: '',
    updatedAt: '',
    ...over
  }
}

/** 일감 관리 창: 전체 현황, 프로젝트별 목록·보드·WBS, 프로젝트 설정 */
export function IssueApp() {
  const [data, setData] = useState<IssueData | null>(null)
  const [today, setToday] = useState(() => ymd(new Date()))
  const [selection, setSelection] = useState<Selection>('all')
  const [tab, setTab] = useState<Tab>('list')
  const [theme, setTheme] = useState<Theme>()
  const [hierarchy, setHierarchy] = useState<IssueHierarchy>(DEFAULT_ISSUE_HIERARCHY)
  const [showHierarchy, setShowHierarchy] = useState(false)
  const [issueEditing, setIssueEditing] = useState<{ issue: Issue; isNew: boolean } | null>(null)
  /** null: 닫힘, 'new': 새 프로젝트, 그 외: 편집할 프로젝트 */
  const [projectEditing, setProjectEditing] = useState<Project | 'new' | null>(null)

  useEffect(() => {
    document.title = 'WinCal 일감 관리'
    void window.api.load().then(({ projects, issues, links, settings }) => {
      setData({ projects, issues, links })
      setTheme(settings.theme)
      setHierarchy(settings.issueHierarchy)
    })
    // 테마는 위젯의 설정에서 바꾼다.
    const offSettings = window.api.onSettingsChanged((settings) => {
      setTheme(settings.theme)
      setHierarchy(settings.issueHierarchy)
    })
    // 위젯(브리핑의 완료 처리 등)에서 바꾼 내용도 여기로 온다.
    const off = window.api.onIssuesChanged(setData)
    const timer = setInterval(() => setToday(ymd(new Date())), 60_000)
    return () => {
      off()
      offSettings()
      clearInterval(timer)
    }
  }, [])

  const summaries = useMemo(
    () => (data ? buildBriefing(data.projects, data.issues, [], today, { hierarchy, links: data.links }).projects : []),
    [data, today, hierarchy]
  )
  const marks = useMemo(() => buildMarks(data?.issues ?? [], data?.links ?? []), [data])
  const closeHierarchy = useCallback(() => setShowHierarchy(false), [])
  const closeIssueEditing = useCallback(() => setIssueEditing(null), [])
  useTheme(theme)

  if (!data) return null
  const { projects, issues, links } = data
  const project = projects.find((p) => p.id === selection)
  const summary: ProjectSummary | undefined = summaries.find((s) => s.project.id === selection)

  const saveIssue = async (issue: Issue): Promise<void> => {
    // 차단된 이슈를 진행 중·완료로 바꾸려 하면 이유를 알림으로 보여 준다(ErrorBoundary).
    const reason = statusBlockReason(issue, issues.find((i) => i.id === issue.id)?.status, issue.status, issues, links)
    if (reason) throw new Error(reason)
    setData(await window.api.saveIssue(issue))
    setIssueEditing(null)
  }
  const saveIssues = async (list: Issue[]): Promise<void> => {
    if (list.length) setData(await window.api.saveIssues(list))
  }
  const addLink = async (link: Omit<IssueLink, 'id'>): Promise<void> => setData(await window.api.saveIssueLink(link))
  const removeLink = async (id: string): Promise<void> => setData(await window.api.deleteIssueLink(id))
  const saveHierarchy = (next: IssueHierarchy): void => {
    setHierarchy(next)
    setShowHierarchy(false)
    void window.api.updateSettings({ issueHierarchy: next })
  }
  const removeIssue = async (id: string): Promise<void> => {
    setData(await window.api.deleteIssue(id))
    setIssueEditing(null)
  }
  const saveProject = async (next: Project): Promise<void> => {
    setData(await window.api.saveProject(next))
    setProjectEditing(null)
    setSelection(next.id)
  }
  const removeProject = async (id: string): Promise<void> => {
    setData(await window.api.deleteProject(id))
    setProjectEditing(null)
    setSelection('all')
  }
  const setStatus = (issue: Issue, status: IssueStatus): void => void saveIssue({ ...issue, status })
  const openIssue = (issue: Issue): void => setIssueEditing({ issue, isNew: false })
  const addIssue = (projectId: string, over?: { parentId?: string; type?: IssueType }): void =>
    setIssueEditing({ isNew: true, issue: newIssue(projectId, over) })

  return (
    <div className="issue-app">
      <aside className="side">
        <button
          type="button"
          className={`side-item ${selection === 'all' ? 'on' : ''}`}
          onClick={() => setSelection('all')}
        >
          <Icon name="layout-dashboard" />
          <span className="side-name">전체 현황</span>
        </button>
        <div className="side-label">프로젝트</div>
        {summaries.map(({ project: p, progress, delayed }) => (
          <button
            type="button"
            key={p.id}
            className={`side-item side-project ${selection === p.id ? 'on' : ''}`}
            onClick={() => setSelection(p.id)}
          >
            <span className="dot" style={{ background: p.color }} />
            <span className="side-name">{p.name}</span>
            {delayed && <span className="badge">지연</span>}
            <span className="dim">{progress}%</span>
          </button>
        ))}
        {projects.length === 0 && <p className="hint">프로젝트가 없습니다.</p>}
        <button type="button" className="btn side-add" onClick={() => setProjectEditing('new')}>
          <Icon name="plus" size={14} />
          프로젝트 추가
        </button>
        <span className="spacer" />
        <button type="button" className="btn side-add side-hierarchy" onClick={() => setShowHierarchy(true)}>
          <Icon name="settings" size={14} />
          유형 구조
        </button>
      </aside>

      <main className="main">
        {!project || !summary ? (
          <Overview
            summaries={summaries}
            issues={issues}
            today={today}
            onSelectProject={setSelection}
            onOpenIssue={openIssue}
            onAddProject={() => setProjectEditing('new')}
          />
        ) : (
          <>
            <header className="project-header">
              <span className="dot" style={{ background: project.color }} />
              <h1>{project.name}</h1>
              <span className="dim mono-key">{project.key}</span>
              {(project.startDate || project.endDate) && (
                <span className="dim header-period">
                  {project.startDate ?? ''} ~ {project.endDate ?? ''}
                </span>
              )}
              {summary.daysLeft !== undefined && <span className="header-dday">{dday(summary.daysLeft)}</span>}
              {summary.delayed && <span className="badge">지연</span>}
              <span className="spacer" />
              <div className="progress header-progress">
                <div className={summary.progress === 100 ? 'is-done' : undefined} style={{ width: `${summary.progress}%` }} />
              </div>
              <span className="header-progress-text">
                {summary.done}/{summary.total} · {summary.progress}%
              </span>
            </header>
            <div className="tabs">
              <div className="view-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'list'} className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>
                  목록
                </button>
                <button type="button" role="tab" aria-selected={tab === 'board'} className={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>
                  보드
                </button>
                <button type="button" role="tab" aria-selected={tab === 'wbs'} className={tab === 'wbs' ? 'on' : ''} onClick={() => setTab('wbs')}>
                  WBS
                </button>
              </div>
              <span className="spacer" />
              <button type="button" className="btn" onClick={() => setProjectEditing(project)}>
                <Icon name="settings" size={14} />
                프로젝트 설정
              </button>
              <button type="button" className="btn primary" onClick={() => addIssue(project.id)}>
                <Icon name="plus" size={14} />
                이슈 추가
              </button>
            </div>
            {tab === 'list' ? (
              <IssueList
                key={project.id}
                project={project}
                issues={issues}
                today={today}
                marks={marks}
                onOpen={openIssue}
                onSetStatus={setStatus}
              />
            ) : tab === 'wbs' ? (
              <WbsTable
                key={project.id}
                project={project}
                issues={issues}
                hierarchy={hierarchy}
                links={links}
                marks={marks}
                today={today}
                onOpen={openIssue}
                onSetStatus={setStatus}
                onAddChild={(parent, type) => addIssue(project.id, { parentId: parent.id, type })}
                onMove={(changed) => void saveIssues(changed)}
              />
            ) : (
              <Board project={project} issues={issues} marks={marks} today={today} onOpen={openIssue} onSetStatus={setStatus} />
            )}
          </>
        )}
      </main>

      {issueEditing && (
        <IssueDialog
          key={issueEditing.issue.id}
          issue={issueEditing.issue}
          isNew={issueEditing.isNew}
          projects={projects}
          issues={issues}
          hierarchy={hierarchy}
          links={links}
          onAddLink={(link) => void addLink(link)}
          onRemoveLink={(id) => void removeLink(id)}
          onSave={(issue) => void saveIssue(issue)}
          onDelete={(id) => void removeIssue(id)}
          onClose={closeIssueEditing}
        />
      )}
      {showHierarchy && <HierarchyDialog hierarchy={hierarchy} onSave={saveHierarchy} onClose={closeHierarchy} />}
      {projectEditing && (
        <ProjectDialog
          project={projectEditing === 'new' ? undefined : projectEditing}
          projects={projects}
          issueCount={projectEditing === 'new' ? 0 : issues.filter((i) => i.projectId === projectEditing.id).length}
          onSave={(p) => void saveProject(p)}
          onDelete={(id) => void removeProject(id)}
          onClose={() => setProjectEditing(null)}
        />
      )}
    </div>
  )
}
