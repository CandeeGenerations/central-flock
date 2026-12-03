import {createServerFn} from '@tanstack/react-start'

import type {SendMessageInput} from '../../../server/services/messages'
import {type Search, idAndBody, idInput, idsInput, inputObject, searchInput} from './validate'

// Messages' server functions (docs/conventions/server-functions.md), the same as /api/messages, which
// the legacy build still calls. Login and errors come from the global middleware in src/start.ts;
// server code is imported inside each handler. A send starts in the background and the function
// answers at once, as the route did; the page polls getMessageStatusFn for progress.

export const getMessagesFn = createServerFn({method: 'GET'})
  .validator((data: Search) => searchInput(data))
  .handler(async ({data}) => {
    const {listMessages} = await import('../../../server/services/messages')
    return listMessages(data.search)
  })

export const getMessageFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {getMessage} = await import('../../../server/services/messages')
    return getMessage(data.id)
  })

export const getMessageStatusFn = createServerFn({method: 'GET'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {getMessageStatus} = await import('../../../server/services/messages')
    return getMessageStatus(data.id)
  })

export const sendMessageFn = createServerFn({method: 'POST'})
  .validator((data: SendMessageInput) => inputObject(data) as unknown as SendMessageInput)
  .handler(async ({data}) => {
    const {sendMessage} = await import('../../../server/services/messages')
    return sendMessage(data)
  })

export const updateMessageFn = createServerFn({method: 'POST'})
  .validator((data: {id: number; body: SendMessageInput}) => idAndBody<SendMessageInput>(data))
  .handler(async ({data}) => {
    const {updateMessage} = await import('../../../server/services/messages')
    return updateMessage(data.id, data.body)
  })

export const deleteMessagesFn = createServerFn({method: 'POST'})
  .validator((data: {ids: number[]}) => idsInput(data))
  .handler(async ({data}) => {
    const {deleteMessages} = await import('../../../server/services/messages')
    return deleteMessages(data.ids)
  })

export const cancelMessageFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {cancelMessage} = await import('../../../server/services/messages')
    return cancelMessage(data.id)
  })

export const sendMessageNowFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {sendMessageNow} = await import('../../../server/services/messages')
    return sendMessageNow(data.id)
  })

export const resumeMessageFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {resumeMessage} = await import('../../../server/services/messages')
    return resumeMessage(data.id)
  })

export const resendFailedMessageFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {resendFailedRecipients} = await import('../../../server/services/messages')
    return resendFailedRecipients(data.id)
  })

export const duplicateMessageFn = createServerFn({method: 'POST'})
  .validator((data: {id: number}) => idInput(data))
  .handler(async ({data}) => {
    const {duplicateMessage} = await import('../../../server/services/messages')
    return duplicateMessage(data.id)
  })
