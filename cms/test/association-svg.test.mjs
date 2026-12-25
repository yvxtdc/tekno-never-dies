/**
 * Dessins SVG de la page L'association (assets/img/association/**.svg), chargés comme fichiers externes
 * (<use href="…/sprite-mur.svg#case">, arrière-plans CSS) : un seul défaut de XML et le navigateur
 * n'affiche plus aucun objet, sans erreur visible dans la page.
 *
 * - XML strict et bien formé (vérifié ici sans dépendance : Node n'a pas d'analyseur XML).
 * - Commentaires sans « -- » (interdit par XML) ni « < » : un serveur de développement qui injecte son
 *   script après « </svg> » (Live Server) casse le fichier si cette chaîne apparaît dans un commentaire.
 * - Chaque symbole utilisé par le décor (js/pages/association/decor.js) existe dans le sprite, avec les
 *   proportions déclarées dans SYMBOLES (js/pages/association/mur.js).
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "../server/config.mjs";
import { SYMBOLES } from "../../js/pages/association/mur.js";
import { decor } from "../../js/pages/association/decor.js";

const DOSSIER = path.join(REPO_ROOT, "assets/img/association");
const SPRITE = path.join(DOSSIER, "mur/sprite-mur.svg");

/** Erreurs de XML d'un document (liste vide : bien formé), avec les règles de commentaires ci-dessus. */
export function xmlErrors(src) {
  const errors = [];
  const stack = [];
  const NAME = /^[A-Za-z_:][\w.:-]*/;
  const ENTITE = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/;
  const ligne = (pos) => src.slice(0, pos).split("\n").length;
  let racines = 0;
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    const texte = src.slice(i, lt < 0 ? src.length : lt);
    if (texte.trim()) {
      if (!stack.length) errors.push(`ligne ${ligne(i)} : texte hors de l'élément racine`);
      if (ENTITE.test(texte)) errors.push(`ligne ${ligne(i)} : « & » non échappé`);
      if (texte.includes("]]>")) errors.push(`ligne ${ligne(i)} : « ]]> » dans le texte`);
    }
    if (lt < 0) break;
    const reste = src.slice(lt);
    if (reste.startsWith("<!--")) {
      const fin = src.indexOf("-->", lt + 4);
      if (fin < 0) { errors.push(`ligne ${ligne(lt)} : commentaire non fermé`); break; }
      const corps = src.slice(lt + 4, fin);
      if (corps.includes("--") || corps.endsWith("-")) errors.push(`ligne ${ligne(lt)} : « -- » dans un commentaire`);
      if (corps.includes("<")) errors.push(`ligne ${ligne(lt)} : « < » dans un commentaire (Live Server l'injecte après « </svg> »)`);
      i = fin + 3;
      continue;
    }
    if (reste.startsWith("<![CDATA[")) {
      const fin = src.indexOf("]]>", lt);
      if (fin < 0) { errors.push(`ligne ${ligne(lt)} : CDATA non fermé`); break; }
      if (!stack.length) errors.push(`ligne ${ligne(lt)} : CDATA hors de l'élément racine`);
      i = fin + 3;
      continue;
    }
    if (reste.startsWith("<?")) {
      const fin = src.indexOf("?>", lt);
      if (fin < 0) { errors.push(`ligne ${ligne(lt)} : instruction non fermée`); break; }
      if (/^<\?xml[\s?]/i.test(reste) && lt !== 0) errors.push(`ligne ${ligne(lt)} : déclaration XML ailleurs qu'en tête`);
      i = fin + 2;
      continue;
    }
    if (reste.startsWith("<!")) {
      if (racines || stack.length || !/^<!DOCTYPE\s/.test(reste)) errors.push(`ligne ${ligne(lt)} : déclaration inattendue`);
      const fin = src.indexOf(">", lt);
      i = fin < 0 ? src.length : fin + 1;
      continue;
    }
    if (reste.startsWith("</")) {
      const nom = NAME.exec(reste.slice(2))?.[0];
      const apres = reste.slice(2 + (nom?.length ?? 0));
      const m = /^\s*>/.exec(apres);
      if (!nom || !m) { errors.push(`ligne ${ligne(lt)} : balise fermante mal formée`); break; }
      const ouvert = stack.pop();
      if (ouvert !== nom) { errors.push(`ligne ${ligne(lt)} : </${nom}> ferme <${ouvert ?? "rien"}>`); break; }
      i = lt + 2 + nom.length + m[0].length;
      continue;
    }
    // Balise ouvrante
    const nom = NAME.exec(reste.slice(1))?.[0];
    if (!nom) { errors.push(`ligne ${ligne(lt)} : « < » isolé`); break; }
    if (!stack.length && racines++) errors.push(`ligne ${ligne(lt)} : plusieurs éléments racines`);
    let j = lt + 1 + nom.length;
    const vus = new Set();
    let fermee = false;
    for (;;) {
      const ws = /^\s*/.exec(src.slice(j))[0];
      j += ws.length;
      if (src.startsWith("/>", j)) { j += 2; fermee = true; break; }
      if (src[j] === ">") { j += 1; break; }
      const attr = NAME.exec(src.slice(j))?.[0];
      if (!attr || !ws) { errors.push(`ligne ${ligne(j)} : attribut mal formé dans <${nom}>`); return errors; }
      if (vus.has(attr)) errors.push(`ligne ${ligne(j)} : attribut « ${attr} » en double dans <${nom}>`);
      vus.add(attr);
      j += attr.length;
      const eq = /^\s*=\s*(["'])/.exec(src.slice(j));
      if (!eq) { errors.push(`ligne ${ligne(j)} : valeur sans guillemets pour « ${attr} »`); return errors; }
      j += eq[0].length;
      const fin = src.indexOf(eq[1], j);
      if (fin < 0) { errors.push(`ligne ${ligne(j)} : valeur non fermée pour « ${attr} »`); return errors; }
      const valeur = src.slice(j, fin);
      if (valeur.includes("<")) errors.push(`ligne ${ligne(j)} : « < » dans la valeur de « ${attr} »`);
      if (ENTITE.test(valeur)) errors.push(`ligne ${ligne(j)} : « & » non échappé dans « ${attr} »`);
      j = fin + 1;
    }
    if (!fermee) stack.push(nom);
    i = j;
  }
  if (stack.length) errors.push(`élément(s) non fermé(s) : ${stack.join(" > ")}`);
  if (!racines) errors.push("aucun élément racine");
  return errors;
}

const svgs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? svgs(p) : e.name.endsWith(".svg") ? [p] : [];
});

