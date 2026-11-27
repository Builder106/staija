import { describe, expect, it } from 'vitest'
import {
  COUNTRIES,
  DATA,
  DOTS,
  VIEW_H,
  VIEW_W,
  countryByCode,
  dotsOf,
  formatPeople,
  researchLine,
} from '../../src/field/field'

// The field's figures are public claims, so the data must keep its rules:
// one dot per million people, at least one per country, research figures
// with a year, and a citation for every source.
describe('field data', () => {
  it('gives every country at least one dot, inside the map', () => {
    for (const c of COUNTRIES) {
      expect(dotsOf(c.code).length, c.name).toBe(c.dots)
      expect(c.dots, c.name).toBeGreaterThanOrEqual(1)
    }
    for (const [x, y] of DOTS) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(VIEW_W)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(VIEW_H)
    }
  })

  it('draws one dot per million people', () => {
    for (const c of COUNTRIES) {
      if (c.pop === null) continue
      expect(c.dots, c.name).toBe(Math.max(1, Math.round(c.pop / 1e6)))
    }
  })

  it('keeps a year with every research figure, from 2012 on', () => {
    for (const c of COUNTRIES) {
      if (c.rd === null) {
        expect(c.rdYear, c.name).toBeNull()
        continue
      }
      expect(c.rdYear, c.name).toBeGreaterThanOrEqual(2012)
    }
    expect(DATA.meta.worldRd?.year).toBeGreaterThanOrEqual(2012)
  })

  it('cites every source with a link and a licence', () => {
    expect(DATA.meta.sources.map((s) => s.id).sort()).toEqual(['borders', 'pop', 'rd'])
    for (const s of DATA.meta.sources) {
      expect(s.url).toMatch(/^https:\/\//)
      expect(s.licence.length).toBeGreaterThan(0)
    }
  })

  it('covers the African Union member states with World Bank figures', () => {
    expect(COUNTRIES).toHaveLength(55)
    expect(countryByCode.get('NGA')?.pop).toBeGreaterThan(1e8)
  })
})

describe('field copy', () => {
  it('states a missing research figure as missing, never as zero', () => {
    const c = { ...countryByCode.get('NGA')!, rd: null, rdYear: null }
    expect(researchLine(c)).toBe('No research figure since 2012')
  })

  it('writes the year beside a research figure', () => {
    expect(researchLine({ ...countryByCode.get('NGA')!, rd: 22, rdYear: 2019 })).toBe(
      '22 researchers per million people (2019)',
    )
  })

  it('formats populations in plain words', () => {
    expect(formatPeople(237_527_782)).toBe('238 million')
    expect(formatPeople(1_243_741)).toBe('1.2 million')
    expect(formatPeople(122_730)).toBe('122,730')
    expect(formatPeople(null)).toBe('no figure')
  })
})
