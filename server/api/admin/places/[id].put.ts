import { updatePlace } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseBody, parseId } from '../../../utils/validate'
import { placeInput } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = parseId(event)
  return { place: await updatePlace(id, await parseBody(event, placeInput)) }
})
