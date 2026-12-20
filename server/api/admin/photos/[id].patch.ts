import { updatePhoto } from '../../../services/photos'
import { requireAdmin } from '../../../utils/auth'
import { parseBody, parseId } from '../../../utils/validate'
import { photoPatchInput } from '../../../validators/photos'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = parseId(event)
  return { photo: await updatePhoto(id, await parseBody(event, photoPatchInput)) }
})
