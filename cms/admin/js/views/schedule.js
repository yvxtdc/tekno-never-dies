/**
 * Programmations : toutes les modifications prévues à une date (contenu, opération, échéance, état,
 * dépendances, conflits), avec filtres et actions ; aperçu du site tel qu'il sera à une date donnée.
 */
import { h, replace } from "../lib/dom.js";
import { get, post, qs } from "../lib/api.js";
import { icon, pageHead, loadingState, errorState, emptyState, pagination, select, input, field, dialog, toast, errorMessage, busy } from "../lib/ui.js";
import { relative, formatDate } from "../lib/format.js";
import { navigate } from "../lib/router.js";
import { can } from "../lib/session.js";
import { changeBadge, changeDialog, formatLocal, previewAtUrl, defaultRunAt, editPath } from "../lib/schedule.js";

const FILTERS = [
  ["pending", "À venir"], ["attention", "À traiter"], ["applied", "Appliquées, mise en ligne à faire"], ["published", "Envoyées"], ["cancelled", "Annulées"], ["", "Toutes"]
];
const TYPES = [
  ["", "Tous les contenus"], ["event", "Soirées"], ["artist", "Artistes"], ["venue", "Lieux"], ["album", "Albums photo"],
  ["timeline", "Notre histoire"], ["team", "Équipe"], ["faq", "FAQ"], ["association", "Infos de l'association"], ["teaser", "Teasing"]
];

/**
 * Contenus programmables, pour « + Nouvelle programmation » : liste des éléments (nom, détail) et
 * visibilité (publier / masquer à une date). Mêmes types que le serveur (services/schedule-targets.mjs).
 */
const KINDS = {
  event: { label: "Soirée", list: async () => (await get("/api/events?pageSize=100&sort=date_desc")).items.filter((e) => e.status !== "archived").map((e) => [e.id, e.title, `${formatDate(e.date)} · ${e.statusLabel}`]), visibility: true },
  artist: { label: "Artiste", list: async () => (await get("/api/artists?pageSize=500")).items.map((a) => [a.id, a.name, a.styles || ""]) },
  venue: { label: "Lieu", list: async () => (await get("/api/venues")).map((v) => [v.id, v.name, v.city || ""]) },
  album: { label: "Album photo", list: async () => (await get("/api/albums")).map((a) => [a.id, a.title, a.published ? "publié" : "non publié", a.published]), visibility: true },
  timeline: { label: "Étape « Notre histoire »", list: async () => (await get("/api/timeline")).map((x) => [x.id, x.title, x.published ? "affichée" : "masquée", x.published]), visibility: true },
  faq: { label: "Question de la FAQ", list: async () => (await get("/api/faq")).map((x) => [x.id, x.question, x.published ? "affichée" : "masquée", x.published]), visibility: true },
  team: { label: "Membre de l'équipe", list: async () => (await get("/api/team")).map((x) => [x.id, x.name, x.published ? "affiché" : "masqué", x.published]), visibility: true },
  association: { label: "Infos de l'association", list: async () => [[1, "Infos de l'association", "coordonnées, siège, hébergeur"]], perm: "settings.manage" },
  teaser: { label: "Teasing de la prochaine soirée", list: async () => { const t = await get("/api/teaser"); return [[1, "Teasing de la prochaine soirée", t.active ? "affiché" : "désactivé", t.active]]; }, visibility: true }
};

/**
 * « + Nouvelle programmation » : quoi (type, élément), quelle opération, quand. Modifier le contenu ouvre
 * son formulaire sur l'état prévu à cette date (programmations antérieures incluses) : on y change ce qu'on
 * veut, puis « Programmer ces modifications ». Publier / masquer / annuler / archiver : programmé d'ici.
 */
