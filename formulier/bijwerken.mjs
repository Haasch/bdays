// Werkt pakketten bij binnen hun hoofdversie en schrijft in bericht.md wat er veranderde.
// Neemt alleen versies die minstens 7 dagen oud zijn: foute of gehackte versies zijn dan meestal al weg.
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, readFileSync, writeFileSync } from "node:fs"

const { dependencies, devDependencies } = JSON.parse(readFileSync("package.json", "utf8"))
const namen = Object.keys({ ...dependencies, ...devDependencies }).sort()
const lees = () => readFileSync("package-lock.json", "utf8")
const versies = (slot) => Object.fromEntries(namen.map((n) => [n, JSON.parse(slot).packages[`node_modules/${n}`].version]))

const voor = lees()
const dag = new Date(Date.now() - 7 * 864e5).toISOString()
execFileSync("npm", ["update", "--save", "--ignore-scripts", "--no-audit", "--no-fund", `--before=${dag}`], { stdio: "inherit" })
const na = lees(), oud = versies(voor), nieuw = versies(na)

// npm outdated eindigt met code 1 als er iets te melden is.
const nieuwer = JSON.parse(spawnSync("npm", ["outdated", "--json", `--before=${dag}`], { encoding: "utf8" }).stdout || "{}")
const groot = namen.filter((n) => nieuwer[n] && nieuwer[n].latest.split(".")[0] !== nieuw[n].split(".")[0])

const regels = namen.filter((n) => oud[n] !== nieuw[n]).map((n) => `- ${n}: ${oud[n]} naar ${nieuw[n]}`)
let tekst = regels.length ? `Bijgewerkt:\n${regels.join("\n")}\n` : "Alleen onderliggende pakketten zijn bijgewerkt.\n"
if (groot.length) {
  tekst += `\nEr is ook een nieuwe hoofdversie. Die gaat niet vanzelf, omdat er dan iets kan breken. Vraag Claude om dit te doen:\n` +
    groot.map((n) => `- ${n}: ${nieuw[n]} naar ${nieuwer[n].latest}`).join("\n") + "\n"
}
writeFileSync("bericht.md", tekst)
console.log(tekst)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `veranderd=${voor === na ? "nee" : "ja"}\n`)
