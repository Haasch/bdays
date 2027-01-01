// Test het gebouwde formulier in docs/ in een echte browser, met een nagebootst Google.
// BEELDEN=map bewaart schermafbeeldingen. CHROMIUM=pad kiest een eigen browser.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { after, before, describe, test } from "node:test"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const server = fileURLToPath(new URL("../../test/server.js", import.meta.url))
const BEELDEN = process.env.BEELDEN
let browser, poort = 8130
const kinderen = []

before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }) })
after(async () => { kinderen.forEach((k) => k.kill()); await browser?.close() })

async function open(opties) {
  const url = `http://localhost:${++poort}/`
  const kind = spawn(process.execPath, [server], { env: { ...process.env, POORT: poort }, stdio: ["ignore", "pipe", "inherit"] })
  kinderen.push(kind)
  await new Promise((ok) => kind.stdout.once("data", ok))
  const p = await browser.newPage({ locale: "nl-NL", ...opties }), fouten = []
  p.setDefaultTimeout(8000)
  p.on("pageerror", (e) => fouten.push(e.message))
  p.on("console", (m) => m.type() === "error" && fouten.push(m.text()))
  await p.goto(url)
  await p.evaluate(() => document.fonts.ready)
  const naam = async (voor, achter) => { await p.fill("#voor", voor); await p.fill("#achter", achter) }
  const vul = async (voor, achter, dag, maand, jaar = "") => {
    await naam(voor, achter); await p.fill("#dag", dag); await p.selectOption("#maand", maand); await p.fill("#jaar", jaar)
  }
  return {
    p, fouten, naam, vul, url,
    tekst: (s) => p.locator(s).innerText(),
    is: (s, t) => p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.trim() === t, [s, t]).catch(async () => assert.equal(await p.locator(s).allInnerTexts().then((x) => x[0]), t)),
    aantal: async (n) => { await p.waitForFunction((n) => document.querySelectorAll("#lijst [role=listitem]").length === n, n) },
    tips: async (verwacht) => {
      const lees = () => p.locator("#tip-achter [role=option]").allInnerTexts()
      for (let i = 0; i < 40; i++) { if (JSON.stringify(await lees()) === JSON.stringify(verwacht)) break; await p.waitForTimeout(25) }
      assert.deepEqual(await lees(), verwacht)
    },
    focus: async (id) => p.waitForFunction((id) => document.activeElement.id === id, id),
    mails: async () => (await p.request.get(url + "mails")).json(),
    beeld: (n, o) => BEELDEN && p.screenshot({ path: `${BEELDEN}/${n}.png`, ...o }),
  }
}
const telefoon = { viewport: { width: 390, height: 844 } }

