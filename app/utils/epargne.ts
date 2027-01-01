/** Taux d'épargne en % : (revenus + dépenses nettes, négatives) / revenus, comme GET /api/stats/recap ; null sans revenu. */
export const tauxEpargne = (revenus: number, depenses: number, decimales = 1): number | null => {
  if (!(revenus > 0)) return null
  const facteur = 10 ** decimales
  return Math.round(((revenus + depenses) / revenus) * 100 * facteur) / facteur
}

/** Nombre de mois complets de l'année (UTC) : le mois en cours et les suivants sont exclus. */
export const moisComplets = (annee: number, today: Date): number => {
  const ecart = annee - today.getUTCFullYear()
  if (ecart !== 0) return ecart < 0 ? 12 : 0
  return today.getUTCMonth()
}

/**
 * Taux d'épargne de l'année, calculé sur les totaux des mois complets et non sur la moyenne des taux mensuels : un mois
 * pèse selon ses revenus, et les dépenses d'un mois sans revenu comptent.
 */
export const tauxEpargneAnnuel = (income: number[], expense: number[], annee: number, today: Date): number | null => {
  const mois = moisComplets(annee, today)
  const somme = (valeurs: number[]) => valeurs.slice(0, mois).reduce((sum, valeur) => sum + valeur, 0)
  return tauxEpargne(somme(income), somme(expense))
}
