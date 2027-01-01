// Test het gebouwde dashboard (apps-script/Dashboard.html) in een echte browser, met een nagebootst Google.
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const server = fileURLToPath(new URL("../../test/server.js", import.meta.url)), url = "http://localhost:8190"
let browser, kind
before(async () => {
  kind = spawn(process.execPath, [server], { env: { ...process.env, POORT: 8190 }, stdio: ["ignore", "pipe", "inherit"] })
  await new Promise((ok) => kind.stdout.once("data", ok))
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
})
after(async () => { kind?.kill(); await browser?.close() })

test("toevoegen, ongedaan maken, samenvoegen, weigeren en fouten", async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } }), fouten = []
  p.setDefaultTimeout(8000)
  p.on("pageerror", (e) => fouten.push(e.message))
  await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
  const verjaardagen = [["Fenna Dijkhuis", 9, 5, 1991], ["Jan de Vries", 14, 3, 1985], ["Noor Willemse", 22, 9, 2018]]
    .map(([naam, dag, maand, jaar]) => ({ naam, dag, maand, jaar }))
  await p.request.post(url + "/exec", { data: JSON.stringify({ id: randomUUID(), duur: 9000, website: "", verjaardagen }) })
  const agenda = async () => (await p.request.get(url + "/agenda")).json()
  const wacht = (n) => p.waitForFunction((n) => document.querySelectorAll("#nieuw [data-slot=item]").length === n && !document.querySelector("[aria-busy]"), n)
  const melding = (kop, tekst) => p.waitForFunction(([k, t]) => [...document.querySelectorAll("[data-sonner-toast] [data-content]")].some((n) => n.querySelector("[data-title]").textContent === k && n.querySelector("[data-description]").textContent === t), [kop, tekst])
  const rij = (naam) => p.locator("#nieuw [data-slot=item]", { hasText: naam })

  await p.goto(url + "/exec"); await wacht(3)
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
  assert.deepEqual(await p.locator("#nieuw [data-slot=button]").allInnerTexts(), ["Toevoegen", "Mogelijk dubbel", "Toevoegen"])
  assert.deepEqual(await p.locator("#getallen [data-slot=card-title]").allInnerTexts().then((x) => [x[0], x[3]]), ["3", "2"])

  await rij("Fenna").getByText("Toevoegen").click(); await wacht(2)
  await melding("Staat in je agenda", "Fenna Dijkhuis")
  assert.equal((await agenda()).test.events[0].summary, "Fenna Dijkhuis is jarig")
  await p.click("text=Ongedaan maken"); await wacht(3)
  assert.equal((await agenda()).test.events.length, 0)

  await rij("Jan").getByText("Mogelijk dubbel").click()
  assert.match(await p.innerText("[role=dialog]"), /Staat waarschijnlijk al in je agenda\s+Verjaardag Jan, 14 maart/)
  await p.click("[data-slot=dialog-footer] button >> nth=0"); await wacht(2); await melding("Samengevoegd", "Jan de Vries")
  assert.match((await agenda()).primary.events.find((e) => e.id === "a").description, /Geboren op 14 maart 1985/)

  await rij("Noor").locator("button").first().click()
  await p.fill("#naam", "<b>Noor"); await p.click("[data-slot=dialog-footer] button >> nth=0")
  await p.waitForFunction(() => /alleen letters/.test(document.querySelector("[role=dialog] [role=alert]")?.textContent))
  await p.click("text=Weigeren"); await wacht(1); await melding("Geweigerd", "Noor Willemse")

  await p.route("**/roep/*", (r) => r.abort())
  await rij("Fenna").getByText("Toevoegen").click()
  await melding("Dat lukte niet", "Controleer je internet en probeer het opnieuw.")
  await p.unroute("**/roep/*")
  await rij("Fenna").locator("button").first().click(); await p.fill("#naam", "Fen"); await p.click("[data-slot=dialog-footer] button >> nth=0")
  await p.waitForSelector("text=Je bent helemaal bij")
  assert.ok((await agenda()).test.events.some((e) => e.summary === "Fen is jarig"))
  await p.reload(); await p.waitForSelector("text=Je bent helemaal bij")
  assert.match(await p.innerText("#agenda"), /Fen\s+9 mei, wordt \d+/)
  assert.deepEqual(fouten, [])
})
