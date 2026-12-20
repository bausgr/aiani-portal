import { isSiteTextKey, saveSiteText } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseBody } from '../../../utils/validate'
import { siteTextInput } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const key = getRouterParam(event, 'key')
  // Only the known home texts can be edited; any other key is a 404
  if (!isSiteTextKey(key)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return { text: await saveSiteText(key, await parseBody(event, siteTextInput)) }
})
