import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SearchPanel from '../../app/components/SearchPanel.vue'
import type { PlaceCardDTO } from '../../shared/types'

// NuxtLink only exists inside a running Nuxt app; a plain anchor is enough to test the markup
const NuxtLink = { props: { to: { type: String, required: true } }, template: '<a :href="to"><slot /></a>' }
const global = { stubs: { NuxtLink } }

const labels = {
  title: 'Αναζήτηση',
  field: 'Τι ψάχνετε;',
  placeholder: 'π.χ. ναός',
  submit: 'Αναζήτηση',
  prompt: 'Γράψτε μια λέξη για να βρείτε αξιοθέατα και μέρη.',
  noResults: 'Δεν βρέθηκε τίποτα.',
  hint: 'Δοκιμάστε μια πιο σύντομη λέξη ή άλλη γραφή.',
  sectionLabels: { SIGHTSEEING: 'Αξιοθέατα', ENVIRONMENT: 'Περιβάλλον' },
}

const card = (slug: string, title: string): PlaceCardDTO => ({
  slug,
  areaSlug: 'aiani',
  areaName: 'Αιανή',
  section: 'SIGHTSEEING',
  title,
  cover: null,
})

const panel = (query: string, results: PlaceCardDTO[] | null, countLabel = '') =>
  mount(SearchPanel, { props: { query, results, countLabel, basePath: '/el', labels }, global })

describe('SearchPanel', () => {
  it('asks for a search word when no query was given, and shows no result areas', () => {
    const wrapper = panel('', null)
    expect(wrapper.text()).toContain(labels.prompt)
    expect(wrapper.find('[data-count]').exists()).toBe(false)
    expect(wrapper.find('ul').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(labels.noResults)
  })

  it('tells the visitor when nothing matched and suggests what to try', () => {
    const wrapper = panel('xyz', [], 'Κανένα αποτέλεσμα')
    expect(wrapper.text()).toContain(labels.noResults)
    expect(wrapper.text()).toContain(labels.hint)
    expect(wrapper.text()).not.toContain(labels.prompt)
    expect(wrapper.find('ul').exists()).toBe(false)
  })

  it('lists the results in the order they arrived, linking to their pages', () => {
    const wrapper = panel('ναός', [card('c', 'Γ'), card('a', 'Α'), card('b', 'Β')], '3 αποτελέσματα')
    expect(wrapper.findAll('a').map((a) => a.attributes('href'))).toEqual(['/el/aiani/c', '/el/aiani/a', '/el/aiani/b'])
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual(['Γ', 'Α', 'Β'])
    expect(wrapper.text()).not.toContain(labels.noResults)
  })

  it('announces the number of results politely to screen readers', () => {
    const count = panel('ναός', [card('a', 'Α')], '1 αποτέλεσμα').get('[data-count]')
    expect(count.text()).toBe('1 αποτέλεσμα')
    expect(count.attributes('aria-live')).toBe('polite')
    expect(count.attributes('role')).toBe('status')
  })

  it('announces the empty result too', () => {
    expect(panel('xyz', [], 'Κανένα αποτέλεσμα').get('[data-count]').text()).toBe('Κανένα αποτέλεσμα')
  })

  it('has a labelled search field, prefilled with the current query, that sends q with GET', () => {
    const wrapper = panel('ναός', [])
    const form = wrapper.get('form')
    expect(form.attributes('action')).toBe('/el/search')
    expect(form.attributes('method')).toBe('get')
    const input = wrapper.get('input[name="q"]')
    expect((input.element as HTMLInputElement).value).toBe('ναός')
    expect(input.attributes('type')).toBe('search')
    expect(input.attributes('maxlength')).toBe('100')
    const label = wrapper.get(`label[for="${input.attributes('id')}"]`)
    expect(label.text()).toBe(labels.field)
    expect(wrapper.get('button[type="submit"]').text()).toContain(labels.submit)
  })

  it('has the page heading', () => {
    expect(panel('', null).get('h1').text()).toBe(labels.title)
  })

  it('shows the query as plain text, never as markup', () => {
    const wrapper = panel('<img src=x onerror=alert(1)>', [], 'Κανένα αποτέλεσμα')
    expect(wrapper.find('img').exists()).toBe(false)
    expect((wrapper.get('input[name="q"]').element as HTMLInputElement).value).toBe('<img src=x onerror=alert(1)>')
  })
})
