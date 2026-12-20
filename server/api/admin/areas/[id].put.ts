import { updateArea } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseBody, parseId } from '../../../utils/validate'
import { areaInput } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = parseId(event)
  return { area: await updateArea(id, await parseBody(event, areaInput)) }
})
