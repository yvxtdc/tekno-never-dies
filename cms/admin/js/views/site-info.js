/**
 * Infos de l'association : coordonnées, siège, responsable de publication, hébergeur. Écrites partout sur
 * le site à la mise en ligne (en-tête, pied de page, Contact, mentions légales, confidentialité,
 * conditions : tools/sync-infos.mjs). Modification réservée aux administrateurs (settings.manage) ;
 * lecture seule pour les éditeurs. Service : server/services/site-info.mjs.
 */
import { h, replace, append } from "../lib/dom.js";
import { get, put } from "../lib/api.js";
import { pageHead, loadingState, errorState, field, input, toast } from "../lib/ui.js";
import { can } from "../lib/session.js";
import { createEditor } from "../lib/editor.js";
import { loadPredicted, editorScheduling } from "../lib/schedule.js";

const GROUPS = [
  ["Coordonnées", "Menu, pied de page, page Contact, pages légales.", [
    ["email", "Adresse e-mail", { type: "email", maxlength: 200, required: true }, "Liens « Écrire à… » partout sur le site, et contact des pages légales."],
    ["phone", "Téléphone", { type: "tel", maxlength: 30 }, "Page Contact et mentions légales. Format : +33 7 81 87 82 23."],
    ["instagram", "Compte Instagram", { type: "url", maxlength: 200, required: true }, "Adresse complète : https://www.instagram.com/nom/."]
  ]],
  ["Siège de l'association", "Mentions légales et politique de confidentialité, données structurées pour les moteurs de recherche.", [
    ["street", "Rue", { maxlength: 120, required: true }],
    ["postalCode", "Code postal", { maxlength: 10, required: true }],
    ["city", "Ville", { maxlength: 80, required: true }]
  ]],
  ["Responsable de publication", "Mentions légales : « Nom, fonction et responsable de publication. »", [
    ["publisherName", "Nom", { maxlength: 80, required: true }],
    ["publisherRole", "Fonction", { maxlength: 120, required: true }, "Ex. « président de l'association », « présidente de l'association ». À traduire dans Traductions."]
  ]],
  ["Hébergeur du site", "Mentions légales (obligatoire). À changer si le site change d'hébergeur.", [
    ["hostName", "Nom", { maxlength: 120, required: true }],
    ["hostAddress", "Adresse", { maxlength: 200, required: true }, "Sur une ligne. À traduire dans Traductions (pays)."],
    ["hostUrl", "Site web", { type: "url", maxlength: 200, required: true }]
  ]]
];

/**
 * Comme les autres fiches : « Enregistrer » ou « Programmer… » (changement de coordonnées, d'hébergeur…
 * à une date), état prévu (?at=… / ?change=…), cartes Programmations et Historique. Programmer est réservé
 * aux administrateurs, comme modifier (vérifié par le serveur).
 */
export async function siteInfoView(ctx, main) {
  document.title = "Infos de l'association — Administration TND";
  replace(main, loadingState());
  const editable = can("settings.manage");
  let info, predicted = null;
  try {
    if (editable) predicted = await loadPredicted("association", 1, ctx.query);
    info = predicted ? predicted.entity : await get("/api/site-info");
  } catch (error) {
    return replace(main, errorState(error, () => siteInfoView(ctx, main)));
  }
  const names = GROUPS.flatMap(([, , fields]) => fields.map(([name]) => name));
  const m = Object.fromEntries([["version", info.version], ...names.map((name) => [name, info[name] ?? ""])]);
  const toPayload = (x) => ({ ...x });
  let sched = null;
  const ed = createEditor({
    model: m, toPayload,
    savedLabel: predicted ? "État prévu (rien à programmer)" : undefined,
    onSubmit: predicted ? () => sched.schedule() : null,
    onSave: async (data) => {
      const saved = await put("/api/site-info", data);
      m.version = saved.version;
      toast("Infos enregistrées : visibles sur le site après la mise en ligne.");
      return saved;
    }
  });
  append(ed.form, [
    ed.errors,
    editable ? null : h("p", { class: "card small" }, "Lecture seule : seuls les administrateurs peuvent modifier ces infos (elles figurent dans les mentions légales)."),
    ...GROUPS.map(([title, where, fields]) => h("section", { class: "card stack" },
      h("div", {}, h("h2", { style: { margin: 0 } }, title), h("p", { class: "hint", style: { margin: "4px 0 0" } }, where)),
      h("div", { class: "fields fields--2" }, fields.map(([name, label, attrs, hint]) =>
        field({ label, control: ed.bind(name, input({ ...attrs, value: m[name], disabled: !editable, autocomplete: "off" })), name, hint, required: attrs.required }))))),
    h("p", { class: "small muted" }, "Visible sur le site après la mise en ligne. Fonction et adresse de l'hébergeur : traductions dans ", h("a", { href: "/admin/translations" }, "Traductions"), "."),
    editable ? ed.bar : null]);
  const side = h("div", { class: "split__side" });
  if (editable) {
    sched = editorScheduling({ ed, type: "association", id: 1, model: m, toPayload, predicted, path: "/admin/association" });
    if (sched.banner) ed.form.prepend(sched.banner);
    side.append(...sched.cards);
  }
  replace(main,
    pageHead({ title: "Infos de l'association", subtitle: "Coordonnées, siège, responsable de publication et hébergeur : écrits partout sur le site, pages légales comprises." }),
    h("div", { class: "split split--form" }, ed.form, side));
  ed.touch();
  return { isDirty: ed.isDirty };
}
