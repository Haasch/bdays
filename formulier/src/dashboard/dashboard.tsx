import { CakeIcon, CheckIcon, ChevronRightIcon, InfoIcon } from "lucide-react"
import { Fragment, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { dagMaand, datum, groot, keer, over, twijfel, wordt } from "./datum"
import { Detail } from "./detail"
import { beslis, ongedaan, overzicht, type Actie, type Gegevens, type Jarige, type Nieuw, type Opties } from "./google"

const GEDAAN = { Toegevoegd: "Staat in je agenda", Samengevoegd: "Samengevoegd", Overgeslagen: "Geweigerd", "Niet meer in agenda": "Staat niet meer in je agenda" }
const meldFout = (e: Error, id?: string | number) => toast.error("Dat lukte niet", { id, description: e.message, duration: 10000 })
const KLEUR = ["bg-violet text-violet-text", "bg-sun text-sun-text", "bg-mint text-mint-text"]
const kaart = "gap-0 rounded-[20px] py-5 md:py-7"
const binnen = "px-5 md:px-7"
const titel = "text-xl leading-tight tracking-tight text-heading outline-none"

function Rondje({ naam, nummer }: { naam: string; nummer: number }) {
  return (
    <Avatar className="size-11" aria-hidden="true">
      <AvatarFallback className={"text-base font-medium " + KLEUR[nummer % 3]}>{(naam.match(/\p{L}/u) ?? ["?"])[0].toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

function Getallen({ nieuw, agenda }: Gegevens) {
  const eerst = agenda[0] && keer(agenda[0]).dagen
  const kaarten = [
    ["Te beoordelen", nieuw.length],
    ["Eerste verjaardag", eerst === undefined ? "Geen" : eerst < 2 ? groot(over(eerst)) : `${eerst} dagen`],
    ["Komende 30 dagen", agenda.filter((p) => keer(p).dagen <= 30).length],
    ["In je agenda", agenda.length],
  ]
  return (
    <div id="getallen" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-5">
      {kaarten.map(([naam, getal]) => (
        <Card key={naam} className="gap-0 rounded-[20px] py-4 lg:py-5">
          <CardHeader className="gap-1 px-4 lg:px-6">
            <CardDescription className="text-base leading-snug">{naam}</CardDescription>
            <CardTitle className="text-2xl leading-tight tracking-tight text-heading tabular-nums lg:text-[28px]">{getal}</CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  )
}

function Rij({ p, nummer, open, kies }: { p: Nieuw; nummer: number; open: () => void; kies: (p: Nieuw, actie: Actie, opties: Opties) => Promise<void> }) {
  const [bezig, setBezig] = useState(false)
  const voegToe = async () => {
    setBezig(true)
    try { await kies(p, "toevoegen", {}) } catch (e) { meldFout(e as Error); setBezig(false) }
  }
  return (
    <Item role="listitem" className="gap-3 rounded-none px-0 py-4">
      <button type="button" disabled={bezig} onClick={open} className="group/open flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring">
        <ItemMedia><Rondje naam={p.naam} nummer={nummer} /></ItemMedia>
        <ItemContent className="min-w-0 gap-0.5">
          <ItemTitle className="underline-offset-3 group-hover/open:underline">{p.naam}</ItemTitle>
          <ItemDescription>{datum(p)}{wordt(p)}</ItemDescription>
        </ItemContent>
        <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
      </button>
      <ItemActions className="w-full sm:w-auto">
        {twijfel(p)
          ? <Button variant="outline" className="w-full" aria-label={`Mogelijk dubbel, ${p.naam}`} onClick={open}>Mogelijk dubbel</Button>
          : <Button className="w-full" aria-label={`Toevoegen, ${p.naam}`} disabled={bezig} onClick={voegToe}>Toevoegen</Button>}
      </ItemActions>
    </Item>
  )
}

function Straks({ agenda }: { agenda: Jarige[] }) {
  const [alles, setAlles] = useState(false)
  return (
    <Card className={kaart}>
      <CardHeader className={binnen}><CardTitle role="heading" aria-level={2} className={titel}>Binnenkort jarig</CardTitle></CardHeader>
      <CardContent className={binnen}>
        <ItemGroup id="agenda" className="mt-2">
          {(alles ? agenda : agenda.slice(0, 5)).map((p, n) => {
            const { dagen } = keer(p)
            return (
              <Item key={`${p.naam} ${p.dag} ${p.maand} ${n}`} role="listitem" size="sm" className="px-0 py-2">
                <ItemMedia><Rondje naam={p.naam} nummer={n} /></ItemMedia>
                <ItemContent className="min-w-0 gap-0.5"><ItemTitle>{p.naam}</ItemTitle><ItemDescription>{dagMaand(p)}{wordt(p)}</ItemDescription></ItemContent>
                <ItemActions className="text-base whitespace-nowrap text-muted-foreground">
                  <span className="max-sm:sr-only">{over(dagen)}</span>
                  <span className="sm:hidden" aria-hidden="true">{dagen < 2 ? over(dagen) : `${dagen} d`}</span>
                </ItemActions>
              </Item>
            )
          })}
        </ItemGroup>
        {agenda.length > 5 && <Button variant="outline" className="mt-2 w-full" aria-expanded={alles} onClick={() => setAlles(!alles)}>{alles ? "Toon minder" : `Toon alle ${agenda.length}`}</Button>}
      </CardContent>
    </Card>
  )
}

const Laden = () => (
  <div aria-busy="true" aria-label="Laden" className="grid gap-4 lg:gap-5">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-5">{[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-22 rounded-[20px] bg-card" />)}</div>
    <div className="grid gap-4 lg:grid-cols-[11fr_7fr] lg:gap-5"><Skeleton className="h-72 rounded-[20px] bg-card" /><Skeleton className="h-72 rounded-[20px] bg-card" /></div>
  </div>
)

const sorteer = (d: Gegevens): Gegevens => ({ ...d, agenda: [...d.agenda].sort((a, b) => keer(a).dagen - keer(b).dagen || a.naam.localeCompare(b.naam)) })

export function Dashboard() {
  const [d, setD] = useState<Gegevens>()
  const [fout, setFout] = useState("")
  const [gekozen, setGekozen] = useState<Nieuw>()
  const kop = useRef<HTMLDivElement>(null)
  const laad = async () => setD(sorteer(await overzicht()))
  const begin = () => { setFout(""); laad().catch((e: Error) => setFout(e.message)) }
  useEffect(begin, [])

  const kies = async (p: Nieuw, actie: Actie, opties: Opties) => {
    toast.dismiss()
    const r = await beslis(p.id, actie, opties)
    setGekozen(undefined)
    setD((oud) => oud && sorteer({
      ...oud,
      nieuw: oud.nieuw.filter((x) => x.id !== p.id).map((x) => ({ ...x, ookIngestuurd: x.ookIngestuurd.filter((n) => n !== p.naam) })),
      agenda: r.status === "Toegevoegd" || r.status === "Samengevoegd"
        ? [...oud.agenda.filter((x) => !opties.event || x.event !== opties.event), { naam: r.naam, dag: p.dag, maand: p.maand, jaar: p.jaar }]
        : oud.agenda,
    }))
    requestAnimationFrame(() => kop.current?.focus({ preventScroll: true }))
    // De naam op een eigen regel, zodat de melding ook op een telefoon past.
    const naam = { description: r.naam, classNames: { content: "min-w-0", description: "truncate" } }
    if (!r.nu) { toast.info("Was al verwerkt", naam); return }
    toast.success(GEDAAN[r.status], {
      ...naam,
      duration: 10000,
      action: {
        label: "Ongedaan maken",
        onClick: () => {
          const id = toast.loading("Even geduld...")
          ongedaan(p.id, r.tekst).then(laad).then(() => toast.dismiss(id), (e: Error) => meldFout(e, id))
        },
      },
    })
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-5 pb-24 lg:px-8 lg:pt-8">
      <header className="flex items-center gap-2.5 font-medium text-heading">
        <span className="grid size-9 place-items-center rounded-[9px] bg-violet text-violet-text"><CakeIcon className="size-5" /></span>Verjaardagen
      </header>
      <main>
        <h1 className="my-4 text-[32px] leading-tight font-semibold tracking-tight text-heading lg:my-5 lg:text-[44px]">Overzicht</h1>
        {fout ? (
          <Card className={kaart}><Empty>
            <EmptyHeader><EmptyDescription role="alert" className="text-base text-foreground">Dat lukte niet. {fout}</EmptyDescription></EmptyHeader>
            <EmptyContent><Button onClick={begin}>Opnieuw proberen</Button></EmptyContent>
          </Empty></Card>
        ) : !d ? <Laden /> : (
          <div className="grid gap-4 lg:gap-5">
            {d.mislukt.length > 0 && <Alert role="note" className="rounded-xl text-base"><InfoIcon /><AlertDescription className="text-base">Deze agenda kon ik niet controleren: {d.mislukt.join(", ")}.</AlertDescription></Alert>}
            <Getallen {...d} />
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,11fr)_minmax(0,7fr)] lg:gap-5">
              {d.nieuw.length ? (
                <Card className={kaart + " pb-1 md:pb-3"}>
                  <CardHeader className={binnen}><CardTitle ref={kop} tabIndex={-1} role="heading" aria-level={2} className={titel}>Te beoordelen</CardTitle></CardHeader>
                  <CardContent className={binnen}>
                    <ItemGroup id="nieuw" className="mt-4">
                      {d.nieuw.map((p, n) => <Fragment key={p.id}><ItemSeparator /><Rij p={p} nummer={n} open={() => setGekozen(p)} kies={kies} /></Fragment>)}
                    </ItemGroup>
                  </CardContent>
                </Card>
              ) : (
                <Card className={kaart}><Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon" className="size-16 rounded-full bg-mint text-mint-text"><CheckIcon className="size-7" /></EmptyMedia>
                    <EmptyTitle ref={kop} tabIndex={-1} role="heading" aria-level={2} className={titel + " font-semibold"}>Je bent helemaal bij</EmptyTitle>
                    <EmptyDescription className="text-base">Nieuwe verjaardagen verschijnen hier.</EmptyDescription>
                  </EmptyHeader>
                </Empty></Card>
              )}
              {d.agenda.length > 0 && <Straks agenda={d.agenda} />}
            </div>
          </div>
        )}
      </main>
      {gekozen && <Detail key={gekozen.id} p={gekozen} sluit={() => setGekozen(undefined)} kies={kies} />}
    </div>
  )
}
