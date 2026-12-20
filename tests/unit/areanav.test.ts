import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AreaNav from '../../app/components/AreaNav.vue'

// NuxtLink only exists inside a running Nuxt app; a plain anchor is enough to test the markup
const NuxtLink = { props: { to: { type: String, required: true } }, template: '<a :href="to"><slot /></a>' }
const global = { stubs: { NuxtLink } }

const items = [
  { slug: 'aiani', name: 'Αιανή', to: '/el/aiani' },
  { slug: 'servia', name: 'Σέρβια', to: '/el/servia' },
  { slug: 'velvedo', name: 'Βελβεντό', to: '/el/velvedo' },
]

describe('AreaNav', () => {
  it('lists every area as a link, in the given order, inside a labelled nav', () => {
    const wrapper = mount(AreaNav, { props: { items, activeSlug: null, label: 'Περιοχές' }, global })
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Περιοχές')
    const links = wrapper.findAll('a')
    expect(links.map((l) => l.text())).toEqual(['Αιανή', 'Σέρβια', 'Βελβεντό'])
    expect(links.map((l) => l.attributes('href'))).toEqual(['/el/aiani', '/el/servia', '/el/velvedo'])
  })

  it('marks only the active area as the current page', () => {
    const wrapper = mount(AreaNav, { props: { items, activeSlug: 'servia', label: 'Περιοχές' }, global })
    const current = wrapper.findAll('a[aria-current="page"]')
    expect(current).toHaveLength(1)
    expect(current[0]!.text()).toBe('Σέρβια')
  })

  it('marks nothing when no area is active', () => {
    const wrapper = mount(AreaNav, { props: { items, activeSlug: null, label: 'Περιοχές' }, global })
    expect(wrapper.findAll('[aria-current]')).toHaveLength(0)
  })
})
