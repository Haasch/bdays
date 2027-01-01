// Alle teksten van het formulier. Een nieuwe tekst hoort in beide talen.
const nl = {
  paginatitel: "Robberts verjaardagskalender",
  taal: "Taal",
  voorbeeld: "Dit is een voorbeeld. Er wordt niets verstuurd.",
  titel: "Zet je verjaardag in mijn agenda",
  intro: "Robbert hier! Jouw verjaardag is te belangrijk om te vergeten. Vul die van jezelf in, van je gezinsleden of van iemand die we allebei kennen.",
  wie: "Wie is er jarig?",
  voornaam: "Voornaam",
  achternaam: "Achternaam",
  eerdere: "Eerder ingevulde achternamen",
  geboortedatum: "Geboortedatum",
  dag: "Dag",
  maand: "Maand",
  jaar: "Jaar",
  maanden: ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"],
  jaarhint: "Weet je het jaar niet of zeg je het liever niet? Laat het dan leeg.",
  wordt: (n: number) => `wordt ${n}`,
  nog: "Nog een verjaardag toevoegen",
  ingevuld: "Al ingevuld",
  weghalen: (wie: string) => `${wie} weghalen`,
  weggehaald: (wie: string) => `${wie} is weggehaald.`,
  zetTerug: "Zet terug",
  nietInvullen: "Niet invullen",
  versturen: "Versturen",
  bezig: "Versturen...",
  topper: "Je bent een topper!",
  klaarEen: (wie: string) => `Dank je wel, de verjaardag van ${wie} staat genoteerd!`,
  klaarMeer: (n: number) => `Dank je wel, de ${n} verjaardagen staan genoteerd!`,
  privacy: "Alleen ik zie wat je invult. Ik bewaar het in mijn eigen Google-account en gebruik het alleen voor mijn agenda.",
  fout: {
    wie: "Vul in wie er jarig is.",
    letters: "Gebruik voor de naam alleen letters.",
    achternaam: "Vul ook de achternaam in, dan weet ik wie het is.",
    dag: "Vul de dag in, bijvoorbeeld 14.",
    maand: "Kies een maand.",
    jaar: "Schrijf het jaar met vier cijfers, bijvoorbeeld 1985.",
    datum: "Deze datum bestaat niet. Klopt de dag?",
    geboortejaar: "Dit geboortejaar klopt niet.",
    vol: "Verstuur deze eerst. Daarna kun je er meer invullen.",
    internet: "Versturen lukte niet. Controleer je internet en probeer het opnieuw.",
  },
  server: (fout: string) => fout || "Er ging iets mis. Probeer het later nog eens.",
}
export type Teksten = typeof nl

const en: Teksten = {
  paginatitel: "Robbert's birthday calendar",
  taal: "Language",
  voorbeeld: "This is an example. Nothing will be sent.",
  titel: "Put your birthday in my calendar",
  intro: "Robbert here! Your birthday is too important to forget. Add your own, a family member's or that of someone we both know.",
  wie: "Whose birthday is it?",
  voornaam: "First name",
  achternaam: "Last name",
  eerdere: "Last names you entered before",
  geboortedatum: "Date of birth",
  dag: "Day",
  maand: "Month",
  jaar: "Year",
  maanden: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  jaarhint: "Don't know the year or would you rather not say? Just leave it empty.",
  wordt: (n) => `turns ${n}`,
  nog: "Add another birthday",
  ingevuld: "Already added",
  weghalen: (wie) => `Remove ${wie}`,
  weggehaald: (wie) => `${wie} has been removed.`,
  zetTerug: "Undo",
  nietInvullen: "Leave this empty",
  versturen: "Send",
  bezig: "Sending...",
  topper: "You're awesome!",
  klaarEen: (wie) => `Thank you, I've noted down the birthday of ${wie}!`,
  klaarMeer: (n) => `Thank you, I've noted down ${n} birthdays!`,
  privacy: "Only I can see what you fill in. I keep it in my own Google account and only use it for my calendar.",
  fout: {
    wie: "Fill in whose birthday it is.",
    letters: "Use only letters for the name.",
    achternaam: "Add the last name too, so I know who it is.",
    dag: "Fill in the day, for example 14.",
    maand: "Choose a month.",
    jaar: "Write the year in four digits, for example 1985.",
    datum: "This date doesn't exist. Is the day right?",
    geboortejaar: "This year of birth isn't right.",
    vol: "Send these first. Then you can add more.",
    internet: "Sending didn't work. Check your internet connection and try again.",
  },
  // Het script van Google antwoordt altijd in het Nederlands.
  server: (fout) =>
    /link werkt niet/.test(fout) ? "This link no longer works. Ask me for the new one."
    : /over een uur/.test(fout) ? "It's a bit busy right now. Try again in an hour."
    : /morgen/.test(fout) ? "It's very busy today. Try again tomorrow."
    : "Something went wrong. Try again later.",
}

export const TEKSTEN = { nl, en }
export type Taal = keyof typeof TEKSTEN
const isTaal = (t: unknown): t is Taal => t === "nl" || t === "en"

/** Eerst de link (?lang=en), dan een eerdere keuze, dan de taal van het apparaat. */
export function beginTaal(): Taal {
  const link = new URLSearchParams(location.search).get("lang")
  if (isTaal(link)) return link
  try { const t = localStorage.getItem("taal"); if (isTaal(t)) return t } catch {}
  return navigator.languages.some((t) => /^nl\b/i.test(t)) ? "nl" : "en"
}

export function bewaarTaal(t: Taal) {
  try { localStorage.setItem("taal", t) } catch {}
  // Anders wint de taal uit de link na herladen van deze keuze.
  const u = new URL(location.href)
  if (u.searchParams.has("lang")) { u.searchParams.delete("lang"); history.replaceState(null, "", u) }
}
