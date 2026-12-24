#!/usr/bin/env node
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const target of ['dist', '.ssr']) {
  rmSync(path.join(root, target), { recursive: true, force: true });
}
