/** Galerie : albums de photos (souvent un par soirée), ajout groupé, ordre, publication. */
import { h, replace, append, clear } from "../lib/dom.js";
import { get, post, put, del } from "../lib/api.js";
import { navigate } from "../lib/router.js";
import { icon, pageHead, loadingState, errorState, emptyState, field, input, checkbox, toast, errorMessage, confirm, busy, dialog, statusBadge } from "../lib/ui.js";
import { pickMedia, dropzone, uploadFiles } from "../lib/widgets.js";
import { createEditor } from "../lib/editor.js";
import { formatDate } from "../lib/format.js";
import { isAdmin } from "../lib/session.js";
import { loadPredicted, editorScheduling, visibilityButtons, scheduledCounts, changeBadge } from "../lib/schedule.js";

export async function galleryListView(ctx, main) {
  document.title = "Galerie photo — Administration TND";
  replace(main, loadingState());
  let albums, scheduled;
  try {
    [albums, scheduled] = await Promise.all([get("/api/albums"), scheduledCounts("album").catch(() => new Map())]);
  } catch (error) {
    return replace(main, errorState(error, () => galleryListView(ctx, main)));
  }
  const create = () => {
    const title = input({ placeholder: "ICE BOILER v2" });
    const date = input({ type: "date" });
    const ok = h("button", { type: "button", class: "btn btn--primary" }, "Créer l'album");
    const form = h("div", { class: "fields fields--2" }, field({ label: "Titre", control: title, name: "title", required: true }), field({ label: "Date de la soirée", control: date, name: "date", required: true }));
    const d = dialog({ title: "Nouvel album", body: form, actions: [h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Annuler"), ok] });
    ok.addEventListener("click", () => busy(ok, async () => {
      try {
        const album = await post("/api/albums", { title: title.value, date: date.value });
        d.close();
        navigate(`/admin/gallery/${album.id}`);
      } catch (error) {
        if (error.status === 422) Object.entries(error.fields).forEach(([k, v]) => form.querySelector(`[data-field="${k}"]`)?.setError(v));
        else toast(errorMessage(error), "error");
      }
    }));
    title.focus();
  };
  replace(main,
    pageHead({ title: "Galerie photo", subtitle: "Les albums publiés apparaissent sur la page Galerie, classés par année.", actions: [h("button", { type: "button", class: "btn btn--primary", onclick: create }, icon("plus"), "Nouvel album")] }),
    albums.length
      ? h("div", { class: "cards" }, albums.map((a) => h("a", { class: "entity-card", href: `/admin/gallery/${a.id}` },
          a.coverUrl ? h("img", { class: "entity-card__img", src: a.coverUrl, alt: "", loading: "lazy" }) : h("div", { class: "entity-card__img", "aria-hidden": "true" }),
          h("div", { class: "entity-card__body" }, h("span", { class: "entity-card__title" }, a.title), h("span", { class: "small muted" }, `${formatDate(a.date)} · ${a.photoCount} photo(s)`), h("span", { class: "row", style: { gap: "6px" } }, a.published ? statusBadge("published", "Publié") : statusBadge("draft", "Non publié"), scheduled.get(a.id) ? changeBadge(scheduled.get(a.id)) : null),
            scheduled.get(a.id) ? h("span", { class: "small muted" }, scheduled.get(a.id).summary) : null))))
      : emptyState("Aucun album", "Créez un album pour la dernière soirée et ajoutez-y les photos.", h("button", { type: "button", class: "btn btn--primary", onclick: create }, icon("plus"), "Nouvel album")));
}

/**
 * Un album : titre, date, adresse, publication et photos (ordre compris) s'enregistrent ensemble avec
 * « Enregistrer », ou se programment à une date avec « Programmer… » (lib/schedule.js, même moteur que
 * les soirées). « Publier / Masquer à une date… » : seule la visibilité change. ?at=… / ?change=… :
 * formulaire préparé sur l'état prévu à une date (programmation à préparer ou à modifier).
 */
export async function albumView(ctx, main) {
  replace(main, loadingState());
  const id = Number(ctx.params.id);
  let album, predicted;
  try {
    predicted = await loadPredicted("album", id, ctx.query);
    album = await get(`/api/albums/${id}`);
  } catch (error) {
    return replace(main, errorState(error, () => albumView(ctx, main)));
  }
  // État prévu : champs et photos de cette date (les images affichées viennent de la médiathèque).
  const shown = predicted ? predicted.entity : album;
  document.title = `${album.title} — Galerie — Administration TND`;
  const m = { version: album.version, title: shown.title, slug: shown.slug, date: shown.date, published: shown.published, photoIds: [...shown.photoIds], coverMediaId: shown.coverMediaId ?? null, creditUrl: shown.creditUrl || "" };
  const mediaById = new Map([...album.photos, ...(predicted?.entity.photos || [])].map((p) => [p.media.id, p.media]));
  const toPayload = (x) => ({ version: x.version, title: x.title, slug: x.slug, date: x.date, published: x.published, photoIds: x.photoIds, coverMediaId: x.coverMediaId, creditUrl: x.creditUrl });
  const path = `/admin/gallery/${id}`;
  let sched = null;
  /**
   * Rappel au moment de rendre l'album visible (publier, publier à une date, programmer) : photos sans
   * crédit ou sans texte alternatif. Jamais bloquant : « Publier quand même » continue. Promise<boolean>.
   */
  const remindBeforePublish = () => {
    const photos = m.photoIds.map((mid) => mediaById.get(mid)).filter(Boolean);
    const noCredit = photos.filter((p) => !p.credit).length;
    const noAlt = photos.filter((p) => !p.alt).length;
    if (!noCredit && !noAlt) return Promise.resolve(true);
    return new Promise((resolve) => {
      let answer = false;
      const choose = (value) => { answer = value; d.close(); };
      const usage = noCredit ? "nocredit" : "noalt";
      const d = dialog({
        title: "Publier l'album ?",
        body: h("div", { class: "stack" },
          h("ul", {}, noCredit ? h("li", {}, `${noCredit} photo(s) sans crédit (photographe)`) : null, noAlt ? h("li", {}, `${noAlt} photo(s) sans texte alternatif (lecteurs d'écran)`) : null),
          h("p", { class: "small muted" }, "Ce n'est pas obligatoire : l'album peut être publié tel quel et complété ensuite (la mise en ligne suivante mettra le site à jour).")),
        actions: [
          h("a", { class: "btn", href: `/admin/media?album=${id}&usage=${usage}`, onclick: () => choose(false) }, "Compléter d'abord"),
          h("button", { type: "button", class: "btn btn--primary", onclick: () => choose(true) }, "Publier quand même")
        ],
        onClose: () => resolve(answer)
      });
    });
  };
  // Enregistrer qui rend l'album visible : rappel d'abord (puis enregistrement normal).
  const submit = async () => {
    if (m.published && !album.published && !(await remindBeforePublish())) return;
    ed.save();
  };
  const ed = createEditor({
    model: m, toPayload,
    savedLabel: predicted ? "État prévu (rien à programmer)" : undefined,
    onSubmit: predicted ? () => sched.schedule() : submit,
    onSave: async (data) => {
      const saved = await put(`/api/albums/${id}`, data);
      m.version = saved.version;
      toast(saved.published ? "Album enregistré : il sera sur la page Galerie après la mise en ligne." : "Album enregistré (non publié : invisible sur le site).");
      return saved;
    }
  });
  const grid = h("div");
  const uploads = h("div", { class: "uploads" });
  /** Photos modifiées dans le formulaire : enregistrées (ou programmées) avec le reste de l'album. */
  const setPhotos = (ids, message) => {
    m.photoIds = ids;
    // Couverture retirée de l'album : la première photo redevient la couverture (le serveur fait de même).
    if (!ids.includes(m.coverMediaId)) m.coverMediaId = null;
    ed.touch();
    renderGrid();
    if (message) toast(message);
  };
  let dragFrom = null;
  const renderGrid = () => {
    clear(grid);
    if (!m.photoIds.length) return grid.append(emptyState("Album vide", "Importez des photos ou choisissez-les dans la médiathèque."));
    const list = h("ul", { class: "photo-grid", style: { listStyle: "none", padding: 0, margin: 0 } });
    const photos = m.photoIds.map((mid) => mediaById.get(mid) || { id: mid, thumbUrl: `/api/media/${mid}/thumb`, alt: "" });
    // Couverture (page Galerie : carte de l'album, « À la une », en-tête) : la photo choisie, sinon la première.
    const coverId = m.photoIds.includes(m.coverMediaId) ? m.coverMediaId : m.photoIds[0];
    photos.forEach((p, i) => {
      const move = (to) => { const n = [...m.photoIds]; [n[to], n[i]] = [n[i], n[to]]; setPhotos(n); };
      const isCover = p.id === coverId;
      const setCover = () => {
        // La première photo est la couverture par défaut : la choisir revient à ne rien choisir.
        m.coverMediaId = i === 0 ? null : p.id;
        ed.touch();
        renderGrid();
        toast("Photo de couverture choisie : enregistrez (ou programmez) l'album.");
      };
      const li = h("li", { class: `photo-tile${isCover ? " is-cover" : ""}`, draggable: "true" },
        h("img", { src: p.thumbUrl, alt: p.alt || `Photo ${i + 1}`, loading: "lazy" }),
        isCover ? h("span", { class: "photo-tile__badge" }, icon("star"), m.coverMediaId ? "Couverture" : "Couverture (1re photo)") : null,
        h("div", { class: "photo-tile__tools" },
          h("button", { type: "button", class: "btn btn--icon btn--sm", "aria-label": `Utiliser la photo ${i + 1} comme couverture de l'album`, "aria-pressed": String(isCover), title: "Couverture de l'album", disabled: isCover, onclick: setCover }, icon("star")),
          h("button", { type: "button", class: "btn btn--icon btn--sm", "aria-label": `Avancer la photo ${i + 1}`, disabled: i === 0, onclick: () => move(i - 1) }, icon("up")),
          h("button", { type: "button", class: "btn btn--icon btn--sm", "aria-label": `Retirer la photo ${i + 1} de l'album`, onclick: () => setPhotos(m.photoIds.filter((_, j) => j !== i), "Photo retirée (elle reste dans la médiathèque). Enregistrez l'album.") }, icon("trash")),
          h("button", { type: "button", class: "btn btn--icon btn--sm", "aria-label": `Reculer la photo ${i + 1}`, disabled: i === photos.length - 1, onclick: () => move(i + 1) }, icon("down"))));
      li.addEventListener("dragstart", (e) => { dragFrom = i; li.classList.add("is-dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); });
      li.addEventListener("dragend", () => li.classList.remove("is-dragging"));
      li.addEventListener("dragover", (e) => { if (dragFrom !== null) { e.preventDefault(); li.classList.add("is-drop-target"); } });
      li.addEventListener("dragleave", () => li.classList.remove("is-drop-target"));
      li.addEventListener("drop", (e) => {
        e.preventDefault();
        li.classList.remove("is-drop-target");
        if (dragFrom === null || dragFrom === i) return;
        const n = [...m.photoIds];
        const [x] = n.splice(dragFrom, 1);
        n.splice(i, 0, x);
        dragFrom = null;
        setPhotos(n);
      });
      list.append(li);
    });
    grid.append(h("p", { class: "small muted" }, `${photos.length} photo(s). Glissez les photos pour changer l'ordre (ou utilisez les flèches). L'étoile choisit la photo de couverture (carte de l'album sur la page Galerie) ; sans choix, c'est la première.`), list);
  };
  const addPhotos = (media) => {
    for (const x of media) mediaById.set(x.id, x);
    const fresh = media.filter((x) => !m.photoIds.includes(x.id));
    if (fresh.length) setPhotos([...m.photoIds, ...fresh.map((x) => x.id)], `${fresh.length} photo(s) ajoutée(s) : enregistrez (ou programmez) l'album.`);
  };
  const published = checkbox("Album publié (visible sur la page Galerie après la mise en ligne)", { checked: m.published });
  ed.bind("published", published.input);
  const visibility = predicted ? null : visibilityButtons({ type: "album", id, name: () => m.title, isPublic: album.published, confirmFirst: remindBeforePublish, onDone: () => navigate(path, { replace: true, force: true }) });
  append(ed.form, [ed.errors,
    h("section", { class: "card" }, h("div", { class: "fields fields--3" },
      field({ label: "Titre", control: ed.bind("title", input({ value: m.title, maxlength: 120 })), name: "title", required: true }),
      field({ label: "Date", control: ed.bind("date", input({ type: "date", value: m.date })), name: "date", required: true }),
      field({ label: "Identifiant (page galerie-….html)", control: ed.bind("slug", input({ value: m.slug, maxlength: 80 })), name: "slug" }),
      field({ label: "Lien du photographe", control: ed.bind("creditUrl", input({ type: "url", value: m.creditUrl, placeholder: "https://www.instagram.com/compte/" })), name: "creditUrl", wide: true,
        hint: "Instagram ou site du photographe (https://…) : affiché sous son nom sur la page de l'album. Le nom vient du crédit des photos (médiathèque)." }),
      h("div", { class: "field--wide stack" }, published, visibility,
        h("p", { class: "hint" }, "Publier tout de suite : cochez puis « Enregistrer ». À une date : « Publier à une date… » (rien d'autre ne change) ou « Programmer… » (avec les autres modifications du formulaire).")),
      album.events.length ? h("p", { class: "hint field--wide" }, "Lié aux soirées : ", album.events.map((e, i) => [i ? ", " : "", h("a", { href: `/admin/events/${e.id}` }, e.title)]), ". « Voir les photos » apparaît sur leur fiche quand l'album est publié.") : h("p", { class: "hint field--wide" }, "Pour afficher « Voir les photos » sur une fiche, choisissez cet album dans la soirée (même avant de le publier : le lien apparaîtra à sa publication)."))),
    h("section", { class: "card", "aria-labelledby": "album-photos" }, h("div", { class: "card__head" }, h("h2", { id: "album-photos" }, "Photos"), h("p", {}, "Ajouts, retraits et ordre s'enregistrent (ou se programment) avec l'album.")),
      photoInfoReminder(album),
      predicted ? null : dropzone({ onFiles: async (files) => addPhotos(await uploadFiles(files, uploads)), label: "Glissez les photos de la soirée ici ou" }), uploads,
      h("div", { style: { marginTop: "16px" } }, grid)),
    // Barre d'enregistrement en dernier : elle ne passe jamais devant une section qui la suit.
    ed.bar]);
  sched = editorScheduling({ ed, type: "album", id, model: m, toPayload, predicted, path,
    beforeSchedule: (payload) => (payload.published && !album.published ? remindBeforePublish() : true) });
  if (sched.banner) ed.form.prepend(sched.banner);
  const side = h("div", { class: "split__side" }, sched.cards);
  replace(main,
    pageHead({ title: album.title, breadcrumb: [["Galerie photo", "/admin/gallery"], [album.title]],
      actions: [
        predicted ? null : h("button", { type: "button", class: "btn", onclick: async () => { const picked = await pickMedia({ title: "Ajouter des photos", multiple: true }); if (picked?.length) addPhotos(picked); } }, icon("image"), "Depuis la médiathèque"),
        isAdmin() && !predicted ? h("button", { type: "button", class: "btn btn--danger", onclick: async () => {
          if (!(await confirm({ title: "Supprimer l'album ?", message: "Les photos restent dans la médiathèque. L'album disparaîtra de la galerie à la prochaine mise en ligne ; ses programmations sont abandonnées.", confirmLabel: "Supprimer l'album", danger: true }))) return;
          try { await del(`/api/albums/${id}`); toast("Album supprimé."); navigate("/admin/gallery", { force: true }); } catch (error) { toast(errorMessage(error), "error"); }
        } }, icon("trash"), "Supprimer") : null
      ].filter(Boolean) }),
    h("div", { class: "split split--form" }, ed.form, side));
  renderGrid();
  ed.touch();
  return { isDirty: ed.isDirty };
}

/**
 * Rappel : photos de l'album (enregistrées) sans crédit ou sans texte alternatif, avec un lien vers la
 * médiathèque filtrée sur l'album, où « Sélectionner » permet de les saisir une seule fois pour toutes.
 */
function photoInfoReminder(album) {
  const photos = album.photos.map((p) => p.media);
  const noCredit = photos.filter((m) => !m.credit).length;
  const noAlt = photos.filter((m) => !m.alt).length;
  if (!noCredit && !noAlt) return photos.length ? h("p", { class: "small", style: { color: "var(--green)" } }, "✓ Toutes les photos ont un crédit et un texte alternatif.") : null;
  const link = (usage, text) => h("a", { href: `/admin/media?album=${album.id}&usage=${usage}` }, text);
  return h("div", { class: "form-errors", style: { borderColor: "rgba(255, 197, 96, .6)", background: "rgba(255, 197, 96, .08)" }, role: "status" },
    h("strong", {}, "Recommandé : crédits et textes alternatifs des photos"),
    h("ul", {},
      noCredit ? h("li", {}, `${noCredit} photo(s) sans crédit (photographe) — `, link("nocredit", "compléter dans la médiathèque")) : null,
      noAlt ? h("li", {}, `${noAlt} photo(s) sans texte alternatif — `, link("noalt", "compléter dans la médiathèque")) : null),
    h("p", { class: "small muted", style: { margin: "6px 0 0" } }, "Pas obligatoire : l'album peut être publié sans (un rappel s'affiche au moment de le publier). Dans la médiathèque : « Sélectionner », « Les N résultats », puis « Modifier la sélection… » pour saisir une seule fois pour toutes."));
}
