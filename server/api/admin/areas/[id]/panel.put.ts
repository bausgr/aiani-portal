import { setAreaPanel } from '../../../../services/photos'
import { requireAdmin } from '../../../../utils/auth'
import { parseBody, parseId } from '../../../../utils/validate'
import { panelInput } from '../../../../validators/photos'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = parseId(event)
  const { photoId } = await parseBody(event, panelInput)
  await setAreaPanel(id, photoId)
  return { ok: true }
})
