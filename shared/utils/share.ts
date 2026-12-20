/** mailto: link whose subject is the page title and whose body holds the title and the page URL. */
export function mailtoHref(title: string, url: string): string {
  return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n${url}`)}`
}
