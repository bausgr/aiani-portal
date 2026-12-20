import { registerPhoto } from '../../../services/photos'
import { requireAdmin } from '../../../utils/auth'
import { parseBody } from '../../../utils/validate'
import { photoCreateInput } from '../../../validators/photos'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await parseBody(event, photoCreateInput)
  setResponseStatus(event, 201)
  return { photo: await registerPhoto(input) }
})
