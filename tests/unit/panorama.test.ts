import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Panorama from '../../app/components/HomePanorama.vue'
import StatsRow from '../../app/components/StatsRow.vue'
import ThemeTiles from '../../app/components/ThemeTiles.vue'

// NuxtLink only exists inside a running Nuxt app; a plain anchor is enough to test the markup
const NuxtLink = { props: { to: { type: String, required: true } }, template: '<a :href="to"><slot /></a>' }
const global = { stubs: { NuxtLink } }

const photo = (name: string) => ({
  id: name,
  url: `https://blob.example/${name}.jpg`,
  width: 800,
  height: 533,
  alt: `Φωτογραφία ${name}`,
  caption: '',
})

const items = [
  { slug: 'aiani', name: 'Αιανή', to: '/el/aiani', photo: photo('aiani'), caption: '17 σημεία ενδιαφέροντος', intro: 'Κείμενο εισαγωγής' },
  { slug: 'servia', name: 'Σέρβια', to: '/el/servia', photo: photo('servia'), caption: '12 σημεία ενδιαφέροντος', intro: '' },
  { slug: 'velvedo', name: 'Βελβεντό', to: '/el/velvedo', photo: null, caption: '11 σημεία ενδιαφέροντος', intro: '' },
]

const mountPanorama = (over: Partial<{ items: typeof items }> = {}) =>
  mount(Panorama, {
    props: { items, label: 'Οι περιοχές', exploreLabel: 'Εξερεύνηση', featuredLabel: 'Κέντρο της περιοχής', ...over },
    global,
  })

describe('Panorama', () => {
  it('renders one link per area, in the given order, to the given path', () => {
    const links = mountPanorama().findAll('a')
    expect(links.map((l) => l.attributes('href'))).toEqual(['/el/aiani', '/el/servia', '/el/velvedo'])
    expect(links.map((l) => l.find('h2').text())).toEqual(['Αιανή', 'Σέρβια', 'Βελβεντό'])
  })

  it('gives only the first panel the wide class', () => {
    const links = mountPanorama().findAll('a')
    expect(links[0]!.classes()).toContain('wide')
    expect(links[1]!.classes()).not.toContain('wide')
    expect(links[2]!.classes()).not.toContain('wide')
  })

  it('shows the intro and the explore prompt on the featured panel only', () => {
    const links = mountPanorama().findAll('a')
    expect(links[0]!.text()).toContain('Κείμενο εισαγωγής')
    expect(links[0]!.text()).toContain('Εξερεύνηση')
    expect(links[0]!.text()).toContain('Κέντρο της περιοχής')
    expect(links[1]!.text()).not.toContain('Εξερεύνηση')
    expect(links[1]!.text()).toContain('12 σημεία ενδιαφέροντος')
  })

  it('renders the photo as decoration (the heading already names the link) with its real dimensions', () => {
    const img = mountPanorama().findAll('a')[0]!.get('img')
    expect(img.attributes('src')).toBe('https://blob.example/aiani.jpg')
    expect(img.attributes('alt')).toBe('')
    expect(img.attributes('width')).toBe('800')
    expect(img.attributes('height')).toBe('533')
  })

  it('renders no image for a null photo but keeps the name and link', () => {
    const third = mountPanorama().findAll('a')[2]!
    expect(third.find('img').exists()).toBe(false)
    expect(third.get('h2').text()).toBe('Βελβεντό')
    expect(third.attributes('href')).toBe('/el/velvedo')
  })

  it('writes the no-photo caption on a panel without a photo only', () => {
    const links = mountPanorama({ noPhotoLabel: 'Δεν υπάρχουν φωτογραφίες' } as never).findAll('a')
    expect(links[0]!.find('[data-no-photo]').exists()).toBe(false)
    expect(links[2]!.get('[data-no-photo]').text()).toBe('Δεν υπάρχουν φωτογραφίες')
  })

  it('switches motion off for people who asked for reduced motion', () => {
    const html = mountPanorama().html()
    expect(html).toContain('motion-reduce:transition-none')
    expect(html).toContain('motion-reduce:transform-none')
  })

  it('labels the region for assistive technology', () => {
    expect(mountPanorama().get('section').attributes('aria-label')).toBe('Οι περιοχές')
  })

  it('renders nothing but the empty region when there are no areas', () => {
    const wrapper = mountPanorama({ items: [] })
    expect(wrapper.findAll('a')).toHaveLength(0)
  })
})

describe('StatsRow', () => {
  it('renders label and value pairs as a description list', () => {
    const wrapper = mount(StatsRow, { props: { stats: [{ label: 'Υψόμετρο', value: '460 μ.' }, { label: 'Σημεία', value: '55' }] } })
    expect(wrapper.findAll('dt').map((n) => n.text())).toEqual(['Υψόμετρο', 'Σημεία'])
    expect(wrapper.findAll('dd').map((n) => n.text())).toEqual(['460 μ.', '55'])
  })

  it('skips entries without a value or a label, and renders nothing when none are left', () => {
    const some = mount(StatsRow, { props: { stats: [{ label: 'Υψόμετρο', value: '' }, { label: '', value: '5' }, { label: 'Ναι', value: '1' }] } })
    expect(some.findAll('dt').map((n) => n.text())).toEqual(['Ναι'])
    const none = mount(StatsRow, { props: { stats: [{ label: 'Υψόμετρο', value: '  ' }] } })
    expect(none.find('dl').exists()).toBe(false)
  })
})

describe('ThemeTiles', () => {
  const tiles = [
    { key: 'SIGHTSEEING' as const, label: 'Αξιοθέατα', title: 'Ναοί, μουσεία, μνημεία', to: '/el/aiani?section=SIGHTSEEING', photo: photo('t1') },
    { key: 'ENVIRONMENT' as const, label: 'Περιβάλλον', title: 'Δάση, λίμνες, φαράγγια', to: '/el/aiani?section=ENVIRONMENT', photo: null },
  ]

  it('renders both themes as links with their labels and titles', () => {
    const links = mount(ThemeTiles, { props: { tiles, label: 'Θεματικές ενότητες' }, global }).findAll('a')
    expect(links.map((l) => l.attributes('href'))).toEqual(tiles.map((t) => t.to))
    expect(links[0]!.text()).toContain('Αξιοθέατα')
    expect(links[0]!.text()).toContain('Ναοί, μουσεία, μνημεία')
    expect(links[1]!.text()).toContain('Περιβάλλον')
  })

  it('draws the photo only when there is one, as decoration', () => {
    const links = mount(ThemeTiles, { props: { tiles, label: 'Θεματικές ενότητες' }, global }).findAll('a')
    expect(links[0]!.get('img').attributes('alt')).toBe('')
    expect(links[1]!.find('img').exists()).toBe(false)
  })

  it('writes the no-photo caption on a tile without a photo only', () => {
    const links = mount(ThemeTiles, { props: { tiles, label: 'Θεματικές ενότητες', noPhotoLabel: 'Δεν υπάρχουν φωτογραφίες' }, global }).findAll('a')
    expect(links[0]!.find('[data-no-photo]').exists()).toBe(false)
    expect(links[1]!.get('[data-no-photo]').text()).toBe('Δεν υπάρχουν φωτογραφίες')
  })
})
