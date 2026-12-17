/**
 * Costanti import Piano Colturale Grafico (CAA).
 * @module core/services/pcg-import/pcg-constants
 */

/** Codici coltura non agricoli / tare: da ignorare di default. */
export const CODICI_COLTURA_DA_IGNORARE = Object.freeze([
  '1524', // margini
  '1257', // siepi
  '1761', // tare
  '1605', // boschetti
  '1347', // fasce tampone
  '1737', // superfici non agricole
  '1059'
]);

/** Quota minima della superficie del terreno GFV che deve stare dentro l'appezzamento. */
export const SOGLIA_SOVRAPPOSIZIONE = 0.6;

export const AZIONE_NUOVO = 'nuovo';
export const AZIONE_ABBINA = 'abbina';
/** Appezzamento che copre più terreni GFV: stessi dati catastali su tutti. */
export const AZIONE_ABBINA_PIU = 'abbina_piu';
export const AZIONE_IGNORA = 'ignora';
export const AZIONE_CONTROLLA = 'controlla';

/** Definizioni PROJ per i sistemi usati dai piani CAA. */
export const CRS_DEFS = Object.freeze({
  'EPSG:4326': '+proj=longlat +datum=WGS84 +no_defs',
  'EPSG:3003':
    '+proj=tmerc +lat_0=0 +lon_0=9 +k=0.9996 +x_0=1500000 +y_0=0 +ellps=intl +towgs84=-104.1,-49.1,-9.9,0.971,-2.917,0.714,-11.68 +units=m +no_defs',
  'EPSG:3004':
    '+proj=tmerc +lat_0=0 +lon_0=15 +k=0.9996 +x_0=2520000 +y_0=0 +ellps=intl +towgs84=-104.1,-49.1,-9.9,0.971,-2.917,0.714,-11.68 +units=m +no_defs',
  'EPSG:6706': '+proj=longlat +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +no_defs',
  'EPSG:32632': '+proj=utm +zone=32 +datum=WGS84 +units=m +no_defs',
  'EPSG:32633': '+proj=utm +zone=33 +datum=WGS84 +units=m +no_defs'
});

export const CRS_DEFAULT = 'EPSG:3003';

/** Mappa codice/testo CAA → nome coltura GFV (quando univoco). */
export const MAPPA_COLTURA_CAA = Object.freeze({
  '1521': 'Vite da Vino',
  VITE: 'Vite da Vino',
  '2161': 'Prato',
  'PRATO POLIFITA': 'Prato',
  PRATO: 'Prato'
});
