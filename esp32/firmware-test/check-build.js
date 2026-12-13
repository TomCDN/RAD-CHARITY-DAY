/*
 *  Controleert of de ESP32-firmware bouwt voor Arduino ESP32 core 2.x én 3.x.
 *
 *  De Arduino IDE gebruikt voor beide versies de C++17-standaard en een
 *  verschillende watchdog-API. Deze check compileert de sketch daarom twee
 *  keer, met een stub die de API van de betreffende core naboots.
 *
 *  Gebruik:
 *      node esp32/firmware-test/check-build.js
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

const COMPILER = process.env.CXX || 'g++';
const CORE_VERSIONS = [3, 2];
const FLAGS = [
  '-std=c++17',
  '-Wall',
  '-Wextra',
  '-Wpedantic',
  '-fsyntax-only',
  '-DARDUINO_ARCH_ESP32',
  `-I${path.join(here)}`,
  path.join(here, 'compile_firmware.cpp')
];

let failed = false;

for (const major of CORE_VERSIONS) {
  const args = [...FLAGS, `-DCORE_VERSION_MAJOR=${major}`];
  process.stdout.write(`Arduino ESP32 core ${major}.x ... `);

  const result = spawnSync(COMPILER, args, { encoding: 'utf8' });

  if (result.error) {
    process.stdout.write('GEFAALD\n');
    console.error(`  ${result.error.message}`);
    console.error('  Installeer een C++-compiler (bijv. MSYS2) of zet CXX in de omgeving.');
    failed = true;
    continue;
  }

  if (result.status !== 0) {
    process.stdout.write('GEFAALD\n');
    console.error(result.stdout || '');
    console.error(result.stderr || '');
    failed = true;
    continue;
  }

  const warnings = (result.stderr || '').trim();
  if (warnings) {
    process.stdout.write('WAARSCHUWINGEN\n');
    console.error(warnings);
    failed = true;
    continue;
  }

  process.stdout.write('OK\n');
}

process.exit(failed ? 1 : 0);