function newChangeDialog() {
  const kinds = Object.entries(KINDS).filter(([, k]) => !k.perm || can(k.perm));
  const type = select(kinds.map(([value, k]) => [value, k.label]));
  const element = select([["", "Chargement…"]], { disabled: true });
  const action = select([["edit", "Modifier le contenu…"]]);
  const when = input({ type: "datetime-local", value: defaultRunAt(), required: true, step: 60 });
  const help = h("p", { class: "hint", "aria-live": "polite" });
  const ok = h("button", { type: "button", class: "btn btn--primary" }, "Continuer");
  let rows = [];
  const ACTIONS = {
    edit: "Modifier le contenu (ouvre le formulaire à cette date)",
    show: "Publier à cette date",
    hide: "Masquer (retirer du site) à cette date",
    cancel: "Annuler la soirée à cette date",
    archive: "Archiver la soirée à cette date"
  };
  const HELP = {
    edit: "Le formulaire s'ouvre sur l'état prévu à cette date : modifiez ce que vous voulez (textes, photos, horaires, line-up…), puis « Programmer ces modifications ». Seuls les éléments changés seront appliqués.",
    show: "Invisible jusqu'à cette heure, puis publié et mis en ligne automatiquement. Le reste du contenu n'est pas modifié.",
    hide: "Visible jusqu'à cette heure, puis retiré du site (rien n'est supprimé).",
    cancel: "La fiche reste en ligne avec la mention « Soirée annulée », sans billetterie.",
    archive: "La soirée est retirée du site et rangée dans les archives du CMS."
  };
  const refreshActions = () => {
    const k = KINDS[type.value];
    const row = rows.find((r) => String(r[0]) === element.value);
    const options = ["edit"];
    if (type.value === "event") options.push("show", "hide", "cancel", "archive");
    else if (k.visibility) options.push(row?.[3] ? "hide" : "show");
    replace(action, ...options.map((value) => h("option", { value }, ACTIONS[value])));
    help.textContent = HELP[action.value];
  };
  const loadElements = async () => {
    element.disabled = true;
    replace(element, h("option", { value: "" }, "Chargement…"));
    try {
      rows = await KINDS[type.value].list();
      replace(element, ...(rows.length ? rows.map(([id, name, sub]) => h("option", { value: String(id) }, sub ? `${name} — ${sub}` : name)) : [h("option", { value: "" }, "Aucun élément")]));
      element.disabled = rows.length <= 1 && ["association", "teaser"].includes(type.value);
    } catch (error) {
      replace(element, h("option", { value: "" }, errorMessage(error)));
    }
    refreshActions();
  };
  type.addEventListener("change", loadElements);
  element.addEventListener("change", refreshActions);
  action.addEventListener("change", () => { help.textContent = HELP[action.value]; });
  const d = dialog({
    title: "Nouvelle programmation",
    wide: true,
    body: h("div", { class: "stack" },
      h("div", { class: "fields fields--2" },
        field({ label: "Contenu", control: type }),
        field({ label: "Élément", control: element }),
        field({ label: "Opération", control: action, wide: true }),
        field({ label: "Date et heure (heure de Paris)", control: when })),
      help),
    actions: [h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Annuler"), ok]
  });
  ok.addEventListener("click", () => busy(ok, async () => {
    const id = Number(element.value);
    if (!id) return toast("Choisissez l'élément.", "error");
    if (!when.value) return when.focus();
    if (action.value === "edit") {
      d.close();
      return navigate(editPath(type.value, id, { at: when.value }));
    }
    try {
      const res = type.value === "event" && ["cancel", "archive"].includes(action.value)
        ? await post("/api/schedule/status", { entityType: "event", entityId: id, action: action.value, runAt: when.value })
        : await post("/api/schedule/visibility", { entityType: type.value, entityId: id, visible: action.value === "show", runAt: when.value });
      d.close();
      toast(`Programmé pour le ${formatLocal(res.change.runAtLocal)} (n° ${res.change.id}).`, "success", { timeout: 7000 });
      for (const w of res.warnings || []) toast(w, "warn", { timeout: 9000 });
      navigate("/admin/schedule", { force: true });
    } catch (error) {
      toast(errorMessage(error), "error", { timeout: 9000 });
    }
  }));
  loadElements();
}

export async function scheduleView(ctx, main) {
  document.title = "Programmations — Administration TND";
  // Adresse : ?status=… (absent : « À venir », « all » : toutes).
  const initial = ctx.query.get("status");
  const state = { status: initial === null ? "pending" : initial === "all" ? "" : initial, type: ctx.query.get("type") || "", page: 1 };
  const results = h("div", { "aria-live": "polite", style: { minWidth: 0 } });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Filtrer par état" });
  const renderChips = (counts = {}) => {
    const n = (key) => (key === "attention" ? (counts.conflict || 0) + (counts.blocked || 0) + (counts.failed || 0) : counts[key] || 0);
    replace(chips, FILTERS.map(([value, label]) => h("button", { type: "button", class: "chip", "aria-pressed": String(state.status === value), onclick: () => { state.status = value; state.page = 1; load(); } },
      label, value && n(value) ? ` (${n(value)})` : "")));
  };
  const load = async () => {
    history.replaceState(null, "", `/admin/schedule${qs({ status: state.status === "pending" ? "" : state.status || "all", type: state.type })}`);
    replace(results, loadingState());
    try {
      const data = await get(`/api/schedule${qs({ status: state.status, type: state.type, page: state.page, pageSize: 50 })}`);
      renderChips(data.counts);
      if (!data.items.length) {
        return replace(results, emptyState("Aucune programmation", state.status === "pending" ? "« + Nouvelle programmation », ou « Programmer… » depuis n'importe quelle fiche (soirée, artiste, lieu, album, étape, membre, question, infos de l'association)." : "Rien dans cette catégorie."));
      }
      replace(results,
        h("div", { class: "table-wrap" }, h("table", { class: "table table--stack" },
          h("caption", { class: "sr-only" }, "Programmations"),
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Échéance"), h("th", { scope: "col" }, "Contenu"), h("th", { scope: "col" }, "Opération"), h("th", { scope: "col" }, "État"), h("th", { scope: "col" }, h("span", { class: "sr-only" }, "Actions")))),
          h("tbody", {}, data.items.map((c) => h("tr", {},
            h("td", { "data-label": "Échéance", style: { minWidth: "130px" } }, h("strong", {}, formatLocal(c.runAtLocal)), h("div", { class: "small muted" }, `${relative(c.runAt)} · n° ${c.id}`)),
            h("td", { class: "title-col" }, h("div", { class: "small muted" }, c.entityTypeLabel), c.adminPath ? h("a", { href: c.adminPath }, c.entityName) : h("span", {}, `${c.entityName} (supprimé)`)),
            h("td", { "data-label": "Opération" }, c.summary,
              c.dependsOn.length ? h("div", { class: "small muted" }, `Après n° ${c.dependsOn.map((d) => d.id).join(", n° ")}`) : null),
            h("td", { "data-label": "État" }, changeBadge(c), c.result && c.status !== "pending" ? h("div", { class: "small muted", style: { maxWidth: "320px" } }, c.result) : null,
              c.status === "pending" && c.result ? h("div", { class: "small", style: { color: "var(--amber)" } }, c.result) : null),
            h("td", {}, h("button", { type: "button", class: "btn btn--sm", onclick: () => changeDialog(c.id, { onChanged: load }) }, c.status === "conflict" ? "Résoudre" : "Détails"))))))),
        pagination({ page: data.page, pageSize: data.pageSize, total: data.total, onChange: (p) => { state.page = p; load(); } }));
    } catch (error) {
      replace(results, errorState(error, load));
    }
  };
  const at = input({ type: "datetime-local", value: defaultRunAt(), step: 60 });
  const openPreview = h("a", { class: "btn btn--sm", target: "_blank", rel: "noopener", href: previewAtUrl(at.value) }, icon("eye"), "Voir le site à cette date");
  at.addEventListener("input", () => { openPreview.href = previewAtUrl(at.value) || "#"; });
  replace(main,
    pageHead({
      title: "Programmations",
      subtitle: "Modifications prévues à une date : chacune ne change que les éléments visés, sur la version la plus récente du contenu, puis le site est mis en ligne automatiquement.",
      actions: can("content.publish") ? [h("button", { type: "button", class: "btn btn--primary", onclick: newChangeDialog }, icon("plus"), "Nouvelle programmation")] : []
    }),
    h("div", { class: "split" },
      h("div", { class: "stack", style: { minWidth: 0 } },
        h("div", { class: "toolbar" }, chips, select(TYPES, { value: state.type, "aria-label": "Type de contenu", onchange: (e) => { state.type = e.target.value; state.page = 1; load(); } })),
        results),
      // Pas de colonne latérale « collante » : sur mobile, la liste reste avant l'aide.
      h("div", { class: "stack" },
        h("section", { class: "card" }, h("h2", {}, "Aperçu à une date"),
          h("p", { class: "small muted", style: { margin: "6px 0 10px" } }, "Le site tel qu'il sera, avec toutes les programmations prévues d'ici là. Rien n'est modifié ni exécuté."),
          field({ label: "Date et heure (heure de Paris)", control: at }),
          h("div", { class: "actions", style: { marginTop: "10px" } }, openPreview)),
        h("section", { class: "card" }, h("h2", {}, "Ce qui se programme"),
          h("p", { class: "small", style: { margin: "8px 0" } }, "Tout contenu du site : soirées (champs, line-up, statut), artistes, lieux, albums photo (photos, ordre, publication), étapes de « Notre histoire », membres de l'équipe, questions de la FAQ, infos de l'association (administrateurs). Partout : « Enregistrer » pour maintenant, « Programmer… » pour une date ; « Publier / Masquer à une date… » pour la visibilité seule."),
          h("p", { class: "small muted", style: { margin: 0 } }, "Ne se programment pas : les traductions (elles suivent leur texte : une traduction enregistrée ne s'affiche qu'avec le texte français en ligne ; un texte programmé apparaît dans Traductions avec « Programmé le … » pour être traduit à l'avance), le texte alternatif et le crédit des images (médiathèque), l'ordre des listes (FAQ, équipe) et les notes internes.")),
        h("section", { class: "card" }, h("h2", {}, "États"),
          h("dl", { class: "small", style: { display: "grid", gap: "6px", margin: "10px 0 0" } },
            ...[
              ["Programmée", "en attente de son heure (ou d'une programmation dont elle dépend)."],
              ["Appliquée", "faite dans le CMS ; visible après la mise en ligne automatique qui suit."],
              ["Envoyée sur GitHub", "incluse dans une mise en ligne réussie et poussée. Le CMS ne vérifie pas le déploiement : GitHub Pages publie normalement en quelques minutes (onglet Actions du dépôt)."],
              ["Commitée / Fichiers générés", "mise en ligne réussie dans un mode qui n'envoie pas sur GitHub (développement) : rien n'est visible sur le site public."],
              ["Conflit", "un élément visé a été modifié entre-temps : rien n'est écrasé, choisissez la valeur à garder."],
              ["Bloquée", "une programmation dont elle dépend a échoué, est en conflit ou a été annulée."],
              ["Échec", "contenu supprimé ou devenu invalide : rien n'a été modifié."]
            ].flatMap(([term, text]) => [h("dt", { style: { fontWeight: 700 } }, term), h("dd", { class: "muted", style: { margin: "0 0 4px" } }, text)]))))));
  load();
}
