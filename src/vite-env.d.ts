/// <reference types="vite/client" />

/*
 *  Zet aan of er een backend (met de ESP32-knop) achter de app draait.
 *
 *  De lokale build gebruikt de backend op poort 3001. De website-build
 *  (Vite) heeft geen backend en dus geen ESP32-knop.
 */
interface ImportMetaEnv {
  readonly VITE_BACKEND?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
