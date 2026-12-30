import { describe, expect, it } from 'vitest'
import { progressionAnnuelle } from '../../app/utils/objectif'

const comptes = [{ IDcompte: 1 }, { IDcompte: 2 }]

describe('progressionAnnuelle', () => {
  it('mesure le total au 31 décembre, sans les opérations de l\'année suivante', () => {
    const mouvements = [
      { IDcompte: 1, total: 500, apres: -300 },
      { IDcompte: 2, total: 0, apres: 100 },
      { IDcompte: 9, total: 9999, apres: 9999 } // hors total global
    ]
    expect(progressionAnnuelle(1300, 2000, comptes, mouvements))
      .toEqual({ debut: 1000, fin: 1500, variation: 500, atteint: false, progression: 50 })
  })

  it('un revenu daté de janvier prochain ne fait pas atteindre l\'objectif', () => {
    const res = progressionAnnuelle(2100, 2000, comptes, [{ IDcompte: 1, total: 100, apres: 200 }])
    expect(res).toMatchObject({ fin: 1900, atteint: false })
  })

  it('sans mouvement : objectif déjà atteint au 1er janvier', () => {
    expect(progressionAnnuelle(2000, 2000, comptes, []))
      .toEqual({ debut: 2000, fin: 2000, variation: 0, atteint: true, progression: 100 })
  })
})
