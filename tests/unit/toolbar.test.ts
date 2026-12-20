import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import Toolbar from '../../app/components/SiteToolbar.vue'
import { mailtoHref } from '../../shared/utils/share'

const labels = {
  search: 'Αναζήτηση',
  searchPlaceholder: 'Αναζήτηση…',
  print: 'Εκτύπωση',
  mail: 'Αποστολή με e-mail',
  switchLang: 'Switch to English',
}

const baseProps = {
  lang: 'el' as const,
  title: 'Αιανή',
  url: 'https://aiani.example/el/aiani',
  searchPath: '/el/search',
  switchPath: '/en/aiani',
  labels,
}

const render = (over: Partial<typeof baseProps> = {}) =>
  mount(Toolbar, { props: { ...baseProps, ...over }, attachTo: document.body })

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('Toolbar', () => {
  it('searches with a plain GET form that sends q to the search page', () => {
    const wrapper = render()
    const form = wrapper.get('form[role="search"]')
    expect(form.attributes('action')).toBe('/el/search')
    expect(form.attributes('method')).toBe('get')
    const input = form.get('input[type="search"]')
    expect(input.attributes('name')).toBe('q')
    expect(input.attributes('placeholder')).toBe(labels.searchPlaceholder)
    expect(form.get('button[type="submit"]').attributes('aria-label')).toBe(labels.search)
  })

  it('links the e-mail button to a mailto with the page title and URL', () => {
    const wrapper = render()
    expect(wrapper.get('a[data-mail]').attributes('href')).toBe(mailtoHref(baseProps.title, baseProps.url))
  })

  it('refreshes the mailto from the live page title and address when clicked', async () => {
    document.title = 'Μουσείο Αιανής'
    const wrapper = render()
    const link = wrapper.get('a[data-mail]')
    // jsdom-style navigation is not implemented, so stop the click after the handler ran
    link.element.addEventListener('click', (e) => e.preventDefault())
    await link.trigger('click')
    expect(link.attributes('href')).toBe(mailtoHref(document.title, window.location.href))
  })

  it('opens the system print dialog', async () => {
    // happy-dom has no window.print, so provide one for this test and remove it afterwards
    const print = vi.fn()
    Object.defineProperty(window, 'print', { value: print, configurable: true, writable: true })
    try {
      const wrapper = render()
      await wrapper.get('button[data-print]').trigger('click')
      expect(print).toHaveBeenCalledOnce()
    } finally {
      Reflect.deleteProperty(window, 'print')
    }
  })

  it('offers the other language, with the right path, label and lang attribute', () => {
    const el = render()
    const toEn = el.get('a[data-lang-switch]')
    expect(toEn.attributes('href')).toBe('/en/aiani')
    expect(toEn.text()).toContain('EN')
    expect(toEn.attributes('hreflang')).toBe('en')

    const en = render({ lang: 'en', switchPath: '/el/aiani', labels: { ...labels, switchLang: 'Μετάβαση στα Ελληνικά' } })
    const toEl = en.get('a[data-lang-switch]')
    expect(toEl.attributes('href')).toBe('/el/aiani')
    expect(toEl.text()).toContain('EL')
    expect(toEl.attributes('hreflang')).toBe('el')
  })

  it('keeps the visible language code inside the accessible name of the language link', () => {
    const toEn = render().get('a[data-lang-switch]')
    expect(toEn.attributes('aria-label')).toBe(`EN: ${labels.switchLang}`)
    const toEl = render({ lang: 'en', labels: { ...labels, switchLang: 'Μετάβαση στα Ελληνικά' } }).get('a[data-lang-switch]')
    expect(toEl.attributes('aria-label')).toBe('EL: Μετάβαση στα Ελληνικά')
  })

  it('moves focus into the search field when the small-screen toggle opens it', async () => {
    const wrapper = render()
    await wrapper.get('button[data-search-toggle]').trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(wrapper.get('input[type="search"]').element)
  })

  it('does not steal focus when the toggle closes the search field', async () => {
    const wrapper = render()
    const toggle = wrapper.get('button[data-search-toggle]')
    await toggle.trigger('click')
    await nextTick()
    ;(toggle.element as HTMLButtonElement).focus()
    await toggle.trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(toggle.element)
  })

  it('gives every button and link an accessible name', () => {
    const wrapper = render()
    const controls = wrapper.findAll('button, a')
    expect(controls.length).toBeGreaterThanOrEqual(5)
    for (const control of controls) {
      const name = control.attributes('aria-label') || control.text()
      expect(name.trim(), control.html()).not.toBe('')
    }
    expect(wrapper.get('input[type="search"]').attributes('aria-label')).toBe(labels.search)
  })

  it('toggles the search field on small screens and reports it to assistive tech', async () => {
    const wrapper = render()
    const toggle = wrapper.get('button[data-search-toggle]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('form[role="search"]').classes()).toContain('block')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })
})
