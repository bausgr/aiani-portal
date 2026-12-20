import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BreadcrumbNav from '../../app/components/BreadcrumbNav.vue'
import FactCards from '../../app/components/FactCards.vue'
import PhotoGallery from '../../app/components/PhotoGallery.vue'
import PlaceActions from '../../app/components/PlaceActions.vue'
import PlaceGrid from '../../app/components/PlaceGrid.vue'
import SectionTabs from '../../app/components/SectionTabs.vue'
import { mailtoHref } from '../../shared/utils/share'
import type { PhotoDTO, PlaceCardDTO } from '../../shared/types'

// NuxtLink only exists inside a running Nuxt app; a plain anchor is enough to test the markup
const NuxtLink = { props: { to: { type: String, required: true } }, template: '<a :href="to"><slot /></a>' }
const global = { stubs: { NuxtLink } }

const photo = (n: number, over: Partial<PhotoDTO> = {}): PhotoDTO => ({
  id: `p${n}`,
  url: `https://blob.example/${n}.jpg`,
  width: 800,
  height: 533,
  alt: `Φωτογραφία ${n}`,
  caption: `Λεζάντα ${n}`,
  ...over,
})
const photos = (count: number) => Array.from({ length: count }, (_, i) => photo(i + 1))

const galleryLabels = { label: 'Φωτογραφίες', empty: 'Δεν υπάρχουν φωτογραφίες', open: 'Μεγέθυνση φωτογραφίας', thumb: 'Φωτογραφία {n}' }
const gallery = (count: number) => mount(PhotoGallery, { props: { photos: photos(count), ...galleryLabels } })

