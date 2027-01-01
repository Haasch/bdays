import type { Teksten } from "@/teksten"

export const MAX = 15

export type Verjaardag = { voor: string; achter: string; dag: string; maand: string; jaar: string }
export type Veld = keyof Verjaardag
/** Een sleutel in plaats van een zin, zodat de melding meegaat met de taal. */
export type Fout = { veld: Veld | ""; tekst: keyof Teksten["fout"] } | { veld: ""; server: string }

export const LEEG: Verjaardag = { voor: "", achter: "", dag: "", maand: "", jaar: "" }
const netjes = (t: string) => t.replace(/\s+/g, " ").trim()
export const schoon = (v: Verjaardag): Verjaardag => ({
  voor: netjes(v.voor), achter: netjes(v.achter), dag: v.dag.trim(), maand: v.maand, jaar: v.jaar.trim(),
})
export const naam = (v: Verjaardag) => netjes(`${v.voor} ${v.achter}`)
export const isLeeg = (v: Verjaardag) => !naam(v) && !v.dag.trim() && !v.maand && !v.jaar.trim()

const NAAM = /^['’]?\p{L}[\p{L}\p{M} .,'’()&-]*$/u
/** Een voorletter telt niet als achternaam. */
const heeftAchternaam = (a: string) => (a.match(/\p{L}/gu) ?? []).length > 1

function bestaat(j: number, m: number, d: number) {
  const t = new Date(j, m - 1, d)
  return t.getFullYear() === j && t.getMonth() === m - 1 && t.getDate() === d
}

export function controleer(ruw: Verjaardag): Fout | null {
  const v = schoon(ruw)
  if (!v.voor) return { veld: "voor", tekst: "wie" }
  if (!NAAM.test(v.voor)) return { veld: "voor", tekst: "letters" }
  if (v.achter && !NAAM.test(v.achter)) return { veld: "achter", tekst: "letters" }
  if (!heeftAchternaam(v.achter)) return { veld: "achter", tekst: "achternaam" }
  if (!/^\d{1,2}$/.test(v.dag)) return { veld: "dag", tekst: "dag" }
  if (!v.maand) return { veld: "maand", tekst: "maand" }
  if (v.jaar && !/^\d{4}$/.test(v.jaar)) return { veld: "jaar", tekst: "jaar" }
  if (!bestaat(v.jaar ? +v.jaar : 2000, +v.maand, +v.dag)) return { veld: "dag", tekst: "datum" }
  if (v.jaar && (+v.jaar < 1900 || new Date(+v.jaar, +v.maand - 1, +v.dag) > new Date())) return { veld: "jaar", tekst: "geboortejaar" }
  return null
}

/** De leeftijd op de volgende verjaardag, of 0 als die niet bekend is. */
export function leeftijd(v: Verjaardag) {
  if (controleer(v) || !v.jaar) return 0
  const nu = new Date()
  let j = nu.getFullYear()
  if (new Date(j, +v.maand - 1, +v.dag) < new Date(j, nu.getMonth(), nu.getDate())) j++
  return Math.max(0, j - +v.jaar)
}

export const datum = (v: Verjaardag, maanden: string[]) => `${+v.dag} ${maanden[+v.maand - 1]}${v.jaar ? ` ${v.jaar}` : ""}`

/** Zoekt aan het begin van elk woord: "vr" vindt ook "de Vries". */
export function suggesties(bekend: string[], getypt: string) {
  const nu = netjes(getypt).toLowerCase(), gezien = new Set<string>()
  return bekend.filter((a) => {
    const klein = a.toLowerCase(), nieuw = !gezien.has(klein) && klein !== nu && ` ${klein}`.includes(` ${nu}`)
    gezien.add(klein)
    return nieuw
  }).slice(0, 4)
}
