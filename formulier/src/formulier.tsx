import * as React from "react"
import { XIcon } from "lucide-react"
import { flushSync } from "react-dom"
import { toast } from "sonner"

import { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompleteList } from "@/components/ui/autocomplete"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { FieldDescription, FieldError, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { stopFeest, vierFeest } from "@/feest"
import { cn } from "@/lib/utils"
import { controleer, datum, isLeeg, leeftijd, LEEG, MAANDEN, MAX, naam, schoon, suggesties, type Fout, type Veld, type Verjaardag } from "@/verjaardag"
import { LINK_COMPLEET, vergeetId, verstuur, VOORBEELD } from "@/verstuur"

const CONCEPT = "concept4"
const KLEUREN = ["bg-sun text-sun-text", "bg-mint text-mint-text", "bg-violet text-violet-text"]

// Concept bewaren, zodat een herlaadde pagina niets kwijtraakt.
function leesConcept(): { v: Verjaardag; lijst: Verjaardag[] } {
  try {
    const c = JSON.parse(sessionStorage.getItem(CONCEPT) ?? "")
    if (c?.v && Array.isArray(c.lijst)) return c
  } catch {}
  return { v: LEEG, lijst: [] }
}

/** Het kalenderblad naast het formulier, alleen zichtbaar op een breed scherm. */
function Kalenderblad({ v }: { v: Verjaardag }) {
  const nu = new Date(), maand = MAANDEN[(+v.maand || nu.getMonth() + 1) - 1]
  return (
    <div aria-hidden className="hidden place-items-center bg-muted p-6 md:grid">
      <div className="w-full max-w-68 overflow-hidden rounded-[20px] border bg-card pb-5 text-center [overflow-wrap:anywhere]">
        <p className="bg-violet p-2.5 font-medium text-violet-text first-letter:uppercase">{maand}</p>
        <p className="text-[68px] leading-[120px] font-semibold text-heading">{/^\d{1,2}$/.test(v.dag.trim()) ? +v.dag : nu.getDate()}</p>
        <p className="px-4 font-medium text-heading">{naam(v) || "Wie is er jarig?"}</p>
        <p>{leeftijd(v)}</p>
      </div>
    </div>
  )
}

/** Achternaam met een keuzelijst van namen die al zijn ingevuld. Handig voor een gezin. */
function Achternaam({ waarde, zet, bekend, ongeldig }: {
  waarde: string; zet: (t: string) => void; bekend: string[]; ongeldig: boolean
}) {
  const [open, setOpen] = React.useState(false)
  const namen = suggesties(bekend, waarde)
  // Bij een fout gaat de lijst dicht, anders valt hij over de melding.
  React.useEffect(() => { if (ongeldig) setOpen(false) }, [ongeldig])
  return (
    <Autocomplete items={namen} filter={null} value={waarde} open={open && namen.length > 0}
      onValueChange={(t, { reason }) => {
        if (reason === "escape-key") return // Escape sluit de lijst en laat de naam staan
        zet(t)
        if (reason !== "item-press") setOpen(true)
      }}
      onOpenChange={(o, { reason }) => { if (reason !== "input-clear") setOpen(o) }}>
      <AutocompleteInput id="achter" aria-required aria-label="Achternaam" placeholder="Achternaam" maxLength={34} autoComplete="off" autoCapitalize="off"
        aria-invalid={ongeldig || undefined} aria-describedby="fout-naam"
        onFocus={() => { if (!ongeldig) setOpen(true) }} onClick={() => setOpen(true)} onBlur={() => setOpen(false)} />
      <AutocompleteContent id="tip-achter">
        <AutocompleteList aria-label="Eerder ingevulde achternamen">
          {(a: string) => <AutocompleteItem key={a} value={a}>{a}</AutocompleteItem>}
        </AutocompleteList>
      </AutocompleteContent>
    </Autocomplete>
  )
}

function Bedankt({ alles, opnieuw }: { alles: Verjaardag[]; opnieuw: () => void }) {
  const taart = React.useRef<HTMLDivElement>(null), titel = React.useRef<HTMLHeadingElement>(null)
  React.useEffect(() => {
    scrollTo(0, 0)
    titel.current?.focus({ preventScroll: true })
    vierFeest(taart.current!)
    return stopFeest
  }, [])
  return (
    <section id="klaar" aria-labelledby="klaartitel" className="flex flex-col items-center justify-center px-6 pt-8 pb-12 text-center md:min-h-130 md:p-10">
      <div ref={taart} aria-hidden className="taart size-34" />
      <h1 ref={titel} id="klaartitel" tabIndex={-1} className="my-3 text-2xl/[30px] font-semibold tracking-[-.02em] text-heading outline-none md:text-[28px]/[34px]">Je bent een topper!</h1>
      <p id="klaartekst" className="mb-6 [overflow-wrap:anywhere]">
        {alles.length === 1 ? `Dank je wel, de verjaardag van ${naam(alles[0])} staat genoteerd!` : `Dank je wel, de ${alles.length} verjaardagen staan genoteerd!`}
      </p>
      <Button id="opnieuw" onClick={opnieuw}>Nog een verjaardag toevoegen</Button>
    </section>
  )
}

/** Zonder de code uit de gedeelde link kun je niets insturen. */
function LinkNietCompleet() {
  return (
    <main className="mx-auto flex w-full max-w-120 flex-1 flex-col justify-center px-4 pb-20">
      <Card id="geenlink" className="gap-2 px-6 py-7 text-center">
        <h1 className="text-2xl/[30px] font-semibold tracking-[-.02em] text-heading">Deze link is niet compleet</h1>
        <p>Vraag mij om de hele link, dan kun je je verjaardag invullen.</p>
      </Card>
    </main>
  )
}

export const Formulier = () => (LINK_COMPLEET ? <Invullen /> : <LinkNietCompleet />)

function Invullen() {
  const [start] = React.useState(leesConcept)
  const [v, setV] = React.useState(start.v)
  const [lijst, setLijst] = React.useState(start.lijst)
  const [verstuurd, setVerstuurd] = React.useState<Verjaardag[]>([])
  const [fout, setFout] = React.useState<Fout | null>(null)
  const [bezig, setBezig] = React.useState(false)
  const [klaar, setKlaar] = React.useState<Verjaardag[] | null>(null)
  const begin = React.useRef(Date.now()), controle = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => { try { sessionStorage.setItem(CONCEPT, JSON.stringify({ v, lijst })) } catch {} }, [v, lijst])

  // Meteen, binnen de tik zelf: anders opent de iPhone het toetsenbord niet.
  const focus = (id: string) => { flushSync(() => {}); document.getElementById(id)?.focus() }
  const zet = (veld: Veld, waarde: string) => { setFout(null); setV((o) => ({ ...o, [veld]: waarde })) }
  const meld = (f: Fout | null) => { setFout(f); if (f?.veld) focus(f.veld); return !!f }
  const mis = (...velden: Fout["veld"][]) => !!fout && velden.includes(fout.veld)
  const veld = (id: Exclude<Veld, "achter">) => ({
    id, value: v[id], "aria-required": id !== "jaar" || undefined, "aria-invalid": mis(id) || undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => zet(id, e.target.value),
  })

  function nog() {
    if (meld(controleer(v))) return
    if (lijst.length >= MAX - 1) return void meld({ veld: "", tekst: "Verstuur deze eerst. Daarna kun je er meer invullen." })
    toast.dismiss()
    setLijst([...lijst, schoon(v)])
    setV(LEEG)
    focus("voor")
  }

  function haalWeg(n: number) {
    const oud = lijst
    setLijst(lijst.filter((_, i) => i !== n))
    focus("voor")
    toast.dismiss()
    toast(`${naam(oud[n])} is weggehaald.`, { action: { label: "Zet terug", onClick: () => setLijst(oud) } })
  }

  async function stuur(e: React.FormEvent) {
    e.preventDefault()
    if (bezig) return
    const alles = [...lijst]
    if (!isLeeg(v) || !alles.length) {
      if (meld(controleer(v))) return
      alles.push(schoon(v))
    }
    setFout(null); setBezig(true); toast.dismiss()
    try {
      const r = await verstuur(alles, controle.current?.value ?? "", begin.current)
      if (r.ok) {
        vergeetId()
        setVerstuurd([...verstuurd, ...alles]); setLijst([]); setV(LEEG); setKlaar(alles)
      } else meld({ veld: "", tekst: r.fout || "Er ging iets mis. Probeer het later nog eens." })
    } catch {
      meld({ veld: "", tekst: "Versturen lukte niet. Controleer je internet en probeer het opnieuw." })
    }
    setBezig(false)
  }

  function opnieuw() {
    begin.current = Date.now()
    setKlaar(null)
    scrollTo(0, 0)
    focus("voor")
  }

  const oud = leeftijd(v)
  return (
    <main className={cn("mx-auto flex w-full max-w-238 flex-1 flex-col gap-6 px-4 pb-8 md:justify-center md:pt-6", klaar ? "justify-center" : "pt-[22px]")}>
      {VOORBEELD && <p id="proef" className="self-center rounded-md border px-3.5 py-2 text-sm">Dit is een voorbeeld. Er wordt niets verstuurd.</p>}

      <Card className="overflow-hidden p-0 md:rounded-3xl">
        <CardContent className="grid grid-cols-[minmax(0,1fr)] p-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          {klaar ? <Bedankt alles={klaar} opnieuw={opnieuw} /> : (
            <form id="form" noValidate onSubmit={stuur} className="px-6 py-7 md:p-10">
              <FieldGroup className="gap-6">
                <header className="grid gap-2">
                  <h1 className="text-2xl/[30px] font-semibold tracking-[-.02em] text-heading md:text-[28px]/[34px]">Zet je verjaardag in mijn agenda</h1>
                  <p>Robbert hier! Jouw verjaardag is te belangrijk om te vergeten. Vul die van jezelf in, van je gezinsleden of van iemand die we allebei kennen.</p>
                </header>

                {lijst.length > 0 && (
                  <ItemGroup id="lijst" aria-label="Al ingevuld" className="gap-3 rounded-lg bg-muted py-3 pr-1.5 pl-3.5">
                    {lijst.map((p, n) => (
                      <Item key={n} role="listitem" size="sm" className="gap-0 border-0">
                        <Avatar aria-hidden className="mr-3 size-11">
                          <AvatarFallback className={cn("text-base font-medium", KLEUREN[n % 3])}>{p.voor.replace(/^['’]/, "")[0].toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <ItemContent className="min-w-0 gap-0">
                          <ItemTitle>{naam(p)}</ItemTitle>
                          <ItemDescription>{[datum(p), leeftijd(p)].filter(Boolean).join(", ")}</ItemDescription>
                        </ItemContent>
                        <Button type="button" variant="ghost" size="icon" aria-label={`${naam(p)} weghalen`} onClick={() => haalWeg(n)}><XIcon className="size-5" /></Button>
                      </Item>
                    ))}
                  </ItemGroup>
                )}

                <FieldSet className="gap-2">
                  <FieldLegend variant="label">Wie is er jarig?</FieldLegend>
                  <div className="grid grid-cols-2 gap-2">
                    <Input {...veld("voor")} aria-label="Voornaam" placeholder="Voornaam" maxLength={25} autoComplete="off" autoCapitalize="words" aria-describedby="fout-naam" />
                    <Achternaam waarde={v.achter} zet={(t) => zet("achter", t)} ongeldig={mis("achter")}
                      bekend={[...verstuurd, ...lijst].map((p) => p.achter).reverse()} />
                  </div>
                  {mis("voor", "achter") && <FieldError id="fout-naam">{fout!.tekst}</FieldError>}
                </FieldSet>

                <FieldSet className="gap-2">
                  <FieldLegend variant="label">Geboortedatum</FieldLegend>
                  <div className="grid grid-cols-[72px_minmax(0,1fr)_84px] gap-2">
                    <Input {...veld("dag")} aria-label="Dag" placeholder="Dag" inputMode="numeric" maxLength={2} autoComplete="off" aria-describedby="fout-datum" />
                    <NativeSelect {...veld("maand")} aria-label="Maand" aria-describedby="fout-datum">
                      <NativeSelectOption value="">Maand</NativeSelectOption>
                      {MAANDEN.map((m, n) => <NativeSelectOption key={m} value={n + 1}>{m}</NativeSelectOption>)}
                    </NativeSelect>
                    <Input {...veld("jaar")} aria-label="Jaar" placeholder="Jaar" inputMode="numeric" maxLength={4} autoComplete="off" aria-describedby="fout-datum jaarhint" />
                  </div>
                  {mis("dag", "maand", "jaar")
                    ? <FieldError id="fout-datum">{fout!.tekst}</FieldError>
                    : <FieldDescription id="jaarhint">{oud ? `${naam(v)} ${oud}.` : "Weet je het jaar niet of zeg je het liever niet? Laat het dan leeg."}</FieldDescription>}
                </FieldSet>

                <Button id="nog" type="button" variant="outline" onClick={nog} disabled={bezig}>Nog een verjaardag toevoegen</Button>

                <div aria-hidden className="absolute -left-[9999px]"><label>Niet invullen <input ref={controle} id="controle" tabIndex={-1} autoComplete="off" /></label></div>
                {mis("") && <FieldError id="fout-algemeen">{fout!.tekst}</FieldError>}
                <Button id="stuur" type="submit" disabled={bezig}>{bezig ? "Versturen..." : "Versturen"}</Button>
              </FieldGroup>
            </form>
          )}
          <Kalenderblad v={klaar ? klaar[klaar.length - 1] : v} />
        </CardContent>
      </Card>

      <p className="mx-auto max-w-160 px-2 text-center text-muted-foreground">Alleen ik zie wat je invult. Ik bewaar het in mijn eigen Google-account en gebruik het alleen voor mijn agenda.</p>
    </main>
  )
}
