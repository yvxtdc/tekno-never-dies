/**
 * Teasing de la prochaine soirée : les premiers indices (nom, date, lieu, line-up, styles) affichés dans
 * l'imprimante à billets de la page Événements, chacun visible, flouté ou caché. Ne remplace pas le billet
 * d'une soirée publiée. Comme les autres fiches : « Enregistrer » ou « Programmer… » (dévoiler une info à
 * une date), cartes Programmations et Historique. Service : server/services/teaser.mjs.
 */
import { h, replace, append } from "../lib/dom.js";
import { get, put } from "../lib/api.js";
import { pageHead, loadingState, errorState, field, input, select, checkbox, toast, icon } from "../lib/ui.js";
import { can } from "../lib/session.js";
import { createEditor } from "../lib/editor.js";
import { loadPredicted, editorScheduling } from "../lib/schedule.js";

const STATES = [["shown", "Visible"], ["blurred", "Floutée"], ["hidden", "Cachée"]];
const PRECISIONS = [["day", "Date exacte (17.04.27)"], ["month", "Mois seulement (avril 2027)"], ["season", "Saison seulement (printemps 2027)"]];
const SEASONS = ["hiver", "hiver", "printemps", "printemps", "printemps", "été", "été", "été", "automne", "automne", "automne", "hiver"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Date telle que le site l'affichera (aperçu de l'écran). */
function shownDate(date, precision) {
  const [y, m, d] = date.split("-");
  if (precision === "season") return `${SEASONS[Number(m) - 1]} ${y}`;
  if (precision === "month") return `${MONTHS[Number(m) - 1]} ${y}`;
  return `${d}.${m}.${y.slice(2)}`;
}

