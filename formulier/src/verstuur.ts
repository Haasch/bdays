import { naam, type Verjaardag } from "@/verjaardag"

declare global { interface Window { VERJAARDAGEN_URL?: string } }
const URL_ = window.VERJAARDAGEN_URL ?? ""
export const VOORBEELD = !URL_

// De geheime code staat achter het # in de gedeelde link. Dat deel gaat niet mee naar GitHub.
const code = location.hash.slice(1)
export const LINK_COMPLEET = VOORBEELD || !!code
addEventListener("hashchange", () => location.reload())

let vorige = { inhoud: "", id: "" }

export async function verstuur(alles: Verjaardag[], website: string, begin: number): Promise<{ ok: boolean; fout?: string }> {
  // Zelfde inhoud houdt hetzelfde id: opnieuw versturen geeft dan geen dubbele.
  const inhoud = JSON.stringify(alles)
  if (inhoud !== vorige.inhoud) vorige = { inhoud, id: crypto.randomUUID() }
  // De server weigert alles onder 2 seconden als bot. Een snelle bezoeker wacht dus even.
  await new Promise((ok) => setTimeout(ok, Math.max(0, begin + 2100 - Date.now())))
  if (VOORBEELD) return new Promise((ok) => setTimeout(ok, 500, { ok: true }))
  // text/plain voorkomt een CORS-preflight, die Apps Script niet beantwoordt.
  const r = await fetch(URL_, {
    method: "POST", credentials: "omit", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      id: vorige.id, code, website, duur: Date.now() - begin,
      verjaardagen: alles.map((v) => ({ naam: naam(v), dag: v.dag, maand: v.maand, jaar: v.jaar })),
    }),
  })
  return r.json()
}
export const vergeetId = () => { vorige = { inhoud: "", id: "" } }
