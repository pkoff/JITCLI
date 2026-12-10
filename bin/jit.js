#!/usr/bin/env node
import { main } from '../src/main.js';

main(process.argv.slice(2)).catch((err) => {
  console.error(err && err.message ? err.message : err);
  process.exit(1);
});