export async function teaserView(ctx, main) {
  document.title = "Teasing — Administration TND";
  replace(main, loadingState());
  const editable = can("content.write");
  let data, predicted = null;
  try {
    if (can("content.publish")) predicted = await loadPredicted("teaser", 1, ctx.query);
    data = predicted ? predicted.entity : await get("/api/teaser");
  } catch (error) {
    return replace(main, errorState(error, () => teaserView(ctx, main)));
  }
  const m = {
    version: data.version, active: data.active,
    title: data.title, titleState: data.titleState,
    date: data.date, datePrecision: data.datePrecision, dateState: data.dateState,
    place: data.place, placeState: data.placeState,
    lineup: data.lineup.map((n) => ({ ...n })),
    genres: [...data.genres], genresState: data.genresState
  };
  const toPayload = (x) => ({ ...x, lineup: x.lineup.map((n) => ({ ...n })).filter((n) => n.name.trim()), genres: [...x.genres] });
  let sched = null;
  const ed = createEditor({
    model: m, toPayload,
    savedLabel: predicted ? "État prévu (rien à programmer)" : undefined,
    onSubmit: predicted ? () => sched.schedule() : null,
    onSave: async (payload) => {
      const saved = await put("/api/teaser", payload);
      m.version = saved.version;
      toast("Teasing enregistré : visible sur le site après la mise en ligne.");
      return saved;
    }
  });

  /* ---------- Aperçu : ce que verra le visiteur ---------- */
  const preview = h("div", { class: "teaser-preview", "aria-live": "polite" });
  const blur = (text) => h("span", { class: "teaser-preview__blur", "aria-label": "info floutée" }, text.replace(/\S/g, "x"));
  const renderPreview = () => {
    const rows = [];
    const add = (label, state, text) => {
      if (state === "hidden" || !text) return;
      rows.push(h("div", {}, h("dt", {}, label), h("dd", {}, state === "blurred" ? blur(text) : text)));
    };
    add("Nom", m.titleState, m.title);
    add("Quand", m.dateState, m.date ? shownDate(m.date, m.datePrecision) : "");
    add("Où", m.placeState, m.place);
    const names = m.lineup.filter((n) => n.name.trim() && n.state !== "hidden");
    if (names.length) rows.push(h("div", {}, h("dt", {}, "Line-up"), h("dd", {}, names.flatMap((n, i) => [i ? " · " : "", n.state === "blurred" ? blur(n.name) : n.name]))));
    add("Styles", m.genresState, m.genres.join(" · "));
    replace(preview,
      h("p", { class: "teaser-preview__head" }, icon("eye"), m.active ? "Sur le site (après la mise en ligne) :" : "Teasing désactivé : rien ne s'affiche sur le site."),
      m.active ? (rows.length ? h("dl", { class: "teaser-preview__list" }, rows) : h("p", { class: "hint" }, "Aucune info visible ou floutée : l'imprimante affiche seulement « Bientôt ».")) : null);
  };
  const changed = () => { renderPreview(); ed.touch(); };
  ed.form.addEventListener("input", renderPreview);
  ed.form.addEventListener("change", renderPreview);

  const stateSelect = (key, label) => ed.bind(key, select(STATES, { value: m[key], disabled: !editable, "aria-label": label }));

  /* ---------- Line-up : un nom par ligne, chacun avec son affichage ---------- */
  const lineupList = h("div", { class: "stack teaser-lineup" });
  const renderLineup = () => {
    replace(lineupList, ...m.lineup.map((n, i) => {
      const name = input({ value: n.name, maxlength: 60, disabled: !editable, "aria-label": `Nom ${i + 1}`, placeholder: "Nom du DJ" });
      name.addEventListener("input", () => { n.name = name.value; changed(); });
      const state = select(STATES, { value: n.state, disabled: !editable, "aria-label": `Affichage du nom ${i + 1}` });
      state.addEventListener("change", () => { n.state = state.value; changed(); });
      const remove = editable ? h("button", { type: "button", class: "btn btn--sm btn--icon btn--ghost", "aria-label": `Retirer le nom ${i + 1}`, title: "Retirer", onclick: () => { m.lineup.splice(i, 1); renderLineup(); changed(); } }, icon("trash")) : null;
      return h("div", { class: "teaser-row" }, name, state, remove);
    }), m.lineup.length ? null : h("p", { class: "hint", style: { margin: 0 } }, "Aucun nom pour le moment."));
  };
  renderLineup();
  const addName = editable ? h("button", { type: "button", class: "btn btn--sm", onclick: () => { m.lineup.push({ name: "", state: "blurred" }); renderLineup(); changed(); lineupList.querySelector(".teaser-row:last-child input")?.focus(); } }, icon("plus"), "Ajouter un nom") : null;

  const genres = input({ value: m.genres.join(", "), maxlength: 240, disabled: !editable, placeholder: "Techno, Trance" });
  genres.addEventListener("input", () => { m.genres = genres.value.split(",").map((g) => g.trim()).filter(Boolean); changed(); });

  const active = checkbox("Afficher le teasing sur la page Événements", { checked: m.active, disabled: !editable });
  ed.bind("active", active.input);

  const row = (label, control, key, hint) => h("div", { class: "teaser-info" },
    field({ label, control, hint }),
    field({ label: "Affichage", control: stateSelect(key, `${label} : affichage`) }));

  append(ed.form, [
    ed.errors,
    h("section", { class: "card stack" },
      h("h2", { style: { margin: 0 } }, "Comment ça marche"),
      h("p", { style: { margin: 0 } }, "Le teasing donne les premiers indices d'une soirée pas encore annoncée, dans l'imprimante à billets de la page Événements (à la place de « Bientôt »)."),
      h("ul", { class: "teaser-legend" },
        h("li", {}, h("strong", {}, "Visible"), " : l'info s'affiche telle quelle."),
        h("li", {}, h("strong", {}, "Floutée"), " : on voit qu'il y a une info, mais elle est illisible. Le vrai texte n'est jamais envoyé sur le site : impossible de le retrouver dans le code de la page."),
        h("li", {}, h("strong", {}, "Cachée"), " : l'info n'apparaît pas du tout.")),
      h("p", { class: "hint", style: { margin: 0 } }, "Pour dévoiler une info à une date précise : passez-la de « Floutée » à « Visible », puis « Programmer… » au lieu d'« Enregistrer »."),
      h("p", { class: "hint", style: { margin: 0 } }, "Le teasing ne remplace pas le billet d'une soirée : une fois la soirée publiée dans Soirées, son billet s'affiche normalement, et le teasing reste en dessous tant qu'il est activé. Désactivez-le à ce moment-là, ou utilisez-le pour annoncer la suivante.")),
    h("section", { class: "card stack" },
      h("h2", { style: { margin: 0 } }, "Affichage"),
      active,
      preview),
    h("section", { class: "card stack" },
      h("h2", { style: { margin: 0 } }, "Les indices"),
      row("Nom de la soirée", ed.bind("title", input({ value: m.title, maxlength: 80, disabled: !editable, placeholder: "ICE BOILER V3" })), "titleState"),
      h("div", { class: "teaser-info" },
        h("div", { class: "fields fields--2" },
          field({ label: "Date de la soirée", control: ed.bind("date", input({ type: "date", value: m.date, disabled: !editable })) }),
          field({ label: "Ce qui s'affiche", control: ed.bind("datePrecision", select(PRECISIONS, { value: m.datePrecision, disabled: !editable })) })),
        field({ label: "Affichage", control: stateSelect("dateState", "Date : affichage") })),
      row("Lieu", ed.bind("place", input({ value: m.place, maxlength: 80, disabled: !editable, placeholder: "Munchhausen" })), "placeState", "Une ville ou une salle, en une ligne."),
      row("Styles", genres, "genresState", "Séparés par des virgules."),
      h("div", { class: "stack" }, h("h3", { style: { margin: 0 } }, "Line-up"), h("p", { class: "hint", style: { margin: 0 } }, "Un affichage par nom : dévoilez les artistes un par un."), lineupList, addName)),
    editable ? ed.bar : null]);
  renderPreview();

  const side = h("div", { class: "split__side" });
  if (can("content.publish")) {
    sched = editorScheduling({ ed, type: "teaser", id: 1, model: m, toPayload, predicted, path: "/admin/teasing" });
    if (sched.banner) ed.form.prepend(sched.banner);
    side.append(...sched.cards);
  }
  replace(main,
    pageHead({
      title: "Teasing", subtitle: "Les premiers indices de la prochaine soirée, visibles, floutés ou cachés, dans l'imprimante à billets de la page Événements.",
      actions: [h("a", { class: "btn btn--ghost", href: "/preview/site/evenements.html", target: "_blank", rel: "noopener" }, icon("eye"), "Aperçu de la page")]
    }),
    h("div", { class: "split split--form" }, ed.form, side));
  ed.touch();
  return { isDirty: ed.isDirty };
}
