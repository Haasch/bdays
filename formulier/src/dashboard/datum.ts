import type { Jarige, Nieuw } from "./google"

const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"]

/** De eerstvolgende verjaardag. 29 februari valt in gewone jaren op de 28e. */
export function keer(p: Jarige) {
  const nu = new Date(), vandaag = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate())
  for (let jaar = nu.getFullYear(); ; jaar++) {
    let d = new Date(jaar, p.maand - 1, p.dag)
    if (d.getMonth() !== p.maand - 1) d = new Date(jaar, p.maand, 0)
    if (d >= vandaag) return { jaar, dagen: Math.round((+d - +vandaag) / 864e5) }
  }
}
export const over = (n: number) => (n === 0 ? "vandaag" : n === 1 ? "morgen" : `over ${n} dagen`)
export const groot = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const dagMaand = (p: Jarige) => `${p.dag} ${MAANDEN[p.maand - 1]}`
export const datum = (p: Jarige) => dagMaand(p) + (p.jaar ? ` ${p.jaar}` : "")
export const leeftijd = (p: Jarige) => (p.jaar ? keer(p).jaar - p.jaar : 0)
export const wordt = (p: Jarige) => (leeftijd(p) ? `, wordt ${leeftijd(p)}` : "")
export const twijfel = (p: Nieuw) => p.ookIngestuurd.length > 0 || p.dubbelen.some((d) => d.soort !== "dag")
