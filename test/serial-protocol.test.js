import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyLine, isBootloaderNoise, normalizeLine } from '../backend/serial-protocol.js';

test('herkent BUTTON_PRESS exact', () => {
  assert.equal(classifyLine('BUTTON_PRESS').type, 'button_press');
  assert.equal(classifyLine('  BUTTON_PRESS  \r\n').type, 'button_press');
});

test('herkent protocol-hartslag', () => {
  assert.equal(classifyLine('HELLO').type, 'protocol');
  assert.equal(classifyLine('HEARTBEAT').type, 'protocol');
});

test('vreemde firmware telt niet als knop', () => {
  const result = classifyLine('DEBUG | 23:46:41 [NimbleBluetooth] heartbeat');
  assert.equal(result.type, 'foreign');
  assert.notEqual(result.type, 'button_press');
});

test('streep met protocol-achtige inhoud blijft vreemd', () => {
  assert.equal(classifyLine('BUTTON_PRESSED').type, 'foreign');
  assert.equal(classifyLine('hello').type, 'foreign');
  assert.equal(classifyLine('prefix BUTTON_PRESS').type, 'foreign');
});

test('verwijdert ANSI-kleurcodes uit debugregels', () => {
  const raw = '\u001b[34mDEBUG \u001b[0m| 23:46:41 [Power] Battery: usbPower=1';
  const result = classifyLine(raw);
  assert.equal(result.type, 'foreign');
  assert.equal(result.text, 'DEBUG | 23:46:41 [Power] Battery: usbPower=1');
});

test('negeert lege regels', () => {
  assert.equal(classifyLine('').type, 'empty');
  assert.equal(classifyLine('\r\n').type, 'empty');
  assert.equal(normalizeLine(undefined), '');
});

test('herkent de bootloader-uitvoer van de ESP32', () => {
  const bootloaderRegels = [
    'ets Jul 29 2019 12:21:46',
    'rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)',
    'configsip: 0, SPIWP:0xee',
    'clk_drv:0x00,q_drv:0x00,d_drv:0x00,cs0_drv:0x00,hd_drv:0x00,wp_drv:0x00',
    'mode:DIO, clock div:1',
    'load:0x3fff0030,len:4876',
    'ho 0 tail 12 room 4',
    'entry 0x400805b4'
  ];

  for (const regel of bootloaderRegels) {
    assert.equal(classifyLine(regel).type, 'bootloader', `moet bootloader zijn: ${regel}`);
    assert.equal(isBootloaderNoise(regel), true);
  }
});

test('de bootloader-uitvoer is geen vreemde firmware', () => {
  assert.notEqual(classifyLine('ets Jul 29 2019 12:21:46').type, 'foreign');
  assert.notEqual(classifyLine('rst:0x1 (POWERON_RESET)').type, 'foreign');
});

test('echte protocolberichten blijven herkend naast bootloader-uitvoer', () => {
  assert.equal(classifyLine('HELLO').type, 'protocol');
  assert.equal(classifyLine('HEARTBEAT').type, 'protocol');
  assert.equal(classifyLine('BUTTON_PRESS').type, 'button_press');
});

test('het losse ROM-teken van de bootloader wordt genegeerd', () => {
  /*
   *  De ESP32-bootloader stuurt na het opstarten een losse 0xF8 (SLIP END).
   *  Die plakt in de parser aan de volgende regel. Zonder strip zou het
   *  bootloader-geschoor als "vreemde data" geteld worden en zou de
   *  gebruiker een waarschuwing te zien krijgen.
   */
  assert.equal(classifyLine('\u00f8ets Jul 29 2019 12:21:46').type, 'bootloader');

  // Een alleenstaand ROM-teken is na strippen een lege regel: die wordt genegeerd.
  assert.notEqual(classifyLine('\u00f8').type, 'foreign');
  assert.notEqual(classifyLine('\u00f8\u00f8').type, 'foreign');
});

test('een ROM-teken voorafgaand aan een echt bericht stoort niet', () => {
  /*
   *  Komt het ROM-teken vlak voor een protocolbericht binnen, dan mag dat
   *  bericht niet verloren gaan.
   */
  assert.equal(classifyLine('\u00f8HELLO').type, 'protocol');
  assert.equal(classifyLine('\u00f8HEARTBEAT').type, 'protocol');
  assert.equal(classifyLine('\u00f8BUTTON_PRESS').type, 'button_press');
});
