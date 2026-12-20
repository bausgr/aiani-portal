import { rotateSession } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  return { user: await rotateSession(event) }
})
