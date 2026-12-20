import { createArea } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseBody } from '../../../utils/validate'
import { areaInput } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await parseBody(event, areaInput)
  setResponseStatus(event, 201)
  return { area: await createArea(input) }
})
