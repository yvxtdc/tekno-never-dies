/**
 * Construit les données du site public à partir de la base, au format exact des modules
 * js/data/*.js que lisent les pages et les outils existants (aucun changement de rendu).
 *
 *  mode "public"  : contenus publiés (soirées publiées ou annulées, albums et membres publiés) ;
 *  mode "preview" : idem + soirées demandées (brouillons ou programmées, montrées dans leur propre aperçu).
 *                   Les autres soirées programmées n'y figurent pas (pas encore en ligne : l'aperçu
 *                   « état prévu à une date » les montre) ; includeScheduled: true les ajoute.
 *                   Les albums non publiés n'y figurent pas non plus : l'aperçu montre la galerie (et les
 *                   liens « Voir les photos ») telle qu'elle sera en ligne.
 */
import { fromJson } from "../db/index.mjs";
import { artistKey } from "../services/slug.mjs";
import { frenchRange, frenchTime } from "../services/timeutil.mjs";
import { venuePlace } from "../services/venues.mjs";
import { exportPath, mediaVariants, VARIANTS } from "../services/media.mjs";
import { richTextToHtml } from "../services/richtext.mjs";
import { translatableTexts } from "../services/events.mjs";
import { translatableSources } from "../services/translations.mjs";
import { exportInfo, infoTranslatableTexts } from "../services/site-info.mjs";
import { exportTeaser } from "../services/teaser.mjs";
import { audioExportPath, getAudioRow } from "../services/audio.mjs";
import { exportTimeline, timelineTexts } from "../services/timeline.mjs";
import { exportTicket, exportContest, normalizeTicket, sortTickets } from "../services/tickets.mjs";

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

