// `total` : opérations de l'année en cours ; `apres` : opérations datées de l'année suivante ou au-delà
export type MouvementsAnnee = { IDcompte: number; total: number; apres: number }

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * Progression vers l'objectif annuel, mesurée au 31 décembre : ce qui est mis de côté sur l'année, rapporté à ce qu'il
 * restait à mettre de côté au 1er janvier. `comptes` est la liste des comptes additionnés dans `totalGlobal`.
 */
export const progressionAnnuelle = (
  totalGlobal: number, objectif: number, comptes: { IDcompte: number }[], mouvements: MouvementsAnnee[]
) => {
  const parCompte = new Map(mouvements.map(row => [row.IDcompte, row]))
  const somme = (cle: 'total' | 'apres') =>
    round2(comptes.reduce((sum, compte) => sum + (parCompte.get(compte.IDcompte)?.[cle] ?? 0), 0))

  const fin = round2(totalGlobal - somme('apres'))
  const variation = somme('total')
  const debut = round2(fin - variation)
  const atteint = fin >= objectif
  const aMettreDeCote = round2(objectif - debut)
  const progression = aMettreDeCote > 0
    ? Math.round(Math.min(100, Math.max(0, (variation / aMettreDeCote) * 100)))
    : (atteint ? 100 : 0)
  return { debut, fin, variation, atteint, progression }
}