// Tegelijk, elk met een eigen server en pagina.
describe("formulier", { concurrency: 3 }, () => {
test("invullen, weghalen, herladen, offline en versturen", async () => {
  const f = await open(telefoon), { p } = f
  await f.beeld("leeg", { fullPage: true })
  await f.is("#jaarhint", "Weet je het jaar niet of zeg je het liever niet? Laat het dan leeg.")
  assert.deepEqual(await p.locator("[aria-required=true]").evaluateAll((l) => l.map((n) => n.id)), ["voor", "achter", "dag", "maand"])
  await p.click("#stuur"); await f.is("#fout-naam", "Vul in wie er jarig is."); await f.focus("voor")
  await f.vul("Bram", "Terpstra", "31", "6"); await p.click("#nog")
  await f.is("#fout-datum", "Deze datum bestaat niet. Klopt de dag?"); await f.focus("dag")
  assert.equal(await p.locator("#jaarhint").count(), 0)
  await f.beeld("fout", { fullPage: true })
  await p.fill("#dag", "3"); await p.waitForSelector("#jaarhint"); await p.click("#nog"); await f.aantal(1); await f.focus("voor")
  await f.vul("Fenna", "Dijkhuis", "14", "3", "1991"); await p.click("#nog"); await f.aantal(2)
  await p.click('[aria-label="Bram Terpstra weghalen"]'); await f.aantal(1)
  await p.waitForTimeout(500); await f.beeld("weggehaald")
  await p.click("text=Zet terug"); await f.aantal(2)
  await f.vul("Noor", "Willemse", "22", "9", "2018")
  assert.match(await f.tekst("#jaarhint"), /^Noor Willemse wordt \d+\.$/)
  await p.reload(); await f.aantal(2); assert.equal(await p.inputValue("#achter"), "Willemse"); assert.equal(await p.inputValue("#maand"), "9")

  await p.route("**/exec", (r) => r.abort()); await p.click("#stuur")
  await f.is("#fout-algemeen", "Versturen lukte niet. Controleer je internet en probeer het opnieuw.")
  await p.unroute("**/exec"); f.fouten.length = 0
  await f.beeld("ingevuld", { fullPage: true })
  await p.click("#stuur"); await f.is("#klaartekst", "Dank je wel, de 3 verjaardagen staan genoteerd!"); await f.focus("klaartitel")
  if (BEELDEN) { await p.waitForTimeout(3100); await f.beeld("bedankt") }
  const mails = await f.mails()
  assert.equal(mails.length, 1)
  assert.match(mails[0].body, /Bram Terpstra, 3 juni\nFenna Dijkhuis, 14 maart 1991\nNoor Willemse, 22 september 2018/)

  await p.click("#opnieuw"); await f.focus("voor")
  await f.vul("Tess", "Hofman", "9", "1", "1987"); await p.click("#stuur")
  await f.is("#klaartekst", "Dank je wel, de verjaardag van Tess Hofman staat genoteerd!")
  assert.equal((await f.mails()).length, 2)
  assert.deepEqual(f.fouten, [])
})

test("achternaam is verplicht", async () => {
  const f = await open(telefoon), { p } = f
  for (const [voor, achter, melding] of [
    ["Romee", "", "Vul ook de achternaam in, dan weet ik wie het is."], ["Romee", "J.", "Vul ook de achternaam in, dan weet ik wie het is."],
    ["Romee", "<b>", "Gebruik voor de naam alleen letters."], ["R2", "Smit", "Gebruik voor de naam alleen letters."],
  ]) {
    await f.vul(voor, achter, "1", "2"); await p.click("#nog"); await f.is("#fout-naam", melding)
  }
  let n = 0
  for (const [voor, achter] of [["Jan", "de Vries"], ["Kim", "O'Neill"], ["Kim", "'t Hart"], ["Li", "Wu"], ["Zoë", "Ünal"]]) {
    await f.vul(voor, achter, "1", "2"); await p.click("#nog"); await f.aantal(++n)
  }
  assert.deepEqual(f.fouten, [])
})

test("keuzelijst met eerdere achternamen", async () => {
  const f = await open(telefoon), { p } = f
  const alle = ["Vos", "van den Berg", "De Vries"]
  await p.click("#achter"); await f.tips([])
  let n = 0
  for (const [voor, achter] of [["Matthijs", "de Vries"], ["Tess", "De Vries"], ["Kim", "van den Berg"], ["Sam", "Vos"]]) {
    await f.vul(voor, achter, "1", "2"); await p.click("#nog"); await f.aantal(++n)
  }
  await p.fill("#voor", "Romee"); await f.tips([])
  await p.click("#achter"); await f.tips(alle); await f.beeld("keuze", {})
  await p.keyboard.type("v"); await f.tips(alle)
  await p.keyboard.type("r"); await f.tips(["De Vries"]); await f.beeld("keuze-vr", {})
  await p.keyboard.type("x"); await f.tips([])
  await p.fill("#achter", ""); await f.tips(alle)
  const vak = await p.locator("#tip-achter [role=option]").first().boundingBox()
  assert.ok(vak.height >= 44)
  await p.locator("#tip-achter [role=option]").nth(2).click()
  assert.equal(await p.inputValue("#achter"), "De Vries"); await f.tips([]); await f.focus("achter")
  await p.mouse.move(5, 5)
  await p.fill("#achter", ""); await f.tips(alle)
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter")
  assert.equal(await p.inputValue("#achter"), "van den Berg"); assert.equal(await p.locator("#fout-naam").count(), 0)
  await p.fill("#achter", ""); await f.tips(alle); await p.keyboard.press("Escape"); await f.tips([])
  await p.click("#nog"); await f.is("#fout-naam", "Vul ook de achternaam in, dan weet ik wie het is."); await f.focus("achter"); await f.tips([])
  await p.click("#achter"); await f.tips(alle)
  await p.keyboard.press("Tab"); await f.tips([]); await f.focus("dag")
  await p.keyboard.press("Shift+Tab"); await f.focus("achter")
  await p.fill("#achter", "Smit"); await p.keyboard.press("Escape"); await p.keyboard.press("Escape"); assert.equal(await p.inputValue("#achter"), "Smit")
  await p.fill("#achter", ""); await f.tips(alle)
  await p.mouse.click(195, 120); await f.tips([])
  assert.equal(await p.inputValue("#achter"), "")
  assert.deepEqual(f.fouten, [])
})

test("met een linkcode aan werkt alleen de volledige link", async () => {
  const f = await open(telefoon), { p } = f
  await p.request.get(f.url + "zetcode?Slinger")
  await f.vul("Noor", "Vos", "1", "2"); await p.click("#stuur")
  await f.is("#fout-algemeen", "Deze link werkt niet meer. Vraag mij om de nieuwe link.")
  assert.equal((await f.mails()).length, 0)
  await p.goto(f.url + "#slinger"); await p.waitForFunction(() => document.querySelector("#voor")?.value === "Noor")
  await p.click("#stuur"); await p.waitForSelector("#klaar")
  assert.equal((await f.mails()).length, 1)
  assert.match(await p.locator("meta[name=robots]").getAttribute("content"), /noindex/)
  assert.deepEqual(f.fouten, [])
})

test("Engels: taal van het apparaat, wisselen, link en keuze onthouden", async () => {
  const f = await open({ ...telefoon, locale: "en-GB" }), { p } = f
  const taal = () => p.evaluate(() => [document.documentElement.lang, document.title])
  assert.deepEqual(await taal(), ["en", "Robbert's birthday calendar"])
  await f.is("h1", "Put your birthday in my calendar"); await f.beeld("en-leeg", { fullPage: true })
  // Alles wat iemand invulde en de melding blijven staan bij het wisselen.
  await f.vul("Bram", "Terpstra", "31", "6"); await p.click("#nog"); await f.is("#fout-datum", "This date doesn't exist. Is the day right?")
  await p.click("#taal >> text=NL"); await f.is("#fout-datum", "Deze datum bestaat niet. Klopt de dag?")
  assert.deepEqual(await taal(), ["nl", "Robberts verjaardagskalender"]); assert.equal(await p.inputValue("#voor"), "Bram")
  await p.click("#taal >> text=NL"); await f.is("h1", "Zet je verjaardag in mijn agenda")
  await p.reload(); await f.is("h1", "Zet je verjaardag in mijn agenda")
  await p.goto(f.url + "?lang=en"); await f.is("h1", "Put your birthday in my calendar")
  await p.click("#taal >> text=NL"); await p.reload(); await f.is("h1", "Zet je verjaardag in mijn agenda")
  await p.click("#taal >> text=EN")
  await f.vul("Fenna", "Dijkhuis", "14", "3", "1991"); assert.match(await f.tekst("#jaarhint"), /^Fenna Dijkhuis turns \d+\.$/)
  await p.click("#nog"); await f.aantal(1); assert.match(await f.tekst("#lijst"), /14 March 1991, turns \d+/)
  await p.click('[aria-label="Remove Fenna Dijkhuis"]'); await p.click("text=Undo"); await f.aantal(1)
  await f.vul("Noor", "Vos", "1", "2"); await f.beeld("en-ingevuld", { fullPage: true })
  await p.request.get(f.url + "zetcode?Slinger"); await p.click("#stuur")
  await f.is("#fout-algemeen", "This link no longer works. Ask me for the new one.")
  await p.request.get(f.url + "zetcode?"); await p.click("#stuur")
  await f.is("#klaartekst", "Thank you, I've noted down 2 birthdays!")
  await p.click("#taal >> text=NL"); await f.is("#klaartekst", "Dank je wel, de 2 verjaardagen staan genoteerd!")
  // De mail aan Robbert blijft Nederlands.
  assert.match((await f.mails())[0].body, /Fenna Dijkhuis, 14 maart 1991/)
  assert.deepEqual(f.fouten, [])
})

test("nacht, breed scherm", async () => {
  const f = await open({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" }), { p } = f
  await f.vul("Noor", "Willemse", "22", "9", "2018"); await f.beeld("nacht")
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(14, 14, 17)")
  if (BEELDEN) { await p.click("#stuur"); await p.waitForSelector("#klaar"); await p.waitForTimeout(3200); await f.beeld("nacht-bedankt") }
  assert.deepEqual(f.fouten, [])
})

test("klein scherm zonder beweging", async () => {
  const f = await open({ viewport: { width: 320, height: 640 }, reducedMotion: "reduce", colorScheme: "dark" }), { p } = f
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320)
  await f.vul("Noor", "Smit", "1", "1"); await p.click("#stuur"); await p.waitForSelector("#klaar")
  assert.equal(await p.evaluate(() => document.querySelector("#klaar").getAnimations({ subtree: true }).length), 0)
  await f.beeld("klein-bedankt")
  assert.deepEqual(f.fouten, [])
})
})