export function buildSiteData(db, { mode = "public", includeEventIds = [], includeScheduled = false } = {}) {
  const files = new Map(); // chemin publié -> { media, variant }
  const audioFiles = new Map(); // chemin publié -> ligne audio_files (extraits des soirées)
  const mediaById = new Map();
  const mediaRow = (id) => {
    if (!id) return null;
    if (!mediaById.has(id)) mediaById.set(id, db.get("SELECT * FROM media WHERE id = ?", id));
    return mediaById.get(id);
  };
  /** Chemin publié d'un média : image du dépôt telle quelle, sinon variante optimisée. */
  const ref = (id, variant) => {
    const media = mediaRow(id);
    if (!media) return "";
    if (media.storage === "repo") {
      if (variant === "gallery_thumb") return mediaVariants(media).thumb || media.repo_path;
      if (variant === "gallery_full") return mediaVariants(media).full || "";
      return media.repo_path;
    }
    const p = exportPath(media, variant);
    files.set(p, { media, variant });
    return p;
  };

  /* ---------- Soirées ---------- */
  const statuses = mode === "preview" && includeScheduled ? ["published", "cancelled", "scheduled"] : ["published", "cancelled"];
  const include = new Set(includeEventIds.map(Number));
  const rows = db
    .all(`SELECT * FROM events WHERE status IN (${statuses.map(() => "?").join(",")}) OR id IN (${[...include].map(() => "?").join(",") || "NULL"}) ORDER BY date DESC, id DESC`, ...statuses, ...include);
  const albums = new Map(db.all("SELECT * FROM gallery_albums").map((a) => [a.id, a]));
  const usedArtistIds = new Set();
  const events = rows.map((e) => {
    const venue = e.venue_id ? db.get("SELECT * FROM venues WHERE id = ?", e.venue_id) : null;
    const slots = db.all("SELECT * FROM lineup_slots WHERE event_id = ? ORDER BY position", e.id);
    const lineup = slots.map((s) => {
      const artists = db.all("SELECT a.id, a.name, a.mystery FROM lineup_slot_artists la JOIN artists a ON a.id = la.artist_id WHERE la.slot_id = ? ORDER BY la.position", s.id);
      artists.forEach((a) => usedArtistIds.add(a.id));
      const slot = { name: s.label || artists.map((a) => a.name).join(" B2B ") };
      if (s.style) slot.style = s.style;
      if (s.start_time) slot.time = frenchRange(s.start_time, s.end_time);
      // Artiste mystère : place à gagner (DJ Contest), le nom ouvre la fenêtre de participation.
      if (artists.some((a) => a.mystery)) slot.contest = true;
      return slot;
    });
    const photos = db.all("SELECT * FROM event_photos WHERE event_id = ? ORDER BY position", e.id).map((p) => {
      const media = mediaRow(p.media_id);
      const photo = { src: ref(p.media_id, "web") };
      if (p.caption) photo.caption = p.caption;
      if (media?.alt) photo.alt = media.alt;
      // Crédit saisi dans la médiathèque : affiché sous les photos (js/components/photo-credit.js).
      if (media?.credit) photo.credit = media.credit;
      return photo;
    });
    // Format de js/data/events.js : les champs facultatifs vides sont omis, pas exportés vides. L'aller-retour
    // import → export (verifyRoundtrip, cms/test/export.test.mjs) compare ces valeurs ; un champ ajouté ici
    // doit aussi être relu par export/import-repo.mjs.
    const ev = {
      slug: e.slug,
      title: e.title,
      date: e.date,
      ...(e.date_precision === "month" ? { datePrecision: "month" } : {}),
      time: frenchRange(e.start_time, e.end_time),
      place: venuePlace(venue),
      ...(e.price ? { price: e.price } : {}),
      ...(e.age ? { age: e.age } : {}),
      ticketUrl: e.ticket_url,
      ...(() => {
        const tickets = sortTickets(fromJson(e.tickets, []).map(normalizeTicket));
        return tickets.length ? { tickets: tickets.map(exportTicket) } : {};
      })(),
      flyer: ref(e.flyer_media_id, "flyer"),
      // Texte alternatif de l'affiche (médiathèque) : sinon le site écrit « Flyer de <nom> ».
      ...(mediaRow(e.flyer_media_id)?.alt ? { flyerAlt: mediaRow(e.flyer_media_id).alt } : {}),
      cover: ref(e.cover_media_id, "web"),
      genres: fromJson(e.genres, []),
      description: e.description,
      practical: fromJson(e.practical, []),
      lineup
    };
    if (lineup.some((s) => s.contest)) {
      const contest = exportContest(fromJson(e.contest, {}));
      if (Object.keys(contest).length) ev.contest = contest;
    }
    if (e.about_kicker || e.about_title || e.about_text || photos.length) {
      ev.about = {};
      if (e.about_kicker) ev.about.kicker = e.about_kicker;
      if (e.about_title) ev.about.title = e.about_title;
      if (e.about_text) ev.about.text = e.about_text;
      if (photos.length) ev.about.photos = photos;
    }
    if (venue && venue.lat != null && venue.lon != null) {
      ev.venue = { lat: venue.lat, lon: venue.lon };
      if (!venue.precise) ev.venue.precise = false;
      if (venue.map_span_km) ev.venue.span = venue.map_span_km;
    }
    const album = e.gallery_album_id ? albums.get(e.gallery_album_id) : null;
    // Album non publié : ni lien sur la fiche, ni dans l'aperçu (il ne serait pas en ligne).
    if (album?.published) ev.gallerySlug = album.slug;
    // Extrait audio facultatif (page Événements, « Écouter un extrait ») : relu par export/import-repo.mjs.
    const audio = getAudioRow(db, e.audio_id);
    if (audio) {
      ev.audio = audioExportPath(audio, e.slug);
      if (audio.storage === "upload") audioFiles.set(ev.audio, audio);
    }
    // Visuel du billet (page Événements) : photo ou illustration choisie, relu par export/import-repo.mjs
    if (e.pass_media_id && ref(e.pass_media_id, "web")) ev.passPhoto = ref(e.pass_media_id, "web");
    else if (e.pass_scene) ev.passScene = e.pass_scene;
    if (e.status === "cancelled") ev.cancelled = true;
    if (e.doors_time) ev.doors = frenchTime(e.doors_time);
    const links = fromJson(e.links, []);
    if (links.length) ev.links = links;
    if (e.seo_title || e.seo_description) {
      ev.seo = {};
      if (e.seo_title) ev.seo.title = e.seo_title;
      if (e.seo_description) ev.seo.description = e.seo_description;
    }
    if (mode === "preview" && !["published", "cancelled"].includes(e.status)) ev.previewStatus = e.status;
    return ev;
  });
  const exportedIds = new Set(rows.map((r) => r.id));
  const eventRedirects = {};
  for (const r of db.all("SELECT r.old_slug, e.slug, e.id FROM event_redirects r JOIN events e ON e.id = r.event_id ORDER BY r.old_slug")) {
    if (exportedIds.has(r.id)) eventRedirects[r.old_slug] = r.slug;
  }

  /* ---------- Artistes ---------- */
  const ARTISTS = {};
  const ARTIST_STYLES = {};
  const ARTIST_PHOTOS = {};
  const artistRows = db.all("SELECT * FROM artists ORDER BY name COLLATE NOCASE").filter((a) => !a.archived || usedArtistIds.has(a.id));
  for (const a of artistRows) {
    // Artiste mystère (DJ Contest) : pas de lien Instagram, le site ouvre la fenêtre de participation.
    if (a.instagram_url && !a.mystery) ARTISTS[a.name] = a.instagram_url;
    if (a.styles) ARTIST_STYLES[a.name] = a.styles;
    if (a.photo_media_id) ARTIST_PHOTOS[artistKey(a.name)] = ref(a.photo_media_id, "square");
  }

  /* ---------- FAQ ---------- */
  const FAQ = db.all("SELECT * FROM faq_items WHERE published = 1 ORDER BY position, id").map((f) => ({
    q: f.question,
    a: richTextToHtml(f.answer),
    category: f.category,
    ...(f.needs_validation ? { needsValidation: true } : {})
  }));

  /* ---------- Équipe ---------- */
  const TEAM = db.all("SELECT * FROM team_members WHERE published = 1 ORDER BY position, id").map((m) => ({
    slug: m.slug,
    demo: Boolean(m.demo),
    name: m.name,
    role: m.role,
    photo: ref(m.photo_media_id, "portrait"),
    tags: fromJson(m.tags, []),
    extra: Object.fromEntries(fromJson(m.extra, [])),
    bio: m.bio,
    // Mise en page de la carte (js/components/team-layout.js) ; absente = mise en page par défaut.
    // Relue par export/import-repo.mjs (aller-retour identique).
    ...(m.layout ? { layout: fromJson(m.layout, null) } : {})
  }));

  /* ---------- Galerie ---------- */
  const byYear = new Map();
  for (const album of db.all("SELECT * FROM gallery_albums WHERE published = 1 ORDER BY date DESC, id DESC")) {
    const photos = db.all("SELECT media_id FROM gallery_photos WHERE album_id = ? ORDER BY position", album.id).map(({ media_id }) => {
      const media = mediaRow(media_id);
      const photo = { src: ref(media_id, "web"), thumb: ref(media_id, "gallery_thumb") };
      const full = ref(media_id, "gallery_full");
      if (full) photo.full = full;
      const { w, h } = media.storage === "repo" ? { w: media.width, h: media.height } : fitted(media, VARIANTS.web.resize.width);
      photo.w = w;
      photo.h = h;
      // Texte alternatif et crédit de la médiathèque (sans texte alternatif, le site écrit « Album, photo 12 sur 106 »).
      if (media.alt) photo.alt = media.alt;
      if (media.credit) photo.credit = media.credit;
      return photo;
    });
    if (!photos.length) continue;
    const year = Number(album.date.slice(0, 4));
    if (!byYear.has(year)) byYear.set(year, []);
    // Photo de couverture choisie : son numéro dans l'album (1 = la première). Absente : la première
    // photo sert de couverture (page Galerie, js/pages/galerie.js). Lien du photographe (creditUrl) : seulement
    // s'il est saisi. Relus par export/import-repo.mjs.
    const coverAt = album.cover_media_id ? db.all("SELECT media_id FROM gallery_photos WHERE album_id = ? ORDER BY position", album.id).findIndex((r) => r.media_id === album.cover_media_id) : -1;
    byYear.get(year).push({ title: album.title, eventSlug: album.slug, ...(coverAt > 0 ? { cover: coverAt + 1 } : {}), ...(album.credit_url ? { creditUrl: album.credit_url } : {}), photos });
  }
  const GALLERY = [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([year, list]) => ({ year, events: list }));

  /* ---------- Traductions des contenus ---------- */
  const exportedTexts = new Set([
    ...rows.flatMap((e) =>
      translatableTexts({
        description: e.description, price: e.price, age: e.age, practical: fromJson(e.practical, []),
        tickets: fromJson(e.tickets, []), contest: fromJson(e.contest, {}),
        aboutKicker: e.about_kicker, aboutTitle: e.about_title, aboutText: e.about_text, seoDescription: e.seo_description,
        photos: db.all("SELECT caption FROM event_photos WHERE event_id = ?", e.id)
      })
    ),
    ...FAQ.map((f) => norm(f.q)),
    ...db.all("SELECT answer FROM faq_items WHERE published = 1").map((f) => norm(f.answer)),
    ...TEAM.flatMap((m) => [m.role, m.bio, ...m.tags, ...Object.entries(m.extra).flat()].map(norm)),
    ...infoTranslatableTexts(db).map(norm),
    ...timelineTexts(db, { publishedOnly: true }).map(norm)
  ]);
  const rich = new Set(translatableSources(db).filter((s) => s.rich).map((s) => s.source));
  const translations = { de: {}, en: {} };
  for (const t of db.all("SELECT source, lang, text FROM translations ORDER BY source")) {
    if (!exportedTexts.has(t.source)) continue;
    // Texte enrichi (réponses de FAQ) : sur le site, un paragraphe avec liens ou gras a pour clé son HTML
    // (js/i18n/i18n.js) ; la source et la traduction sont donc converties comme à l'export de la FAQ.
    if (rich.has(t.source)) translations[t.lang][norm(richTextToHtml(t.source))] = richTextToHtml(t.text);
    else translations[t.lang][t.source] = t.text;
  }

  /* ---------- Infos de l'association (js/data/association.js) ---------- */
  const ASSOCIATION = exportInfo(db);

  /* ---------- Notre histoire (js/data/histoire.js) ---------- */
  const HISTORY = exportTimeline(db, ref);

  /* ---------- Teasing de la prochaine soirée (js/data/teaser.js) ---------- */
  const TEASER = exportTeaser(db);

  return { events, eventRedirects, ARTISTS, ARTIST_STYLES, ARTIST_PHOTOS, FAQ, TEAM, GALLERY, HISTORY, ASSOCIATION, TEASER, translations, files, audioFiles };
}

/** Dimensions d'une image réduite pour tenir dans max × max (sans agrandissement), comme sharp. */
function fitted(media, max) {
  const scale = Math.min(1, max / Math.max(media.width, media.height));
  return { w: Math.round(media.width * scale), h: Math.round(media.height * scale) };
}
