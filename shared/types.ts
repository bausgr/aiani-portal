export type SectionKey = 'SIGHTSEEING' | 'ENVIRONMENT'

export interface PhotoDTO {
  id: string
  url: string
  width: number
  height: number
  /** Alt text, already resolved for the requested language (falls back to the place title) */
  alt: string
  caption: string
}

export interface PlaceCardDTO {
  slug: string
  areaSlug: string
  /** Display name of the area, in the requested language */
  areaName: string
  section: SectionKey
  /** Settlement name in the requested language, or null when the place has none */
  locality: string | null
  /** Language-independent id of the settlement (its Greek name), used by the filter */
  localityKey: string | null
  title: string
  cover: PhotoDTO | null
}

export interface LocalityDTO {
  key: string
  label: string
  count: number
}

export interface FactDTO {
  label: string
  value: string
}

export interface PlaceDTO extends PlaceCardDTO {
  body: string
  facts: FactDTO[]
  lat: number | null
  lng: number | null
  photos: PhotoDTO[]
  hasEnglish: boolean
}

export interface AreaDTO {
  slug: string
  name: string
  intro: string
  panelPhoto: PhotoDTO | null
  placeCount: number
  /** Settlements used by the area's published places; empty unless there are two or more */
  localities: LocalityDTO[]
  /** English name and intro both exist */
  hasEnglish: boolean
}
