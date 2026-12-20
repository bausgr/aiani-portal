import { listAreas } from '../../services/content'
import { parseLang } from '../../utils/request'

export default defineEventHandler(async (event) => {
  return { areas: await listAreas(parseLang(event)) }
})
