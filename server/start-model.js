import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const virtualEnvPython = path.resolve(here, '..', '.venv', 'Scripts', 'python.exe');
const python = process.env.NOURISH_PYTHON || (process.platform === 'win32' && fs.existsSync(virtualEnvPython) ? virtualEnvPython : process.platform === 'win32' ? 'python' : 'python3');
const args = [path.join(here, 'model_service.py')];
const child = spawn(python, args, { stdio: 'inherit' });
child.on('error', (error) => {
  console.error(`Local food model did not start: ${error.message}`);
  console.error('Install Python 3, then install the packages in requirements.txt.');
});
child.on('exit', (code) => {
  if (code && code !== 0) console.error(`Local food model stopped with code ${code}. Check the Python setup instructions.`);
});
