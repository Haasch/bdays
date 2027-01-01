// De functies in Code.gs, bereikbaar via google.script.run. Google regelt de login.
export type Dubbel = { soort: "dubbel" | "datum" | "dag"; titel: string; datum: string; agendaNaam: string; agenda: string; event: string; samenvoegen: boolean }
export type Jarige = { naam: string; dag: number; maand: number; jaar: number | ""; event?: string }
export type Nieuw = Jarige & { id: string; dubbelen: Dubbel[]; ookIngestuurd: string[] }
export type Gegevens = { mislukt: string[]; nieuw: Nieuw[]; agenda: Jarige[] }
export type Actie = "toevoegen" | "samenvoegen" | "overslaan"
export type Opties = { naam?: string; agenda?: string; event?: string }
export type Uitslag = { naam: string; status: "Toegevoegd" | "Samengevoegd" | "Overgeslagen" | "Niet meer in agenda"; nu: boolean; tekst: boolean }

type Run = { withSuccessHandler(f: (x: unknown) => void): Run; withFailureHandler(f: (e?: { message?: string }) => void): Run } & Record<string, (...a: unknown[]) => void>
declare const google: { script: { run: Run } }

const roep = <T,>(functie: string, ...argumenten: unknown[]) => new Promise<T>((goed, mis) => {
  google.script.run
    .withSuccessHandler((x) => goed(x as T))
    .withFailureHandler((e) => mis(new Error("Dat lukte niet. " + (e?.message || "Controleer je internet en probeer het opnieuw."))))
    [functie](...argumenten)
})

export const overzicht = () => roep<Gegevens>("overzicht")
export const beslis = (id: string, actie: Actie, opties: Opties) => roep<Uitslag>("beslis", id, actie, opties)
export const ongedaan = (id: string, tekst: boolean) => roep<void>("ongedaan", id, tekst)
