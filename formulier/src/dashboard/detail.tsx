import { InfoIcon } from "lucide-react"
import { useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { datum, groot, keer, leeftijd, over, twijfel } from "./datum"
import type { Actie, Dubbel, Nieuw, Opties } from "./google"

const KOP = { dubbel: "Staat waarschijnlijk al in je agenda", datum: "Zelfde naam, andere datum", dag: "Ook op deze dag in je agenda" }
const melding = "border-0 bg-muted text-base [&>svg]:size-5 has-[>svg]:grid-cols-[calc(var(--spacing)*5)_1fr]"

type Props = { p: Nieuw; sluit: () => void; kies: (p: Nieuw, actie: Actie, opties: Opties) => Promise<void> }

export function Detail({ p, sluit, kies }: Props) {
  const [naam, setNaam] = useState(p.naam)
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState("")
  const doe = async (actie: Actie, d?: Dubbel) => {
    setBezig(true); setFout("")
    try { await kies(p, actie, { naam, ...(d && { agenda: d.agenda, event: d.event }) }) }
    catch (e) { setFout((e as Error).message); setBezig(false) }
  }
  const samen = p.dubbelen.find((d) => d.soort === "dubbel" && d.samenvoegen)
  return (
    <Dialog open onOpenChange={(open) => !open && !bezig && sluit()}>
      <DialogContent
        // Op de telefoon schuift het venster van onderen in beeld, daarboven staat het in het midden.
        className="top-auto bottom-0 left-0 max-h-[92dvh] max-w-none translate-x-0 translate-y-0 gap-5 overflow-y-auto rounded-xl rounded-b-none border-x-0 border-b-0 bg-card p-5 pb-[calc(--spacing(5)+env(safe-area-inset-bottom))] shadow-none sm:top-[50%] sm:bottom-auto sm:left-[50%] sm:max-w-110 sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-b-xl sm:border sm:p-6"
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
      >
        <DialogHeader className="pr-10 text-left">
          <DialogTitle className="text-2xl leading-tight text-heading [overflow-wrap:anywhere]">{p.naam}</DialogTitle>
          <DialogDescription className="text-base">{groot(over(keer(p).dagen))} jarig</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 [&_dd]:text-right [&_dd]:font-medium [&_dd]:text-heading [&_dt]:text-muted-foreground">
          <dt>Geboren</dt><dd>{datum(p)}</dd>
          <dt>Leeftijd</dt><dd>{leeftijd(p) ? `Wordt ${leeftijd(p)}` : "Onbekend"}</dd>
        </dl>
        <div className="grid gap-2">
          <Label htmlFor="naam" className="text-base text-heading">Naam in je agenda</Label>
          <Input id="naam" value={naam} maxLength={60} autoComplete="off" disabled={bezig} onChange={(e) => setNaam(e.target.value)} />
        </div>
        {p.ookIngestuurd.map((n, i) => (
          <Alert key={i} role="note" className={melding}><InfoIcon /><AlertTitle className="text-heading">Ook ingestuurd</AlertTitle><AlertDescription className="text-base">{n}</AlertDescription></Alert>
        ))}
        {p.dubbelen.map((d) => (
          <Alert key={d.agenda + d.event} role="note" className={melding}>
            <InfoIcon />
            <AlertTitle className="line-clamp-none text-heading">{KOP[d.soort]}</AlertTitle>
            <AlertDescription className="text-base [overflow-wrap:anywhere]">
              <p className="text-foreground">{d.titel}, {d.datum}</p>
              <p>Agenda: {d.agendaNaam}</p>
              {d.samenvoegen && d !== samen && (
                <Button variant="link" className="px-0 text-ring underline" disabled={bezig} onClick={() => doe("samenvoegen", d)}>Hiermee samenvoegen</Button>
              )}
            </AlertDescription>
          </Alert>
        ))}
        {fout && <p role="alert" className="text-destructive">Dat lukte niet. {fout}</p>}
        <DialogFooter className="flex-col gap-3 sm:flex-col">
          {samen && <Button disabled={bezig} onClick={() => doe("samenvoegen", samen)}>Samenvoegen</Button>}
          <Button variant={samen ? "outline" : "default"} disabled={bezig} onClick={() => doe("toevoegen")}>{twijfel(p) ? "Toch toevoegen" : "Toevoegen"}</Button>
          <Button variant="ghost" disabled={bezig} onClick={() => doe("overslaan")}>Weigeren</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
