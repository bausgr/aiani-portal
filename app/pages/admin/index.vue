<script setup lang="ts">
import { Images, Map as MapIcon, MapPin, PencilLine } from '@lucide/vue'
import type { AreaBarRow } from '~/components/admin/AreaBarChart.vue'

definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface PlaceRef {
  id: string
  titleEl: string
  areaName: string
}
interface AttentionList {
  count: number
  items: PlaceRef[]
}
interface Stats {
  totals: { areas: number; publishedPlaces: number; draftPlaces: number; photos: number }
  perArea: Array<AreaBarRow & { draftPlaces: number }>
  attention: { drafts: AttentionList; missingEnglish: AttentionList; noPhoto: AttentionList }
  recent: Array<PlaceRef & { published: boolean; updatedAt: string }>
}

const { t } = useI18n()
const { user } = useAdminSession()
const api = useCsrfApi()
const describeError = useAdminErrors()
useHead({ title: () => t('admin.home.title') })

const stats = ref<Stats | null>(null)
const error = ref('')

onMounted(async () => {
  try {
    stats.value = await api<Stats>('/api/admin/stats')
  } catch (e) {
    error.value = describeError(e)
  }
})

const lists = computed(() =>
  stats.value
    ? [
        { key: 'drafts', ...stats.value.attention.drafts },
        { key: 'missingEnglish', ...stats.value.attention.missingEnglish },
        { key: 'noPhoto', ...stats.value.attention.noPhoto },
      ]
    : [],
)

// Fixed zone, so the server and the browser print the same text
const dateFormat = new Intl.DateTimeFormat('el-GR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens' })
const formatDate = (iso: string) => dateFormat.format(new Date(iso))
</script>

<template>
  <div>
    <h1 class="font-serif text-3xl font-semibold">{{ t('admin.home.title') }}</h1>
    <p v-if="user" class="mt-2 text-stone-700">{{ t('admin.home.welcome', { email: user.email }) }}</p>

    <p v-if="error" role="alert" class="mt-6 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">{{ error }}</p>
    <p v-else-if="!stats" class="mt-6">{{ t('admin.loading') }}</p>

    <template v-else>
      <h2 class="sr-only">{{ t('admin.dashboard.totals') }}</h2>
      <section class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" :aria-label="t('admin.dashboard.totals')">
        <AdminStatCard :label="t('admin.dashboard.areas')" :value="stats.totals.areas" :icon="MapIcon" to="/admin/areas" />
        <AdminStatCard :label="t('admin.dashboard.publishedPlaces')" :value="stats.totals.publishedPlaces" :icon="MapPin" to="/admin/places" />
        <AdminStatCard :label="t('admin.dashboard.draftPlaces')" :value="stats.totals.draftPlaces" :icon="PencilLine" to="/admin/places" />
        <AdminStatCard :label="t('admin.dashboard.photos')" :value="stats.totals.photos" :icon="Images" />
      </section>

      <div class="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section class="rounded-xl border border-stone-300 bg-white p-6 shadow-sm" aria-labelledby="attention-title">
          <h2 id="attention-title" class="font-serif text-xl font-semibold">{{ t('admin.dashboard.attention') }}</h2>
          <div class="mt-4 space-y-6">
            <div v-for="list in lists" :key="list.key" :data-attention="list.key">
              <h3 class="flex items-center justify-between gap-3 font-medium">
                {{ t(`admin.dashboard.${list.key}`) }}
                <span class="rounded-full bg-stone-200 px-2.5 py-0.5 text-sm font-semibold tabular-nums">{{ list.count }}</span>
              </h3>
              <p v-if="list.count === 0" class="mt-2 text-sm text-stone-700">{{ t('admin.dashboard.allGood') }}</p>
              <ul v-else class="mt-2 divide-y divide-stone-200 text-sm">
                <li v-for="item in list.items" :key="item.id" class="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                  <NuxtLink :to="`/admin/places/${item.id}`" class="font-medium text-rust underline">{{ item.titleEl }}</NuxtLink>
                  <span class="text-stone-700">{{ item.areaName }}</span>
                </li>
              </ul>
              <p v-if="list.count > list.items.length" class="mt-2 text-sm text-stone-700">
                {{ t('admin.dashboard.more', { n: list.count - list.items.length }) }}
                <NuxtLink to="/admin/places" class="font-medium text-rust underline">{{ t('admin.dashboard.allPlaces') }}</NuxtLink>
              </p>
            </div>
          </div>
        </section>

        <section class="rounded-xl border border-stone-300 bg-white p-6 shadow-sm" aria-labelledby="chart-title">
          <h2 id="chart-title" class="font-serif text-xl font-semibold">{{ t('admin.dashboard.chart') }}</h2>
          <p v-if="stats.perArea.length === 0" class="mt-4 text-sm text-stone-700">{{ t('admin.dashboard.noAreas') }}</p>
          <AdminAreaBarChart
            v-else
            class="mt-4"
            :rows="stats.perArea"
            :places-label="t('admin.dashboard.chartPlaces')"
            :photos-label="t('admin.dashboard.chartPhotos')"
          />
        </section>
      </div>

      <section class="mt-8 rounded-xl border border-stone-300 bg-white p-6 shadow-sm" aria-labelledby="recent-title">
        <h2 id="recent-title" class="font-serif text-xl font-semibold">{{ t('admin.dashboard.recent') }}</h2>
        <p v-if="stats.recent.length === 0" class="mt-4 text-sm text-stone-700">{{ t('admin.dashboard.noPlaces') }}</p>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full border-collapse text-left text-sm">
            <thead>
              <tr class="border-b border-stone-300">
                <th scope="col" class="py-2 pr-4">{{ t('admin.places.name') }}</th>
                <th scope="col" class="py-2 pr-4">{{ t('admin.places.area') }}</th>
                <th scope="col" class="py-2 pr-4">{{ t('admin.fields.status') }}</th>
                <th scope="col" class="py-2">{{ t('admin.dashboard.updated') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="place in stats.recent" :key="place.id" class="border-b border-stone-200" data-recent>
                <th scope="row" class="py-3 pr-4 font-medium">
                  <NuxtLink :to="`/admin/places/${place.id}`" class="text-rust underline">{{ place.titleEl }}</NuxtLink>
                </th>
                <td class="py-3 pr-4">{{ place.areaName }}</td>
                <td class="py-3 pr-4"><AdminStatusBadge :published="place.published" /></td>
                <td class="whitespace-nowrap py-3">{{ formatDate(place.updatedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
