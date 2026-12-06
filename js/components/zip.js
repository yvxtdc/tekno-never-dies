/**
 * Archive .zip minimale, sans compression (méthode « stored ») et sans dépendance.
 *
 * Sert au téléchargement de plusieurs photos de la galerie d'un coup (js/pages/galerie.js) : les
 * JPEG sont déjà compressés, les recompresser ne ferait rien gagner et prendrait du temps sur un
 * téléphone. Le fichier produit s'ouvre avec l'explorateur Windows, l'utilitaire d'archive de macOS,
 * l'app Fichiers d'iPhone et les gestionnaires de fichiers Android.
 *
 * Limites voulues (largement suffisantes pour une galerie) : moins de 65 535 fichiers et moins de
 * 4 Go au total (pas de ZIP64). Noms de fichiers en UTF-8 (bit 11 des drapeaux).
 *
 * Module partagé navigateur / Node : aucun accès au DOM, seulement des Uint8Array.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 (celui du format zip) d'un tableau d'octets. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Date et heure au format MS-DOS (heure locale, à 2 secondes près). */
function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  };
}

const MAX_ENTRIES = 0xffff;
const MAX_SIZE = 0xffffffff;

/**
 * Construit l'archive. `files` : [{ name: "dossier/photo.jpg", data: Uint8Array }].
 * Renvoie les morceaux de l'archive (à passer tels quels à new Blob(parts, { type: "application/zip" })),
 * pour ne pas recopier toutes les photos dans un seul grand tableau.
 */
export function zipStore(files, now = new Date()) {
  if (files.length > MAX_ENTRIES) throw new RangeError("Trop de fichiers pour une archive zip simple.");
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(now);
  const parts = [];
  const central = [];
  let offset = 0;
  const used = new Set();

  for (const file of files) {
    // Deux fichiers du même nom : le second devient « nom-2.jpg » (sinon l'un écraserait l'autre)
    let name = String(file.name).replace(/\\/g, "/").replace(/^\/+/, "");
    if (used.has(name)) {
      const dot = name.lastIndexOf(".");
      const [base, ext] = dot > name.lastIndexOf("/") ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
      let n = 2;
      while (used.has(`${base}-${n}${ext}`)) n++;
      name = `${base}-${n}${ext}`;
    }
    used.add(name);

    const nameBytes = encoder.encode(name);
    const data = file.data;
    const crc = crc32(data);
    const size = data.length;
    if (offset + 30 + nameBytes.length + size > MAX_SIZE) throw new RangeError("Archive trop volumineuse (plus de 4 Go).");

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); // signature d'en-tête local
    local.setUint16(4, 20, true); // version nécessaire (2.0)
    local.setUint16(6, 0x0800, true); // noms en UTF-8
    local.setUint16(8, 0, true); // méthode : stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true); // taille compressée
    local.setUint32(22, size, true); // taille réelle
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true); // champ extra
    parts.push(new Uint8Array(local.buffer), nameBytes, data);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true); // signature du répertoire central
    entry.setUint16(4, 20, true); // créé par (2.0)
    entry.setUint16(6, 20, true); // version nécessaire
    entry.setUint16(8, 0x0800, true);
    entry.setUint16(10, 0, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, date, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, size, true);
    entry.setUint32(24, size, true);
    entry.setUint16(28, nameBytes.length, true);
    // 30 : extra, 32 : commentaire, 34 : disque, 36 : attributs internes, 38 : attributs externes (0)
    entry.setUint32(42, offset, true); // position de l'en-tête local
    central.push(new Uint8Array(entry.buffer), nameBytes);

    offset += 30 + nameBytes.length + size;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); // fin du répertoire central
  end.setUint16(8, files.length, true); // entrées sur ce disque
  end.setUint16(10, files.length, true); // entrées au total
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true); // début du répertoire central
  return [...parts, ...central, new Uint8Array(end.buffer)];
}
