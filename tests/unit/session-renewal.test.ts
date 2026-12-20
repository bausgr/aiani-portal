import { afterEach, describe, expect, it, vi } from 'vitest'
import { renewAdminSession } from '../../app/composables/useCsrfApi'

type FetchMock = ReturnType<typeof vi.fn>

function stubFetch(impl: () => Promise<unknown>): FetchMock {
  const mock = vi.fn(impl)
  vi.stubGlobal('$fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('renewAdminSession', () => {
  it('shares one refresh request between callers that overlap', async () => {
    let finish: () => void = () => undefined
    const mock = stubFetch(() => new Promise((resolve) => (finish = () => resolve({}))))

    // A second refresh while the first runs would present an already used token and sign out every session
    const results = [renewAdminSession('token'), renewAdminSession('token'), renewAdminSession('token')]
    finish()

    expect(await Promise.all(results)).toEqual([true, true, true])
    expect(mock).toHaveBeenCalledTimes(1)
    expect(mock).toHaveBeenCalledWith('/api/auth/refresh', { method: 'POST', headers: { 'csrf-token': 'token' } })
  })

  it('starts a new request for a later call', async () => {
    const mock = stubFetch(() => Promise.resolve({}))
    await renewAdminSession('token')
    await renewAdminSession('token')
    expect(mock).toHaveBeenCalledTimes(2)
  })

  it('answers false when the refresh is refused, and can try again afterwards', async () => {
    const failing = stubFetch(() => Promise.reject(Object.assign(new Error('no'), { statusCode: 401 })))
    expect(await renewAdminSession('token')).toBe(false)
    expect(failing).toHaveBeenCalledTimes(1)

    const working = stubFetch(() => Promise.resolve({}))
    expect(await renewAdminSession('token')).toBe(true)
    expect(working).toHaveBeenCalledTimes(1)
  })
})
