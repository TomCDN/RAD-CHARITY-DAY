const ANSI_PATTERN = /\u001b\[[0-9;]*[A-Za-z]/g;

export const PROTOCOL_MESSAGES = Object.freeze(['HELLO', 'HEARTBEAT', 'BUTTON_PRESS']);
/*
 *  Regels die de bootloader van de ESP32 afgeeft tijdens het opstarten.
 *
 *  Wanneer de backend de kaart reset, komt eerst deze rommel binnen en pas
 *  daarna de HELLO van de firmware. Deze regels zijn dus geen probleem en
 *  horen niet als "vreemde data" geteld te worden.
 */
const BOOTLOADER_PATTERNS = [
  /^ets \w{3} +\d+ \d{4}/,          // "ets Jul 29 2019 12:21:46"
  /^rst:0x/,                       // "rst:0x1 (POWERON_RESET)..."
  /^configsip:/,
  /^clk_drv:/,
  /^mode:DIO/,
  /^load:0x/,
  /^ho \d+ tail \d+ room \d+$/,
  /^entry 0x/,
  /^wdt reset/,
  /^boot:0x/,
  /^--- ?0x/,
  /^I \(.*\) boot/,
  /^\w+: *\[/                       // "rst:0x1 [...]"
];

export function normalizeLine(raw) {
  return String(raw ?? '')
    .replace(ANSI_PATTERN, '')
    /*
     *  De ESP32-bootloader stuurt na het opstarten een losse 0xF8 (SLIP END).
     *  Die komt als los teken binnen en plakt in de parser aan de volgende
     *  regel, bijvoorbeeld "\xF8ets Jul 29 2019 ...". Zonder deze strip zou
     *  het bootloader-geschoor als "vreemde data" geteld worden en zou een
     *  echt bericht zoals HELLO niet herkend worden.
     */
    .replace(/^\u00f8+/, '')
    .replace(/[\r\n]+/g, '')
    .trim();
}

export function isBootloaderNoise(text) {
  return BOOTLOADER_PATTERNS.some((pattern) => pattern.test(text));
}

export function classifyLine(raw) {
  const text = normalizeLine(raw);
  if (!text) return { type: 'empty', kind: 'foreign', text: '' };
  if (text === 'BUTTON_PRESS') return { type: 'button_press', kind: 'button', text };
  if (text === 'HELLO' || text === 'HEARTBEAT') return { type: 'protocol', kind: 'protocol', text };
  /*
   *  De firmware meldt welke pin de knop heeft gevonden. Dat is nuttige
   *  informatie voor de gebruiker, dus het telt als protocolbericht.
   */
  if (text.startsWith('BUTTON_FOUND=')) return { type: 'protocol', kind: 'protocol', text };
  if (isBootloaderNoise(text)) return { type: 'bootloader', kind: 'bootloader', text };
  return { type: 'foreign', kind: 'foreign', text };
}