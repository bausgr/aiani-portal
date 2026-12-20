import { listPhotos } from '../../../../../services/photos'
import { requireAdmin } from '../../../../../utils/auth'
import { parseId } from '../../../../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { photos: await listPhotos({ placeId: parseId(event) }) }
})
