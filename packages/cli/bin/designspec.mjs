#!/usr/bin/env node

import process from 'node:process'
import { main } from '../dist/cli.mjs'

main(process.argv).then((code) => {
  process.exit(code)
}).catch((err) => {
  process.stderr.write(`${err.stack ?? err.message ?? String(err)}\n`)
  process.exit(1)
})
