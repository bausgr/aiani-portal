import { buildRobotsTxt } from '../../shared/utils/seo'
import { getSiteUrl } from '../utils/site-url'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8')
  return buildRobotsTxt(getSiteUrl(event))
})