describe("Dessins SVG de la page L'association", () => {
  test("le vérificateur XML refuse ce qui a déjà cassé (ou casserait) le sprite", () => {
    const bon = `<svg xmlns="http://www.w3.org/2000/svg"><!-- un mot --><symbol id="a" viewBox="0 0 1 1"><path d="M0 0"/></symbol></svg>`;
    assert.deepEqual(xmlErrors(bon), []);
    const cas = {
      "« </svg> » dans un commentaire": `<svg><!-- Usage : <svg><use href="x.svg#a"/></svg> --></svg>`,
      "« -- » dans un commentaire": `<svg><!-- a -- b --></svg>`,
      "balise non fermée": `<svg><g></svg>`,
      "balises croisées": `<svg><g><path></g></path></svg>`,
      "attribut sans guillemets": `<svg width=10></svg>`,
      "attribut en double": `<svg a="1" a="2"></svg>`,
      "« & » non échappé": `<svg><text>A & B</text></svg>`,
      "deux racines": `<svg></svg><svg></svg>`,
      "texte après la racine": `<svg></svg>x`
    };
    for (const [nom, xml] of Object.entries(cas)) assert.notDeepEqual(xmlErrors(xml), [], nom);
  });

  for (const fichier of svgs(DOSSIER)) {
    test(`${path.relative(REPO_ROOT, fichier)} : XML strict, commentaires sûrs`, () => {
      assert.deepEqual(xmlErrors(fs.readFileSync(fichier, "utf8")), []);
    });
  }

  test("chaque symbole du décor existe dans le sprite, aux proportions de SYMBOLES", () => {
    const src = fs.readFileSync(SPRITE, "utf8");
    const symboles = new Map([...src.matchAll(/<symbol\b[^>]*\bid="([^"]+)"[^>]*\bviewBox="([^"]+)"/g)].map((m) => [m[1], m[2]]));
    for (const [ref, [w, h]] of Object.entries(SYMBOLES)) {
      assert.ok(symboles.has(ref), `symbole « ${ref} » absent du sprite`);
      assert.equal(symboles.get(ref), `0 0 ${w} ${h}`, `proportions de « ${ref} »`);
    }
    const refs = Object.values(decor).flat().filter((item) => item.type === "objet" || item.type === "plan").map((item) => item.ref);
    for (const ref of refs) assert.ok(SYMBOLES[ref], `« ${ref} » utilisé par decor.js mais absent de SYMBOLES`);
  });
});