describe('PhotoGallery', () => {
  it('shows a placeholder and no gallery controls when there are no photos', () => {
    const wrapper = gallery(0)
    expect(wrapper.get('[data-placeholder]').text()).toContain('Δεν υπάρχουν φωτογραφίες')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('shows one large photo and no thumbnails for a single photo', () => {
    const wrapper = gallery(1)
    expect(wrapper.get('[data-gallery-main] img').attributes('src')).toBe('https://blob.example/1.jpg')
    expect(wrapper.find('[data-thumb]').exists()).toBe(false)
    expect(wrapper.get('[data-gallery-counter]').text()).toBe('1 / 1')
  })

  it('renders the photo with alt text and dimensions; the caption is shown by the page, next to the other texts', () => {
    const wrapper = gallery(2)
    const img = wrapper.get('[data-gallery-main] img')
    expect(img.attributes('alt')).toBe('Φωτογραφία 1')
    expect(img.attributes('width')).toBe('800')
    expect(img.attributes('height')).toBe('533')
    // Under the picture only the counter remains
    expect(wrapper.get('figcaption').text()).toBe('1 / 2')
  })

  it('tells the page which photo is chosen, first on mount and then on every choice', async () => {
    const wrapper = gallery(3)
    expect(wrapper.emitted('select')).toEqual([[0]])
    await wrapper.findAll('[data-thumb]')[2]!.trigger('click')
    await wrapper.findAll('[data-thumb]')[1]!.trigger('click')
    expect(wrapper.emitted('select')).toEqual([[0], [2], [1]])
  })

  it('goes back to the first photo, and says so, when a different set of photos arrives', async () => {
    const wrapper = gallery(3)
    await wrapper.findAll('[data-thumb]')[2]!.trigger('click')
    await wrapper.setProps({ photos: [photo(7), photo(8)] })
    expect(wrapper.emitted('select')!.at(-1)).toEqual([0])
  })

  it('switches the large photo and counter when a thumbnail is chosen', async () => {
    const wrapper = gallery(3)
    expect(wrapper.findAll('[data-thumb]')).toHaveLength(3)
    await wrapper.findAll('[data-thumb]')[1]!.trigger('click')
    expect(wrapper.get('[data-gallery-main] img').attributes('src')).toBe('https://blob.example/2.jpg')
    expect(wrapper.get('[data-gallery-counter]').text()).toBe('2 / 3')
    expect(wrapper.findAll('[data-thumb]')[1]!.attributes('aria-current')).toBe('true')
    expect(wrapper.findAll('[data-thumb]')[0]!.attributes('aria-current')).toBeUndefined()
  })

  it('asks to open the pop-up at the shown photo when the large photo is activated', async () => {
    const wrapper = gallery(3)
    await wrapper.findAll('[data-thumb]')[2]!.trigger('click')
    await wrapper.get('[data-gallery-main] button').trigger('click')
    expect(wrapper.emitted('open')).toEqual([[2]])
  })

  it('shows five thumbnails at most and a +N tile that opens the pop-up on the fifth photo', async () => {
    const wrapper = gallery(7)
    const thumbs = wrapper.findAll('[data-thumb]')
    expect(thumbs).toHaveLength(5)
    expect(thumbs[4]!.text()).toContain('+2')
    await thumbs[4]!.trigger('click')
    expect(wrapper.emitted('open')).toEqual([[4]])
    expect(wrapper.get('[data-gallery-counter]').text()).toBe('1 / 7')
  })

  it('keeps the chosen photo when the same photos arrive again, e.g. after a language switch', async () => {
    const wrapper = gallery(3)
    await wrapper.findAll('[data-thumb]')[2]!.trigger('click')
    await wrapper.setProps({ photos: photos(3).map((p) => ({ ...p, alt: `${p.alt} (en)` })) })
    expect(wrapper.get('[data-gallery-counter]').text()).toBe('3 / 3')
    expect(wrapper.get('[data-gallery-main] img').attributes('alt')).toBe('Φωτογραφία 3 (en)')
  })

  it('starts again at the first photo when a different set of photos arrives', async () => {
    const wrapper = gallery(3)
    await wrapper.findAll('[data-thumb]')[2]!.trigger('click')
    await wrapper.setProps({ photos: [photo(7), photo(8)] })
    expect(wrapper.get('[data-gallery-counter]').text()).toBe('1 / 2')
  })

  it('names every thumbnail button for assistive technology', () => {
    const labels = gallery(3).findAll('[data-thumb]').map((t) => t.attributes('aria-label'))
    expect(labels).toEqual(['Φωτογραφία 1', 'Φωτογραφία 2', 'Φωτογραφία 3'])
  })

  it('puts the visible "+N" of the last thumbnail into its name', () => {
    const labels = gallery(7).findAll('[data-thumb]').map((t) => t.attributes('aria-label'))
    expect(labels).toEqual(['Φωτογραφία 1', 'Φωτογραφία 2', 'Φωτογραφία 3', 'Φωτογραφία 4', 'Φωτογραφία 5, +2'])
  })
})

describe('PlaceActions', () => {
  const base = { title: 'Ναός', url: 'https://aiani.example/el/aiani/naos', labels: { map: 'Δείτε στον χάρτη', mail: 'Στείλτε το' } }

  it('links to the map only when both coordinates are set', () => {
    const none = mount(PlaceActions, { props: { ...base, lat: null, lng: null } })
    expect(none.find('a[data-map]').exists()).toBe(false)
    const half = mount(PlaceActions, { props: { ...base, lat: 40.2, lng: null } })
    expect(half.find('a[data-map]').exists()).toBe(false)
    const both = mount(PlaceActions, { props: { ...base, lat: 40.2, lng: 21.9 } })
    const link = both.get('a[data-map]')
    expect(link.attributes('href')).toBe('https://www.google.com/maps?q=40.2,21.9')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
  })

  it('always offers the e-mail link with the place title and address', () => {
    const wrapper = mount(PlaceActions, { props: { ...base, lat: null, lng: null } })
    expect(wrapper.get('a[data-mail]').attributes('href')).toBe(mailtoHref(base.title, base.url))
  })
})

describe('FactCards', () => {
  it('renders nothing when there are no facts', () => {
    expect(mount(FactCards, { props: { facts: [] } }).find('dl').exists()).toBe(false)
  })

  it('renders each fact as a label and value', () => {
    const wrapper = mount(FactCards, { props: { facts: [{ label: 'Εποχή', value: '11ος αιώνας' }, { label: 'Απόσταση', value: '3 χλμ.' }] } })
    expect(wrapper.findAll('dt').map((n) => n.text())).toEqual(['Εποχή', 'Απόσταση'])
    expect(wrapper.findAll('dd').map((n) => n.text())).toEqual(['11ος αιώνας', '3 χλμ.'])
  })
})

describe('BreadcrumbNav', () => {
  const items = [{ label: 'Αιανή', to: '/el/aiani' }, { label: 'Περιβάλλον', to: '/el/aiani?section=ENVIRONMENT' }, { label: 'Ναός' }]

  it('links every step except the last, which is the current page', () => {
    const wrapper = mount(BreadcrumbNav, { props: { items, label: 'Breadcrumb' }, global })
    expect(wrapper.get('nav').attributes('aria-label')).toBe('Breadcrumb')
    expect(wrapper.findAll('a').map((a) => a.attributes('href'))).toEqual(['/el/aiani', '/el/aiani?section=ENVIRONMENT'])
    const current = wrapper.get('[aria-current="page"]')
    expect(current.text()).toBe('Ναός')
    expect(current.element.tagName).toBe('SPAN')
  })

  it('hides the separators from assistive technology', () => {
    const wrapper = mount(BreadcrumbNav, { props: { items, label: 'Breadcrumb' }, global })
    const separators = wrapper.findAll('[data-separator]')
    expect(separators).toHaveLength(2)
    for (const s of separators) expect(s.attributes('aria-hidden')).toBe('true')
  })
})

describe('SectionTabs', () => {
  const labels = { ALL: 'Όλα', SIGHTSEEING: 'Αξιοθέατα', ENVIRONMENT: 'Περιβάλλον' }
  const tabs = (section: 'ALL' | 'SIGHTSEEING' | 'ENVIRONMENT') =>
    mount(SectionTabs, { props: { section, labels, label: 'Ενότητες' } })

  it('shows one button per section and marks the active one as pressed', () => {
    const wrapper = tabs('ENVIRONMENT')
    const buttons = wrapper.findAll('button')
    expect(buttons.map((b) => b.text())).toEqual(['Όλα', 'Αξιοθέατα', 'Περιβάλλον'])
    expect(buttons.map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'false', 'true'])
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Ενότητες')
  })

  it('emits the chosen section', async () => {
    const wrapper = tabs('ALL')
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(wrapper.emitted('update:section')).toEqual([['SIGHTSEEING']])
  })
})

describe('PlaceGrid', () => {
  const card = (slug: string, section: PlaceCardDTO['section'], cover: PhotoDTO | null = null): PlaceCardDTO => ({
    slug,
    areaSlug: 'aiani',
    areaName: 'Αιανή',
    section,
    title: `Τίτλος ${slug}`,
    cover,
  })
  const places = [card('a', 'SIGHTSEEING', photo(1)), card('b', 'ENVIRONMENT'), card('c', 'SIGHTSEEING')]
  const sectionLabels = { SIGHTSEEING: 'Αξιοθέατα', ENVIRONMENT: 'Περιβάλλον' }
  const grid = (section: 'ALL' | 'SIGHTSEEING' | 'ENVIRONMENT', list = places) =>
    mount(PlaceGrid, { props: { places: list, section, basePath: '/el', sectionLabels, emptyLabel: 'Δεν υπάρχουν σημεία' }, global })

  it('shows every place for ALL, linking to /<lang>/<area>/<place>', () => {
    const links = grid('ALL').findAll('a')
    expect(links.map((l) => l.attributes('href'))).toEqual(['/el/aiani/a', '/el/aiani/b', '/el/aiani/c'])
  })

  it('filters by section', () => {
    const links = grid('SIGHTSEEING').findAll('a')
    expect(links.map((l) => l.attributes('href'))).toEqual(['/el/aiani/a', '/el/aiani/c'])
    expect(grid('ENVIRONMENT').findAll('a')).toHaveLength(1)
  })

  it('shows the cover as decoration, or a placeholder when the place has no photo', () => {
    const links = grid('ALL').findAll('a')
    expect(links[0]!.get('img').attributes('alt')).toBe('')
    expect(links[1]!.find('img').exists()).toBe(false)
    expect(links[1]!.find('[data-card-placeholder]').exists()).toBe(true)
  })

  it('writes the no-photo caption on a card without a photo only', () => {
    const wrapper = mount(PlaceGrid, {
      props: { places, section: 'ALL', basePath: '/el', sectionLabels, emptyLabel: '', noPhotoLabel: 'Δεν υπάρχουν φωτογραφίες' },
      global,
    })
    const links = wrapper.findAll('a')
    expect(links[0]!.text()).not.toContain('Δεν υπάρχουν φωτογραφίες')
    expect(links[1]!.get('[data-card-placeholder]').text()).toContain('Δεν υπάρχουν φωτογραφίες')
  })

  it('labels each card with its section and area', () => {
    expect(grid('ALL').findAll('a')[0]!.text()).toContain('Αξιοθέατα · Αιανή')
  })

  it('shows a message instead of an empty grid', () => {
    const wrapper = grid('ENVIRONMENT', [card('a', 'SIGHTSEEING')])
    expect(wrapper.findAll('a')).toHaveLength(0)
    expect(wrapper.text()).toContain('Δεν υπάρχουν σημεία')
  })
})
