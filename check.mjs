// Checks the contract by hand (`npm run check`): openapi.yaml reads, every $ref in it points at
// something that exists, and no two operations share an operationId. Run it before every commit.

import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

const openapi = parse(readFileSync(new URL('./openapi.yaml', import.meta.url), 'utf8'))

let failed = 0
const fail = (detail) => {
  failed++
  console.log(`FAIL openapi.yaml: ${detail}`)
}

if (!/^3\./.test(String(openapi.openapi))) fail(`openapi is ${openapi.openapi}, not 3.x`)
if (!openapi.paths || Object.keys(openapi.paths).length === 0) fail('no paths')

const resolve = (ref) =>
  ref
    .slice(2)
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((node, part) => (node == null ? undefined : node[part]), openapi)

const operationIds = new Map()
const walk = (node, where) => {
  if (Array.isArray(node)) return node.forEach((item, i) => walk(item, `${where}/${i}`))
  if (node === null || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      if (!value.startsWith('#/')) fail(`${where} refers outside the file: ${value}`)
      else if (resolve(value) === undefined) fail(`${where} refers to ${value}, which isn't there`)
    } else if (key === 'operationId' && typeof value === 'string') {
      if (operationIds.has(value)) fail(`operationId ${value} is used by ${operationIds.get(value)} and ${where}`)
      else operationIds.set(value, where)
    } else walk(value, `${where}/${key}`)
  }
}
walk(openapi, '#')

if (failed) {
  console.log(`${failed} failed`)
  process.exit(1)
}
console.log(`ok   openapi.yaml (${Object.keys(openapi.paths).length} paths, ${operationIds.size} operations)`)
