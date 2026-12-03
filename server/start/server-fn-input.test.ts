import {describe, expect, it} from 'vitest'

import {HttpError} from '../lib/http-error.js'
import {idInput, idWithBodyInput, idWithQueryInput, objectInput, queryInput} from './server-fn-input.js'

describe('server-fn-input', () => {
  it('objectInput takes an object and refuses anything else with a 400', () => {
    expect(objectInput({a: 1})).toEqual({a: 1})
    for (const bad of [null, undefined, [], 'x', 3]) {
      expect(() => objectInput(bad)).toThrow(HttpError)
    }
    try {
      objectInput(null)
    } catch (error) {
      expect((error as HttpError).status).toBe(400)
    }
  })

  it('idInput reads the id as Express read :id (NaN for junk, which the service answers 404)', () => {
    expect(idInput({id: 7})).toEqual({id: 7})
    expect(idInput({id: '7'})).toEqual({id: 7})
    expect(Number.isNaN(idInput({id: 'abc'}).id)).toBe(true)
  })

  it('idWithBodyInput needs a body object', () => {
    expect(idWithBodyInput({id: 2, body: {name: 'x'}})).toEqual({id: 2, body: {name: 'x'}})
    expect(() => idWithBodyInput({id: 2})).toThrow(HttpError)
  })

  it('queryInput keeps only string values, and none when absent', () => {
    expect(queryInput(undefined)).toEqual({})
    expect(queryInput({search: 'ann', page: 2, tags: ['a']})).toEqual({search: 'ann'})
    expect(idWithQueryInput({id: 3, query: {limit: '30'}})).toEqual({id: 3, query: {limit: '30'}})
    expect(idWithQueryInput({id: 3})).toEqual({id: 3, query: {}})
  })
})
