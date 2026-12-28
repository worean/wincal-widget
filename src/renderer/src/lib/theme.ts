import { useEffect } from 'react'
import type { Theme } from '../../../shared/types'

/** 창을 열자마자 지난번 테마로 그리기 위한 저장 키(설정을 불러오기 전의 깜박임 방지). */
const CACHE_KEY = 'wincal-theme'

function resolve(theme: Theme): 'dark' | 'light' {
  if (theme !== 'system') return theme
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = resolve(theme)
}

/** 설정을 불러오기 전에 호출한다. */
export function applyCachedTheme(): void {
  const cached = localStorage.getItem(CACHE_KEY)
  apply(cached === 'light' || cached === 'system' ? cached : 'dark')
}

/** 설정의 테마를 문서에 반영한다. 'system' 이면 Windows 앱 모드가 바뀔 때 따라간다. */
export function useTheme(theme: Theme | undefined): void {
  useEffect(() => {
    if (!theme) return
    apply(theme)
    localStorage.setItem(CACHE_KEY, theme)
    if (theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = (): void => apply(theme)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])
}
