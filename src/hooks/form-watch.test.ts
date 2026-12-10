import {FormApi} from '@tanstack/react-form'
import {describe, expect, it, vi} from 'vitest'

import {valuesDiffer, watchFormEdits} from './form-watch'

function makeForm() {
  const form = new FormApi({defaultValues: {title: 'Easter', lines: [{song: '219'}]}})
  form.mount()
  return form
}

describe('valuesDiffer', () => {
  it('compares by content, so reverting an edit is clean again', () => {
    const form = makeForm()
    const saved = {title: 'Easter', lines: [{song: '219'}]}
    expect(valuesDiffer(form.state.values, saved)).toBe(false)
    form.setFieldValue('title', 'Palm Sunday')
    expect(valuesDiffer(form.state.values, saved)).toBe(true)
    form.setFieldValue('title', 'Easter')
    expect(valuesDiffer(form.state.values, saved)).toBe(false)
  })
})

describe('watchFormEdits', () => {
  it('reports each edit once, with the new values', () => {
    const form = makeForm()
    const onEdit = vi.fn()
    const stop = watchFormEdits(form, onEdit)
    form.setFieldValue('title', 'Palm Sunday')
    form.setFieldValue('lines', [{song: 's27'}])
    expect(onEdit).toHaveBeenCalledTimes(2)
    expect(onEdit).toHaveBeenLastCalledWith({title: 'Palm Sunday', lines: [{song: 's27'}]})
    stop()
    form.setFieldValue('title', 'Easter')
    expect(onEdit).toHaveBeenCalledTimes(2)
  })

  it('reports array edits, ending on the final values', () => {
    const form = makeForm()
    const onEdit = vi.fn()
    watchFormEdits(form, onEdit)
    form.pushFieldValue('lines', {song: 's27'})
    expect(onEdit).toHaveBeenCalledTimes(1)
    form.swapFieldValues('lines', 0, 1)
    expect(onEdit).toHaveBeenCalledTimes(2)
    // A remove can update the values more than once; an autosave debounces them into one save.
    form.removeFieldValue('lines', 0)
    expect(onEdit).toHaveBeenLastCalledWith({title: 'Easter', lines: [{song: '219'}]})
  })

  it('skips a reset: a reseed from the server copy, or a restored buffer', () => {
    const form = makeForm()
    const onEdit = vi.fn()
    watchFormEdits(form, onEdit)
    form.setFieldValue('title', 'Typed')
    form.reset({title: 'Refetched', lines: []})
    form.reset({title: 'Restored', lines: []}, {keepDefaultValues: true})
    expect(onEdit).toHaveBeenCalledTimes(1)
    form.setFieldValue('title', 'Typed again')
    expect(onEdit).toHaveBeenCalledTimes(2)
  })
})
