import { createPlace } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseBody } from '../../../utils/validate'
import { placeInput } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await parseBody(event, placeInput)
  setResponseStatus(event, 201)
  return { place: await createPlace(input) }
})
