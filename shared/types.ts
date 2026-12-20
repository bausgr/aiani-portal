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
  title: string
  cover: PhotoDTO | null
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
  /** English name and intro both exist */
  hasEnglish: boolean
}
