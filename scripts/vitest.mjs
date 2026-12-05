// Runs Vitest with a normalised working directory.
// On Windows, a lowercase drive letter in the cwd ("e:\project") makes Vitest load two copies of its
// runner, and every suite fails with "Cannot read properties of undefined (reading 'config')".
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
