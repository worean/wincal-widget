import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ServerHealth } from '@shared/types'
import { createApp } from './app.ts'

describe('서버 기본 응답', () => {
  const server = createApp()
  let base = ''

  beforeAll(async () => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await new Promise<void>((done) => server.close(() => done()))
  })

  it('상태 확인은 서버 이름과 버전을 돌려준다', async () => {
    const res = await fetch(`${base}/api/health`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as ServerHealth
    expect(body).toMatchObject({ ok: true, name: '@wincal/server' })
    expect(body.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(Number.isNaN(Date.parse(body.time))).toBe(false)
  })

  it('없는 주소는 404 로 알린다', async () => {
    const res = await fetch(`${base}/api/nothing`)
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ ok: false })
  })

  it('상태 확인은 GET 만 받는다', async () => {
    const res = await fetch(`${base}/api/health`, { method: 'POST' })
    expect(res.status).toBe(404)
  })
})
