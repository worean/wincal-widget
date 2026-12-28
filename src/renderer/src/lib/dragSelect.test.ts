import { describe, expect, it } from 'vitest'
import { cellAt, cellRange, minuteRange } from './dragSelect'

describe('cellAt', () => {
  it('비율을 칸 번호로 바꾼다', () => {
    expect(cellAt(0, 7)).toBe(0)
    expect(cellAt(0.5, 7)).toBe(3)
    expect(cellAt(0.99, 7)).toBe(6)
  })
  it('범위를 벗어나면 가장자리 칸이다', () => {
    expect(cellAt(-0.3, 7)).toBe(0)
    expect(cellAt(1, 7)).toBe(6)
    expect(cellAt(2.5, 7)).toBe(6)
  })
})

describe('cellRange', () => {
  it('뒤로 끌어도 앞뒤 순서로 정리한다', () => {
    expect(cellRange(3, 9)).toEqual({ from: 3, to: 9 })
    expect(cellRange(9, 3)).toEqual({ from: 3, to: 9 })
    expect(cellRange(4, 4)).toEqual({ from: 4, to: 4 })
  })
})

describe('minuteRange', () => {
  const DAY = [0, 24 * 60] as const
  it('아래로 끌면 누른 칸의 시작부터 지금 칸의 끝까지다', () => {
    // 10:10 에서 누르고 11:40 까지 → 10:00 ~ 12:00
    expect(minuteRange(610, 700, ...DAY)).toEqual({ start: 600, end: 720 })
  })
  it('위로 끌면 지금 칸의 시작부터 누른 칸의 끝까지다', () => {
    // 14:10 에서 누르고 13:05 까지 → 13:00 ~ 14:30
    expect(minuteRange(850, 785, ...DAY)).toEqual({ start: 780, end: 870 })
  })
  it('같은 칸이면 한 칸(30분)이다', () => {
    expect(minuteRange(610, 625, ...DAY)).toEqual({ start: 600, end: 630 })
  })
  it('표시 시간대를 넘지 않는다', () => {
    // 9~20시만 표시: 19:40 에서 누르고 아래로 벗어남 → 19:30 ~ 20:00
    expect(minuteRange(1180, 1500, 540, 1200)).toEqual({ start: 1170, end: 1200 })
    // 위로 벗어남 → 9:00 부터
    expect(minuteRange(600, 100, 540, 1200)).toEqual({ start: 540, end: 630 })
  })
})
