/**
 * Médiathèque : import, recherche, filtres (sans texte alternatif, sans crédit, album), sélection multiple et
 * modification groupée, texte alternatif et crédit, usages, remplacement, suppression.
 */
import { h, replace, debounce } from "../lib/dom.js";
import { get, post, put, del, upload, qs } from "../lib/api.js";
import { icon, pageHead, loadingState, errorState, emptyState, field, input, select, checkbox, toast, errorMessage, confirm, dialog, busy, pagination } from "../lib/ui.js";
import { dropzone, uploadFiles } from "../lib/widgets.js";
import { fileSize, formatDateTime } from "../lib/format.js";
import { can } from "../lib/session.js";

const USAGE_LINKS = { event: "/admin/events/", artist: "/admin/artists/", team: "/admin/team#", album: "/admin/gallery/", timeline: "/admin/histoire#" };

export async function mediaView(ctx, main) {
  document.title = "Médiathèque — Administration TND";
  // Filtres repris de l'adresse (liens des contrôles d'une soirée et des albums : ?usage=nocredit&album=12).
  const state = { q: "", usage: ctx.query.get("usage") || "", storage: "", album: Number(ctx.query.get("album")) || null, sort: "recent", page: 1 };
  const PAGE_SIZE = 60;
  const grid = h("div", { "aria-live": "polite" });
  const uploads = h("div", { class: "uploads" });
  let current = { items: [], total: 0, page: 1, pages: 1 };
  /* ---------- Sélection multiple (comme sur un téléphone : « Sélectionner », puis des cases) ---------- */
  const selected = new Set();
  let selecting = false;
  const selectBar = h("div", { class: "selectbar", role: "region", "aria-label": "Sélection", hidden: true });
  const selectBtn = can("media.write") ? h("button", { type: "button", class: "btn", "aria-pressed": "false", onclick: () => setSelecting(!selecting) }, icon("check"), "Sélectionner") : null;
  const setSelecting = (on) => {
    selecting = on;
    if (!on) selected.clear();
    selectBtn?.setAttribute("aria-pressed", String(on));
    if (selectBtn) selectBtn.lastChild.textContent = on ? "Terminer la sélection" : "Sélectionner";
    render();
  };
  const toggle = (id, on = !selected.has(id)) => {
    if (on) selected.add(id); else selected.delete(id);
    render();
  };
  const renderSelectBar = () => {
    selectBar.hidden = !selecting;
    if (!selecting) return;
    const onPage = current.items.map((m) => m.id);
    const allOnPage = onPage.length && onPage.every((id) => selected.has(id));
    replace(selectBar,
      h("strong", { class: "selectbar__count" }, selected.size ? `${selected.size} image(s) sélectionnée(s)` : "Touchez les images à sélectionner"),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn btn--sm", onclick: () => { onPage.forEach((id) => (allOnPage ? selected.delete(id) : selected.add(id))); render(); } }, allOnPage ? "Désélectionner la page" : "Toute la page"),
        current.total > onPage.length ? h("button", { type: "button", class: "btn btn--sm", onclick: (e) => busy(e.currentTarget, async () => {
          try {
            const { ids } = await get(`/api/media/ids${qs(filterParams())}`);
            ids.forEach((id) => selected.add(id));
            render();
          } catch (error) {
            toast(errorMessage(error), "error");
          }
        }) }, `Les ${current.total} résultats`) : null,
        selected.size ? h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: () => { selected.clear(); render(); } }, "Tout désélectionner") : null,
        h("button", { type: "button", class: "btn btn--sm btn--primary", disabled: !selected.size, onclick: () => bulkDialog([...selected], () => load({ quiet: true })) }, "Modifier la sélection…")));
  };
  const filterParams = () => ({ q: state.q, usage: state.usage, storage: state.storage, album: state.album || "" });
  const tile = (m, i) => {
    const isSelected = selected.has(m.id);
    return h("button", {
      type: "button", class: ["media-tile", selecting && "is-selecting"], "aria-pressed": selecting ? String(isSelected) : null, dataset: { id: String(m.id) },
      onclick: () => (selecting ? toggle(m.id) : openDetail(m.id, nav(i))),
      "aria-label": `${selecting ? (isSelected ? "Désélectionner " : "Sélectionner ") : ""}${m.originalName}${m.alt ? ` — ${m.alt}` : ""}`
    },
      h("img", { src: m.thumbUrl, alt: "", loading: "lazy" }),
      h("span", { class: "media-tile__flags" }, !m.usageCount ? h("span", {}, "Inutilisée") : null, m.needsAlt ? h("span", {}, "Sans alt") : null, m.needsCredit ? h("span", { class: "is-credit" }, "Sans crédit") : null),
      selecting ? h("span", { class: "media-tile__select", "aria-hidden": "true" }, isSelected ? "✓" : "") : h("span", { class: "media-tile__check" }, "✓"),
      h("span", { class: "media-tile__meta" }, h("span", { class: "media-tile__name" }, m.originalName),
        m.credit ? h("span", { class: "media-tile__credit" }, `© ${m.credit}`) : null,
        h("span", { class: "muted" }, `${m.width} × ${m.height} · original ${fileSize(m.size)}${m.usageCount ? ` · ${m.usageCount} usage(s)` : ""}`)));
  };
  /** Navigation de la fenêtre de détail : image précédente / suivante (pages voisines comprises). */
  const nav = (i) => ({
    // Après un enregistrement : grille rafraîchie sur place, focus remis sur la même image (clavier).
    onSaved: async () => {
      const id = current.items[i]?.id;
      await load({ quiet: true });
      grid.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
    },
    next: async () => {
      if (i + 1 < current.items.length) return openDetail(current.items[i + 1].id, nav(i + 1));
      if (current.page < current.pages) { state.page++; await load({ quiet: true }); return current.items[0] && openDetail(current.items[0].id, nav(0)); }
      toast("Dernière image de la liste.");
    },
    prev: async () => {
      if (i > 0) return openDetail(current.items[i - 1].id, nav(i - 1));
      if (current.page > 1) { state.page--; await load({ quiet: true }); const last = current.items.length - 1; return openDetail(current.items[last].id, nav(last)); }
      toast("Première image de la liste.");
    },
    position: `${(current.page - 1) * PAGE_SIZE + i + 1} / ${current.total}`
  });
  const render = () => {
    renderSelectBar();
    if (!current.items.length) return replace(grid, emptyState("Aucune image", state.q || state.usage || state.album ? "Aucune image ne correspond aux filtres." : "Glissez vos affiches et photos dans la zone ci-dessus."));
    replace(grid,
      h("p", { class: "small muted" }, `${current.total} image(s)${state.album ? " de l'album" : ""}`, state.album ? [" · ", h("button", { type: "button", class: "link-btn", onclick: () => { state.album = null; state.page = 1; history.replaceState(null, "", "/admin/media"); load(); } }, "voir toute la médiathèque")] : null),
      h("div", { class: "media-grid" }, current.items.map(tile)),
      current.pages > 1 ? pagination({ page: current.page, pageSize: PAGE_SIZE, total: current.total, onChange: (p) => { state.page = p; load(); window.scrollTo({ top: grid.offsetTop - 80 }); } }) : null);
  };
  /**
   * quiet : rafraîchit sans vider la grille (après un enregistrement) : la page reste à sa position, au
   * lieu de remonter en haut pendant le chargement.
   */
  const load = async ({ quiet = false } = {}) => {
    const y = window.scrollY;
    if (!quiet) replace(grid, loadingState());
    try {
      const data = await get(`/api/media${qs({ ...filterParams(), sort: state.sort, page: state.page, pageSize: PAGE_SIZE })}`);
      current = { ...data, pages: Math.max(1, Math.ceil(data.total / data.pageSize)) };
      if (current.page > current.pages && current.total) { state.page = current.pages; return load({ quiet }); }
      render();
      if (quiet) window.scrollTo({ top: y });
    } catch (error) {
      replace(grid, errorState(error, load));
    }
  };
  const zone = can("media.write") ? dropzone({ onFiles: async (files) => { const created = await uploadFiles(files, uploads); if (created.length) { toast(`${created.length} image(s) importée(s). Pensez au crédit et au texte alternatif (« Sélectionner » pour les saisir une fois pour toutes).`, "success", { timeout: 9000 }); state.page = 1; load(); } } }) : null;
  const usageSelect = select([["", "Toutes"], ["used", "Utilisées"], ["unused", "Inutilisées"], ["noalt", "Sans texte alternatif"], ["nocredit", "Sans crédit (photographe)"]], { value: state.usage, "aria-label": "Filtrer", onchange: (e) => { state.usage = e.target.value; state.page = 1; load(); } });
  replace(main,
    pageHead({ title: "Médiathèque", subtitle: "Affiches, photos de soirées, portraits : importées une fois, réutilisées partout.", actions: [selectBtn].filter(Boolean) }),
    zone, uploads,
    h("div", { class: "toolbar", style: { marginTop: "16px" } },
      h("div", { class: "search" }, icon("search"), input({ type: "search", placeholder: "Rechercher (nom, texte alternatif, crédit)…", "aria-label": "Rechercher une image", oninput: debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 250) })),
      usageSelect,
      select([["", "Toutes origines"], ["upload", "Importées dans le CMS"], ["repo", "Déjà sur le site"]], { "aria-label": "Origine", onchange: (e) => { state.storage = e.target.value; state.page = 1; load(); } }),
      select([["recent", "Plus récentes"], ["oldest", "Plus anciennes"], ["name", "Nom"], ["size", "Poids de l'original"]], { "aria-label": "Trier", onchange: (e) => { state.sort = e.target.value; load(); } })),
    grid,
    selectBar);
  load();
}

