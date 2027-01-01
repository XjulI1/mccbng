import { describe, expect, it } from 'vitest'
import { moisComplets, tauxEpargne, tauxEpargneAnnuel } from '../../app/utils/epargne'

const today = new Date('2027-03-15T12:00:00.000Z')
const annee = (...debut: number[]) => [...debut, ...new Array(12 - debut.length).fill(0)]

describe('tauxEpargne', () => {
  it('rapporte ce qui reste aux revenus', () => {
    expect(tauxEpargne(3000, -1000)).toBe(66.7)
    expect(tauxEpargne(3000, -1000, 2)).toBe(66.67)
    expect(tauxEpargne(1000, -1500)).toBe(-50)
  })

  it('ajoute un solde de dépenses positif (remboursements supérieurs aux dépenses)', () => {
    expect(tauxEpargne(1000, 100)).toBe(110)
  })

  it('est null sans revenu', () => {
    expect(tauxEpargne(0, -500)).toBeNull()
  })
})

describe('moisComplets', () => {
  it('exclut le mois en cours et les suivants', () => {
    expect([2026, 2027, 2028].map(y => moisComplets(y, today))).toEqual([12, 2, 0])
  })
})

describe('tauxEpargneAnnuel', () => {
  it('pondère chaque mois par ses revenus, sans moyenne des taux mensuels', () => {
    // taux mensuels 10 % et 70 % : leur moyenne serait 40 %
    expect(tauxEpargneAnnuel(annee(2000, 6000), annee(-1800, -1800), 2026, today)).toBe(55)
  })

  it('compte les dépenses d\'un mois sans revenu', () => {
    expect(tauxEpargneAnnuel(annee(2000, 0), annee(-1000, -500), 2026, today)).toBe(25)
  })

  it('ignore le mois en cours et les échéances à venir', () => {
    expect(tauxEpargneAnnuel(annee(1000, 1000, 0, 0), annee(-500, -500, -900, -900), 2027, today)).toBe(50)
  })

  it('est null tant qu\'aucun mois n\'est complet', () => {
    expect(tauxEpargneAnnuel(annee(1000), annee(-500), 2027, new Date('2027-01-01T12:00:00.000Z'))).toBeNull()
  })
})
