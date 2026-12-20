import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PhotoLightbox from '../../app/components/PhotoLightbox.vue'
import type { PhotoDTO } from '../../shared/types'

const labels = {
  dialog: 'Φωτογραφίες σε μεγέθυνση',
  close: 'Κλείσιμο',
  previous: 'Προηγούμενη φωτογραφία',
  next: 'Επόμενη φωτογραφία',
  failed: 'Η φωτογραφία δεν φορτώθηκε',
}

const photo = (n: number): PhotoDTO => ({
  id: `p${n}`,
  url: `https://blob.example/${n}.jpg`,
  width: 800,
  height: 533,
  alt: `Φωτογραφία ${n}`,
  caption: `Λεζάντα ${n}`,
})
const photos = (count: number) => Array.from({ length: count }, (_, i) => photo(i + 1))

// The parent owns the index: a handler that ignores the update keeps the prop fixed, so every emitted value
// is judged against the same starting photo.
const mountBox = (count: number, modelValue: number | null) =>
  mount(PhotoLightbox, {
    props: { photos: photos(count), modelValue, labels, 'onUpdate:modelValue': () => {} },
    attachTo: document.body,
  })

// Not every test environment implements the native dialog; provide a minimal one when it is missing
const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>
const original = { showModal: proto.showModal, close: proto.close }

beforeEach(() => {
  proto.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  })
  proto.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  })
})

afterEach(() => {
  proto.showModal = original.showModal
  proto.close = original.close
  document.body.innerHTML = ''
})

describe('PhotoLightbox', () => {
  it('stays closed while the index is null', () => {
    const wrapper = mountBox(5, null)
    expect(wrapper.get('dialog').attributes('open')).toBeUndefined()
    expect(proto.showModal).not.toHaveBeenCalled()
  })

  it('opens as a modal dialog on the chosen photo, with its caption and position', () => {
    const wrapper = mountBox(46, 2)
    expect(proto.showModal).toHaveBeenCalledOnce()
    expect(wrapper.get('dialog').attributes('aria-label')).toBe(labels.dialog)
    expect(wrapper.get('img').attributes('src')).toBe('https://blob.example/3.jpg')
    expect(wrapper.get('img').attributes('alt')).toBe('Φωτογραφία 3')
    expect(wrapper.get('figcaption').text()).toContain('Λεζάντα 3')
    expect(wrapper.get('[data-counter]').text()).toBe('3 / 46')
    expect(wrapper.get('[data-counter]').attributes('aria-live')).toBe('polite')
  })

  it('opens and closes the dialog when the index changes from outside', async () => {
    const wrapper = mountBox(5, null)
    await wrapper.setProps({ modelValue: 1 })
    expect(proto.showModal).toHaveBeenCalledOnce()
    expect(wrapper.get('img').attributes('src')).toBe('https://blob.example/2.jpg')
    await wrapper.setProps({ modelValue: null })
    expect(proto.close).toHaveBeenCalledOnce()
  })

  it('goes to the next and previous photo with the arrow keys', async () => {
    const wrapper = mountBox(46, 2)
    await wrapper.get('dialog').trigger('keydown', { key: 'ArrowRight' })
    await wrapper.get('dialog').trigger('keydown', { key: 'ArrowLeft' })
    expect(wrapper.emitted('update:modelValue')).toEqual([[3], [1]])
  })

  it('wraps around at both ends', async () => {
    const last = mountBox(46, 45)
    await last.get('dialog').trigger('keydown', { key: 'ArrowRight' })
    expect(last.emitted('update:modelValue')).toEqual([[0]])

    const first = mountBox(46, 0)
    await first.get('dialog').trigger('keydown', { key: 'ArrowLeft' })
    expect(first.emitted('update:modelValue')).toEqual([[45]])
  })

  it('closes with Escape, the close button and a click on the backdrop', async () => {
    const wrapper = mountBox(5, 1)
    await wrapper.get('dialog').trigger('keydown', { key: 'Escape' })
    await wrapper.get('button[data-close]').trigger('click')
    await wrapper.get('dialog').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[null], [null], [null]])
  })

  it('does not close when the photo itself is clicked', async () => {
    const wrapper = mountBox(5, 1)
    await wrapper.get('img').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('also reports a close the browser made itself, e.g. the native Escape', async () => {
    const wrapper = mountBox(5, 1)
    await wrapper.get('dialog').trigger('close')
    expect(wrapper.emitted('update:modelValue')).toEqual([[null]])
  })

  it('shows no previous or next buttons for a single photo, and ignores the arrow keys', async () => {
    const wrapper = mountBox(1, 0)
    expect(wrapper.find('button[data-previous]').exists()).toBe(false)
    expect(wrapper.find('button[data-next]').exists()).toBe(false)
    expect(wrapper.get('[data-counter]').text()).toBe('1 / 1')
    await wrapper.get('dialog').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('has named previous, next and close buttons that move through the photos', async () => {
    const wrapper = mountBox(3, 1)
    expect(wrapper.get('button[data-previous]').attributes('aria-label')).toBe(labels.previous)
    expect(wrapper.get('button[data-next]').attributes('aria-label')).toBe(labels.next)
    expect(wrapper.get('button[data-close]').attributes('aria-label')).toBe(labels.close)
    await wrapper.get('button[data-next]').trigger('click')
    await wrapper.get('button[data-previous]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[2], [0]])
  })

  it('shows a text message with the caption when the image fails to load', async () => {
    const wrapper = mountBox(3, 0)
    expect(wrapper.find('[data-failed]').exists()).toBe(false)
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.get('[data-failed]').text()).toContain(labels.failed)
    expect(wrapper.get('[data-failed]').text()).toContain('Λεζάντα 1')
  })

  it('tries the image again when another photo is chosen after a failure', async () => {
    const wrapper = mountBox(3, 0)
    await wrapper.get('img').trigger('error')
    await wrapper.setProps({ modelValue: 1 })
    expect(wrapper.find('[data-failed]').exists()).toBe(false)
    expect(wrapper.get('img').attributes('src')).toBe('https://blob.example/2.jpg')
  })

  it('never shows a photo larger than its own size and never wider than the screen', () => {
    const img = mountBox(3, 0).get('img')
    expect(img.attributes('width')).toBe('800')
    expect(img.attributes('height')).toBe('533')
    expect(img.attributes('style')).toContain('max-width: min(800px, 100vw)')
    expect(img.attributes('style')).toContain('max-height: 100vh')
  })

  describe('swipe', () => {
    const swipe = async (wrapper: ReturnType<typeof mountBox>, from: number, to: number, pointerType = 'touch') => {
      const figure = wrapper.get('figure')
      await figure.trigger('pointerdown', { clientX: from, pointerType })
      await figure.trigger('pointerup', { clientX: to, pointerType })
    }

    it('swipes left to the next photo and right to the previous one', async () => {
      const wrapper = mountBox(5, 2)
      await swipe(wrapper, 300, 200)
      await swipe(wrapper, 200, 300)
      expect(wrapper.emitted('update:modelValue')).toEqual([[3], [1]])
    })

    it('ignores a movement of 50px or less', async () => {
      const wrapper = mountBox(5, 2)
      await swipe(wrapper, 300, 250)
      await swipe(wrapper, 250, 300)
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    })

    it('ignores a mouse drag', async () => {
      const wrapper = mountBox(5, 2)
      await swipe(wrapper, 400, 100, 'mouse')
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    })
  })
})