/**
 * Modification groupée : chaque champ a sa case « Appliquer ». Seuls les champs cochés sont écrits, sur
 * toutes les images sélectionnées ; les autres informations de chaque image sont conservées.
 */
function bulkDialog(ids, onDone) {
  const credit = input({ maxlength: 120, placeholder: "Ex. Studio Ryū" });
  const alt = input({ maxlength: 300, placeholder: "Ex. Le public d'ICE BOILER v2 sous les lumières bleues" });
  const applyCredit = checkbox("Appliquer ce crédit à toutes les images sélectionnées");
  const applyAlt = checkbox("Appliquer ce texte alternatif à toutes les images sélectionnées");
  // Saisir dans un champ coche sa case : on ne remplace que ce qu'on a choisi de remplacer.
  credit.addEventListener("input", () => { applyCredit.input.checked = true; });
  alt.addEventListener("input", () => { applyAlt.input.checked = true; });
  const ok = h("button", { type: "button", class: "btn btn--primary" }, `Enregistrer pour ${ids.length} image(s)`);
  const d = dialog({
    title: `Modifier ${ids.length} image(s)`,
    wide: true,
    body: h("div", { class: "stack" },
      h("p", { class: "small muted" }, "Seuls les champs cochés sont modifiés. Les autres informations de chaque image (texte alternatif, crédit, nom) restent comme elles sont."),
      h("section", { class: "card stack" }, field({ label: "Crédit (photographe)", control: credit, hint: "Affiché sous les photos : « Crédit photo : <nom> »." }), applyCredit),
      h("section", { class: "card stack" }, field({ label: "Texte alternatif", control: alt, hint: "Le même texte pour toutes : à réserver à des photos semblables. Case cochée et champ vide = texte effacé." }), applyAlt)),
    actions: [h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Annuler"), ok]
  });
  ok.addEventListener("click", () => busy(ok, async () => {
    const body = { ids };
    if (applyCredit.input.checked) body.credit = credit.value;
    if (applyAlt.input.checked) body.alt = alt.value;
    if (!("credit" in body) && !("alt" in body)) return toast("Cochez au moins un champ à appliquer.", "error");
    const cleared = [("credit" in body && !body.credit.trim()) && "le crédit", ("alt" in body && !body.alt.trim()) && "le texte alternatif"].filter(Boolean);
    if (cleared.length && !(await confirm({ title: "Effacer ?", message: `Champ vide : ${cleared.join(" et ")} sera effacé sur ${ids.length} image(s).`, confirmLabel: "Effacer", danger: true }))) return;
    try {
      // Valeurs déjà saisies qui seraient remplacées (ex. photos d'un autre photographe dans la sélection).
      const check = await post("/api/media/bulk", { ...body, preview: true });
      const replaced = [check.overwrite.credit ? `${check.overwrite.credit} image(s) ont déjà un autre crédit` : "", check.overwrite.alt ? `${check.overwrite.alt} image(s) ont déjà un autre texte alternatif` : ""].filter(Boolean);
      if (replaced.length && !(await confirm({ title: "Remplacer des valeurs existantes ?", message: `${replaced.join(" ; ")} : il(s) sera(ont) remplacé(s). Pour les garder, désélectionnez ces images (filtre « Sans crédit » ou « Sans texte alternatif »).`, confirmLabel: "Remplacer quand même", danger: true }))) return;
      const res = await post("/api/media/bulk", body);
      d.close();
      toast(`${res.updated} image(s) mise(s) à jour. Visible sur le site après la mise en ligne.`);
      onDone();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  }));
  credit.focus();
}

/**
 * Fenêtre d'une image. nav : { onSaved, next, prev, position } (liste de la médiathèque). « Enregistrer »
 * ferme la fenêtre et laisse la page où elle était ; « Enregistrer et suivante » enchaîne sur l'image
 * suivante (page suivante comprise) pour traiter une série de photos sans revenir à la grille.
 */
async function openDetail(id, nav = {}) {
  const onChange = () => nav.onSaved?.();
  let m;
  try {
    m = await get(`/api/media/${id}`);
  } catch (error) {
    return toast(errorMessage(error), "error");
  }
  const alt = input({ value: m.alt, maxlength: 300, placeholder: "Ce que montre l'image (pour les lecteurs d'écran et le référencement)" });
  const credit = input({ value: m.credit, maxlength: 120, placeholder: "Nom du ou de la photographe (ex. Studio Ryū)" });
  const name = input({ value: m.originalName, maxlength: 120 });
  const img = h("img", { class: "media-detail__img", src: m.previewUrl, alt: m.alt || "" });
  const usage = h("div");
  const renderUsage = () => replace(usage, m.usage.length
    ? h("ul", { class: "activity" }, m.usage.map((u) => h("li", {}, h("a", { href: `${USAGE_LINKS[u.type] || "#"}${u.id}` }, u.label), h("span", { class: "small muted" }, u.role))))
    : h("p", { class: "muted" }, "Utilisée nulle part."));
  renderUsage();
  const initial = JSON.stringify([m.alt, m.credit, m.originalName]);
  const dirty = () => JSON.stringify([alt.value, credit.value, name.value]) !== initial;
  const persist = async () => {
    if (!dirty()) return true;
    try {
      m = await put(`/api/media/${m.id}`, { alt: alt.value, credit: credit.value, originalName: name.value });
      toast("Informations de l'image enregistrées.");
      onChange();
      return true;
    } catch (error) {
      toast(errorMessage(error), "error");
      return false;
    }
  };
  const save = h("button", { type: "button", class: "btn btn--primary" }, "Enregistrer");
  save.addEventListener("click", () => busy(save, async () => { if (await persist()) d.close(); }));
  const saveNext = nav.next ? h("button", { type: "button", class: "btn btn--primary" }, "Enregistrer et suivante →") : null;
  saveNext?.addEventListener("click", () => busy(saveNext, async () => {
    if (!(await persist())) return;
    d.close();
    nav.next();
  }));
  const prev = nav.prev ? h("button", { type: "button", class: "btn", "aria-label": "Image précédente", onclick: async () => {
    if (dirty() && !(await confirm({ title: "Modifications non enregistrées", message: "Passer à l'image précédente sans enregistrer ?", confirmLabel: "Continuer sans enregistrer", danger: true }))) return;
    d.close();
    nav.prev();
  } }, "← Précédente") : null;
  const replaceInput = h("input", { type: "file", accept: "image/*", class: "sr-only" });
  replaceInput.addEventListener("change", async () => {
    const file = replaceInput.files[0];
    replaceInput.value = "";
    if (!file) return;
    if (m.usage.length && !(await confirm({ title: "Remplacer l'image ?", message: `La nouvelle image remplacera celle-ci partout où elle est utilisée (${m.usage.length} usage(s)), à la prochaine mise en ligne.`, confirmLabel: "Remplacer" }))) return;
    try {
      m = await upload(`/api/media/${m.id}/file`, file, { method: "PUT" });
      img.src = m.previewUrl;
      renderUsage();
      toast("Image remplacée.");
      onChange();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  });
  const remove = h("button", { type: "button", class: "btn btn--danger", disabled: m.usage.length > 0, title: m.usage.length ? "Retirez-la d'abord des fiches qui l'utilisent" : "" }, icon("trash"), "Supprimer");
  remove.addEventListener("click", async () => {
    if (!(await confirm({ title: "Supprimer l'image ?", message: "Elle sera retirée de la médiathèque et du site à la prochaine mise en ligne. Action irréversible.", confirmLabel: "Supprimer", danger: true }))) return;
    try {
      await del(`/api/media/${m.id}`);
      d.close();
      toast("Image supprimée.");
      onChange();
    } catch (error) {
      toast(errorMessage(error), "error");
    }
  });
  const d = dialog({
    title: nav.position ? `${m.originalName} (${nav.position})` : m.originalName,
    wide: true,
    body: h("div", { class: "media-detail" },
      h("div", {}, img,
        h("p", { class: "small muted", style: { marginTop: "8px" } }, `${m.width} × ${m.height} px · ${m.mime} · ${m.storage === "repo" ? `déjà sur le site (${m.repoPath})` : "importée dans le CMS"} · ajoutée le ${formatDateTime(m.createdAt)}`),
        // Poids : l'original est conservé tel quel sur le serveur (archive, jamais publié) ; le site reçoit
        // des versions WebP redimensionnées, calculées automatiquement.
        h("p", { class: "small", style: { margin: "4px 0 0" } },
          h("strong", {}, "Original : "), fileSize(m.size), m.storage === "upload" ? " (conservé sur le serveur, jamais publié)" : "",
          m.publishedSize ? [" · ", h("strong", {}, "Sur le site : "), `${fileSize(m.publishedSize)} (WebP, 1800 px max)`] : null)),
      h("div", { class: "stack" },
        field({ label: "Texte alternatif", control: alt, hint: "Décrivez l'image en une phrase. Laissez vide pour une image décorative." }),
        field({ label: "Crédit", control: credit, hint: "Affiché sous les photos de la soirée et de la galerie : « Crédit photo : <nom> »." }),
        field({ label: "Nom", control: name }),
        h("h3", {}, "Utilisée dans"), usage,
        m.usage.length ? h("p", { class: "hint" }, "Une image utilisée ne peut pas être supprimée : remplacez-la ou retirez-la des fiches.") : null)),
    actions: [
      can("media.delete") ? remove : null,
      can("media.write") ? h("button", { type: "button", class: "btn", onclick: () => replaceInput.click() }, "Remplacer le fichier…") : null,
      replaceInput,
      h("span", { class: "spacer" }),
      nav.position ? h("span", { class: "small muted media-nav" }, nav.position) : null,
      prev,
      h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Fermer"),
      can("media.write") ? save : null,
      can("media.write") ? saveNext : null
    ].filter(Boolean)
  });
}
