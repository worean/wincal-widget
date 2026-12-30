// 달력에서 구간을 끌어 일정을 만들 때 쓰는 계산과 포인터 추적.

/** 위치 비율(0~1)을 0..count-1 칸 번호로 바꾼다. 범위를 벗어나면 가장자리 칸. */
export function cellAt(frac: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor(frac * count)))
}

/** 누른 칸과 지금 칸을 앞뒤 순서로 정리한다(둘 다 포함). */
export function cellRange(anchor: number, current: number): { from: number; to: number } {
  return { from: Math.min(anchor, current), to: Math.max(anchor, current) }
}

/**
 * 시간표에서 누른 분과 지금 분으로 선택 구간(분, 종료는 exclusive)을 만든다.
 * 양 끝은 step 단위 칸에 맞추고, 누른 칸은 끄는 방향과 관계없이 항상 포함한다.
 */
export function minuteRange(
  anchor: number,
  current: number,
  min: number,
  max: number,
  step = 30
): { start: number; end: number } {
  const slot = (m: number): number => Math.floor(Math.min(max - 1, Math.max(min, m)) / step) * step
  const a = slot(anchor)
  const c = slot(current)
  return { start: Math.max(min, Math.min(a, c)), end: Math.min(max, Math.max(a, c) + step) }
}

/**
 * 누른 뒤의 포인터 이동을 창 전체에서 따라간다(칸 밖으로 나가도 계속 추적).
 * 버튼을 떼면 end(false), Esc 나 포인터 취소면 end(true) 를 한 번 부른다.
 */
export function trackPointer(handlers: {
  move(e: PointerEvent): void
  end(cancelled: boolean): void
}): void {
  const stop = (cancelled: boolean): void => {
    window.removeEventListener('pointermove', handlers.move)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey, true)
    handlers.end(cancelled)
  }
  const onUp = (): void => stop(false)
  const onCancel = (): void => stop(true)
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') stop(true)
  }
  window.addEventListener('pointermove', handlers.move)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKey, true)
}
