import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AreaBarChart from '../../app/components/admin/AreaBarChart.vue'
import StatCard from '../../app/components/admin/StatCard.vue'

describe('admin StatCard', () => {
  it('shows the value and the label', () => {
    const wrapper = mount(StatCard, { props: { label: 'Φωτογραφίες', value: 290, icon: { render: () => null } } })
    expect(wrapper.get('[data-stat-value]').text()).toBe('290')
    expect(wrapper.text()).toContain('Φωτογραφίες')
  })
})

describe('admin AreaBarChart', () => {
  const rows = [
    { id: 'a', nameEl: 'Αιανή', publishedPlaces: 10, photos: 40 },
    { id: 'b', nameEl: 'Σέρβια', publishedPlaces: 5, photos: 0 },
  ]
  const props = { rows, placesLabel: 'σημεία', photosLabel: 'φωτογραφίες' }

  it('prints the numbers of every row next to its bars', () => {
    const wrapper = mount(AreaBarChart, { props })
    // Name, then the two numbers with their words, each as its own paragraph
    const rowsText = wrapper.findAll('[data-chart-row]').map((row) => row.findAll('p').map((p) => p.text()))
    expect(rowsText).toEqual([
      ['Αιανή', '10 σημεία', '40 φωτογραφίες'],
      ['Σέρβια', '5 σημεία', '0 φωτογραφίες'],
    ])
  })

  it('scales the bars to the largest number and shows no bar for zero', () => {
    const wrapper = mount(AreaBarChart, { props })
    const widths = wrapper.findAll('[data-chart-row] [style]').map((bar) => bar.attributes('style'))
    expect(widths).toEqual(['width: 25%;', 'width: 100%;', 'width: 13%;', 'width: 0%;'])
  })

  it('does not divide by zero when everything is zero', () => {
    const wrapper = mount(AreaBarChart, { props: { ...props, rows: [{ id: 'a', nameEl: 'Αιανή', publishedPlaces: 0, photos: 0 }] } })
    expect(wrapper.findAll('[data-chart-row] [style]').map((bar) => bar.attributes('style'))).toEqual(['width: 0%;', 'width: 0%;'])
  })
})
