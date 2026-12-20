import { getHomeCounts, getThemeCovers, listAreas } from '../services/content'
import { HOME_TEXT_KEYS, getSiteTexts } from '../services/texts'
import { parseLang } from '../utils/request'

export default defineEventHandler(async (event) => {
  const lang = parseLang(event)
  const [areas, counts, themes, texts] = await Promise.all([
    listAreas(lang),
    getHomeCounts(),
    getThemeCovers(lang),
    getSiteTexts(HOME_TEXT_KEYS, lang),
  ])
  return { areas, counts, themes, texts }
})
