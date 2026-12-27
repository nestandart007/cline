import { describe, expect, it } from "vitest"
import en from "../locales/en/common.json"
import ru from "../locales/ru/common.json"

type Nested = { [key: string]: Nested | string }

function flatten(obj: Nested, prefix = ""): Map<string, string> {
	const out = new Map<string, string>()
	for (const [key, value] of Object.entries(obj)) {
		const path = prefix ? `${prefix}.${key}` : key
		if (typeof value === "string") {
			out.set(path, value)
		} else {
			for (const [k, v] of flatten(value, path)) {
				out.set(k, v)
			}
		}
	}
	return out
}

function interpolationVars(value: string): string[] {
	return [...value.matchAll(/\{\{\s*([\w]+)\s*\}\}/g)].map((match) => match[1]).sort()
}

const enFlat = flatten(en as Nested)
const ruFlat = flatten(ru as Nested)

describe("locale dictionaries parity", () => {
	it("has every en key present in ru", () => {
		const missing = [...enFlat.keys()].filter((key) => !ruFlat.has(key))
		expect(missing).toEqual([])
	})

	it("only adds _few/_many plural forms to ru that mirror an en _one key", () => {
		const extra = [...ruFlat.keys()].filter((key) => !enFlat.has(key))
		const illegal = extra.filter((key) => {
			const base = key.replace(/_(few|many)$/, "")
			return !enFlat.has(`${base}_one`)
		})
		expect(illegal).toEqual([])
	})

	// Empty strings that are intentional: the sentence subject is rendered via
	// a link/marker, or Russian grammar does not require an article.
	const intentionalEmptyKeys = new Set([
		"marketplace.pluginsDescriptionStart", // subject rendered via VSCodeLink
		"mcp.configureServers.introStart", // "The " has no Russian equivalent
	])

	it("has no unexpected empty values in either dictionary", () => {
		const emptyEn = [...enFlat.entries()]
			.filter(([key, value]) => value.trim() === "" && !intentionalEmptyKeys.has(key))
			.map(([key]) => key)
		const emptyRu = [...ruFlat.entries()]
			.filter(([key, value]) => value.trim() === "" && !intentionalEmptyKeys.has(key))
			.map(([key]) => key)
		expect(emptyEn).toEqual([])
		expect(emptyRu).toEqual([])
	})

	it("keeps interpolation variables identical between en and ru", () => {
		const mismatched: string[] = []
		for (const [key, enValue] of enFlat) {
			const ruValue = ruFlat.get(key)
			if (ruValue === undefined) {
				continue
			}
			const enVars = interpolationVars(enValue)
			const ruVars = interpolationVars(ruValue)
			if (JSON.stringify(enVars) !== JSON.stringify(ruVars)) {
				mismatched.push(`${key}: en=${JSON.stringify(enVars)} ru=${JSON.stringify(ruVars)}`)
			}
		}
		expect(mismatched).toEqual([])
	})

	it("provides all four Russian plural categories for plural keys", () => {
		const bases = new Set<string>()
		for (const key of ruFlat.keys()) {
			const match = key.match(/^(.+)_(one|few|many|other)$/)
			if (match) {
				bases.add(match[1])
			}
		}
		const incomplete: string[] = []
		for (const base of bases) {
			for (const category of ["one", "few", "many", "other"]) {
				if (!ruFlat.has(`${base}_${category}`)) {
					incomplete.push(`${base}_${category}`)
				}
			}
		}
		expect(incomplete).toEqual([])
	})
})
