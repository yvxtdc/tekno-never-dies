/** Démarrage de l'administration : session, structure, navigation, routes. */
import { h, replace, append } from "./lib/dom.js";
import { get, post, put, setCsrf, setUnauthorizedHandler, ApiError } from "./lib/api.js";
import { route, start, navigate } from "./lib/router.js";
import { icon, toast, field, input, busy, showFieldErrors, errorMessage, avatar } from "./lib/ui.js";
import { LANGS, lang, rememberLang, loadDictionary, startTranslating, chooseLoginLang, takeChosenLang } from "./lib/i18n.js";
import { session, setSession, can } from "./lib/session.js";
import { dashboardView } from "./views/dashboard.js";
import { eventsListView } from "./views/events-list.js";
import { eventEditView } from "./views/event-edit.js";
import { artistsListView, artistEditView } from "./views/artists.js";
import { venuesListView, venueEditView } from "./views/venues.js";
import { mediaView } from "./views/media.js";
import { galleryListView, albumView } from "./views/gallery.js";
import { faqView } from "./views/faq.js";
import { teamView } from "./views/team.js";
import { translationsView } from "./views/translations.js";
import { publishView } from "./views/publish.js";
import { scheduleView } from "./views/schedule.js";
import { healthView } from "./views/health.js";
import { lifecycleView } from "./views/lifecycle.js";
import { statsView } from "./views/stats.js";
import { usersView, auditView, backupsView } from "./views/admin.js";
import { accountView } from "./views/account.js";
import { settingsView, applyDisplayPreferences, FLAGS } from "./views/settings.js";
import { watchPublishStatus } from "./lib/publish-status.js";
import { siteInfoView } from "./views/site-info.js";
import { timelineView } from "./views/timeline.js";
import { teaserView } from "./views/teaser.js";

const app = document.getElementById("app");

const NAV = [
  [null, [["Tableau de bord", "/admin", "dashboard"]]],
  ["Programmation", [["Soirées", "/admin/events", "events"], ["Teasing", "/admin/teasing", "teaser"], ["Suivi des soirées", "/admin/suivi", "tasks"], ["Artistes", "/admin/artists", "artists"], ["Lieux", "/admin/venues", "venues"]]],
  // Infos de l'association : un contenu du site comme les autres (coordonnées, mentions légales).
  ["Contenus", [["Médiathèque", "/admin/media", "media"], ["Galerie photo", "/admin/gallery", "gallery"], ["FAQ", "/admin/faq", "faq"], ["Équipe", "/admin/team", "team"], ["Notre histoire", "/admin/histoire", "history"], ["Infos de l'association", "/admin/association", "info"], ["Traductions", "/admin/translations", "translate"]]],
  ["Site", [["Programmations", "/admin/schedule", "clock"], ["Mise en ligne", "/admin/publish", "publish"]]],
  // Suivi du site et du CMS, et réglages personnels (langue, affichage).
  ["Paramètres", [["Statistiques", "/admin/stats", "chart"], ["Santé du CMS", "/admin/health", "pulse"], ["Préférences", "/admin/settings", "settings"]]],
  ["Administration", [["Comptes", "/admin/users", "users", "users.manage"], ["Journal d'activité", "/admin/audit", "audit", "audit.read"], ["Sauvegardes", "/admin/backups", "backup", "backups.manage"]]]
];

function layout() {
  const main = h("main", { id: "main", class: "main", tabindex: "-1" });
  const shell = h("div", { class: "layout" });
  const closeNav = () => shell.classList.remove("nav-open");
  const nav = h("nav", { class: "nav", "aria-label": "Navigation de l'administration" });
  for (const [group, items] of NAV) {
    const visible = items.filter(([, , , perm]) => !perm || can(perm));
    if (!visible.length) continue;
    if (group) nav.append(h("p", { class: "nav__group" }, group));
    for (const [label, href, ic] of visible) nav.append(h("a", { href, onclick: closeNav }, icon(ic), h("span", {}, label)));
  }
  const user = session.user;
  const sidebar = h("aside", { class: "sidebar", id: "sidebar" },
    h("a", { class: "brand", href: "/admin" }, h("span", { class: "brand__logo", "aria-hidden": "true" }), h("span", {}, h("span", { class: "brand__name" }, "Tekno Never Dies"), h("span", { class: "brand__sub" }, "Administration"))),
    nav,
    h("div", { class: "sidebar__foot" },
      h("a", { href: "/admin/account", class: "me", onclick: closeNav, "aria-label": "Mon compte" },
        avatar(user, { className: "me__avatar" }),
        h("span", {}, h("span", { class: "me__name" }, user.name), h("span", { class: "me__role", style: { display: "block" } }, user.roleLabel))),
      h("a", { class: "btn btn--sm btn--ghost", href: "/preview/site/", target: "_blank", rel: "noopener" }, icon("eye"), "Aperçu du site"),
      h("button", { type: "button", class: "btn btn--sm btn--ghost", onclick: logout }, icon("logout"), "Se déconnecter")));
  const menuButton = h("button", { type: "button", class: "btn btn--icon btn--ghost topbar__menu", "aria-label": "Ouvrir le menu", "aria-controls": "sidebar", onclick: () => shell.classList.toggle("nav-open") }, icon("menu"));
  const topbar = h("div", { class: "topbar" },
    menuButton,
    h("a", { class: "brand", href: "/admin" }, h("span", { class: "brand__logo", "aria-hidden": "true" }), h("span", { class: "brand__name" }, "TND · Admin")));
  // Pastille « Mise en ligne » : modifications en attente, mise en ligne en cours, échec (lib/publish-status.js)
  watchPublishStatus({ link: nav.querySelector('a[href="/admin/publish"]'), menuButton });
  shell.addEventListener("click", (e) => { if (e.target === shell) closeNav(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeNav(); });
  append(shell, [sidebar, h("div", {}, topbar, main)]);
  document.addEventListener("route:change", () => {
    const path = location.pathname.replace(/\/+$/, "") || "/admin";
    nav.querySelectorAll("a").forEach((a) => {
      const href = a.getAttribute("href");
      const active = href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  });
  return { shell, main };
}

async function logout() {
  try {
    await post("/api/auth/logout");
  } catch { /* session déjà fermée */ }
  location.href = "/admin/login";
}

/* ---------- Connexion ---------- */
function loginView() {
  document.title = "Connexion — Administration Tekno Never Dies";
  const email = input({ type: "email", name: "email", autocomplete: "username", required: true, autofocus: true });
  const password = input({ type: "password", name: "password", autocomplete: "current-password", required: true });
  const errors = h("div", { class: "form-errors", hidden: true, role: "alert" });
  const submit = h("button", { type: "submit", class: "btn btn--primary" }, "Se connecter");
  const form = h("form", { class: "stack", novalidate: true },
    errors,
    field({ label: "Adresse e-mail", control: email, name: "email" }),
    field({ label: "Mot de passe", control: password, name: "password" }),
    submit);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    busy(submit, async () => {
      try {
        const data = await post("/api/auth/login", { email: email.value, password: password.value });
        setSession(data);
        // Langue choisie sur cet écran : elle devient celle du compte (sinon : la langue du compte).
        const chosen = takeChosenLang();
        if (chosen && chosen !== data.user.preferences?.lang) {
          try {
            await put("/api/auth/preferences", { lang: chosen });
          } catch { /* la connexion reste valable ; la langue du compte s'appliquera */ }
        }
        const next = new URLSearchParams(location.search).get("next");
        // Retour à la page demandée (même origine, administration ou aperçu uniquement).
        const target = next && /^\/(admin|preview)\//.test(next) && !next.startsWith("//") ? next : "/admin";
        if (target.startsWith("/preview/")) location.href = target;
        else boot(target);
      } catch (error) {
        password.value = "";
        if (error instanceof ApiError && error.status === 422) showFieldErrors(form, error.fields);
        else {
          errors.hidden = false;
          replace(errors, errorMessage(error));
          errors.focus?.();
        }
      }
    });
  });
  replace(app, h("main", { class: "auth", id: "main" },
    h("div", { class: "auth__card" },
      h("div", { class: "auth__logo", role: "img", "aria-label": "Logo Tekno Never Dies" }),
      h("h1", {}, "Administration"),
      h("p", { class: "auth__sub" }, "Tekno Never Dies · accès réservé à l'équipe"),
      form),
    // Langue de l'écran de connexion et de l'administration qui suit (noms dans leur propre langue).
    h("nav", { class: "auth__langs", "aria-label": "Langue de l'interface" },
      LANGS.map((l) => h("button", {
        type: "button",
        lang: l.code,
        translate: "no",
        "aria-pressed": String(l.code === lang),
        onclick: () => {
          if (l.code === lang) return;
          chooseLoginLang(l.code);
          location.reload();
        }
      }, h("img", { src: FLAGS[l.code], alt: "", width: 18, height: 12 }), l.label)))));
  app.removeAttribute("aria-busy");
  app.className = "";
}

/** Mot de passe temporaire : changement obligatoire avant tout le reste. */
function forcedPasswordView() {
  const current = input({ type: "password", autocomplete: "current-password" });
  const next = input({ type: "password", autocomplete: "new-password" });
  const confirmInput = input({ type: "password", autocomplete: "new-password" });
  const submit = h("button", { type: "submit", class: "btn btn--primary" }, "Enregistrer mon mot de passe");
  const form = h("form", { class: "stack", novalidate: true },
    field({ label: "Mot de passe temporaire", control: current, name: "currentPassword" }),
    field({ label: "Nouveau mot de passe", control: next, name: "newPassword", hint: "12 caractères minimum. Une phrase de plusieurs mots est idéale." }),
    field({ label: "Confirmer le nouveau mot de passe", control: confirmInput, name: "confirm" }),
    submit);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (next.value !== confirmInput.value) return showFieldErrors(form, { confirm: "Les deux mots de passe ne correspondent pas." });
    busy(submit, async () => {
      try {
        await post("/api/auth/password", { currentPassword: current.value, newPassword: next.value });
        toast("Mot de passe enregistré. Bienvenue !");
        boot("/admin");
      } catch (error) {
        if (error.status === 422) showFieldErrors(form, error.fields);
        else toast(errorMessage(error), "error");
      }
    });
  });
  replace(app, h("main", { class: "auth", id: "main" },
    h("div", { class: "auth__card" },
      h("div", { class: "auth__logo", "aria-hidden": "true" }),
      h("h1", {}, "Nouveau mot de passe"),
      h("p", { class: "auth__sub" }, `Bonjour ${session.user.name} : choisissez votre mot de passe personnel pour continuer.`),
      form)));
  app.className = "";
}

function notFound(main) {
  replace(main, h("div", { class: "state" }, h("h1", {}, "Page introuvable"), h("p", {}, "Cette page de l'administration n'existe pas."), h("a", { class: "btn", href: "/admin" }, "Retour au tableau de bord")));
}

/** Recharge déjà tentée pour cette langue (navigateur qui ne garde rien) : on ne boucle pas. */
function reloadedFor(code) {
  try {
    if (sessionStorage.getItem("tnd-admin-lang-reload") === code) return true;
    sessionStorage.setItem("tnd-admin-lang-reload", code);
    return false;
  } catch {
    return true;
  }
}

let started = false;
async function boot(target) {
  let data;
  try {
    data = await get("/api/auth/session");
  } catch (error) {
    if (error.status === 401 || error.status === 0) {
      if (location.pathname !== "/admin/login") {
        const next = location.pathname + location.search;
        history.replaceState(null, "", `/admin/login${next !== "/admin/" && next !== "/admin" ? `?next=${encodeURIComponent(next)}` : ""}`);
      }
      if (error.status === 0) toast(errorMessage(error), "error");
      return loginView();
    }
    throw error;
  }
  setSession(data);
  // Langue du compte différente de celle du navigateur (autre appareil, premier passage) : on la retient
  // et on recharge une fois, pour que tout (dates comprises) démarre dans la bonne langue.
  // (Adresse demandée fixée avant : après la connexion, le rechargement y mène directement.)
  if (target) history.replaceState(null, "", target);
  if (location.pathname === "/admin/login") history.replaceState(null, "", "/admin");
  const wanted = session.user.preferences?.lang || "fr";
  if (wanted !== lang && rememberLang(wanted) && !reloadedFor(wanted)) return location.reload();
  applyDisplayPreferences(session.user.preferences);
  if (session.user.mustChangePassword) return forcedPasswordView();
  const { shell, main } = layout();
  replace(app, shell);
  app.className = "";
  app.removeAttribute("aria-busy");
  if (!started) {
    started = true;
    registerRoutes();
  }
  start(main, { notFound });
}

function registerRoutes() {
  route("/admin", dashboardView);
  route("/admin/events", eventsListView);
  route("/admin/events/new", (ctx, el) => eventEditView({ ...ctx, params: { id: "new" } }, el));
  route("/admin/events/:id", eventEditView);
  route("/admin/artists", artistsListView);
  route("/admin/artists/:id", artistEditView);
  route("/admin/venues", venuesListView);
  route("/admin/venues/:id", venueEditView);
  route("/admin/media", mediaView);
  route("/admin/gallery", galleryListView);
  route("/admin/gallery/:id", albumView);
  route("/admin/faq", faqView);
  route("/admin/team", teamView);
  route("/admin/translations", translationsView);
  route("/admin/publish", publishView);
  route("/admin/association", siteInfoView);
  route("/admin/histoire", timelineView);
  route("/admin/teasing", teaserView);
  route("/admin/schedule", scheduleView);
  route("/admin/health", healthView);
  route("/admin/suivi", lifecycleView);
  route("/admin/stats", statsView);
  route("/admin/users", usersView);
  route("/admin/audit", auditView);
  route("/admin/backups", backupsView);
  route("/admin/account", accountView);
  route("/admin/settings", settingsView);
}

// Session expirée pendant l'utilisation : retour à la connexion, puis à la page en cours.
let redirecting = false;
setUnauthorizedHandler(() => {
  if (redirecting) return;
  redirecting = true;
  toast("Votre session a expiré : reconnectez-vous.", "warn");
  setTimeout(() => { location.href = `/admin/login?next=${encodeURIComponent(location.pathname + location.search)}`; }, 1200);
});

// Raccourci global : Ctrl/Cmd + S enregistre le formulaire ouvert.
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    const save = document.querySelector("[data-save-shortcut]");
    if (save) {
      e.preventDefault();
      save.click();
    }
  }
});

// Colonne de droite des fiches (.split__side, css/admin.css) : quand elle dépasse de l'écran, la molette la
// fait défiler sans jamais passer à la page (is-scrollable : overscroll-behavior: contain). Décidé à l'entrée
// de la souris (son contenu change : cartes chargées après coup, sections dépliées) ; une colonne qui tient
// à l'écran laisse la molette faire défiler la page.
document.addEventListener("pointerover", (e) => {
  const side = e.target.closest?.(".split__side");
  if (side) side.classList.toggle("is-scrollable", side.scrollHeight > side.clientHeight + 1);
});

export { navigate, setCsrf };
// Dictionnaire de la langue choisie (lib/i18n.js) avant le premier affichage ; s'il manque : français.
loadDictionary().catch((error) => console.error(error)).then(startTranslating).then(() => boot()).catch((error) => {
  console.error(error);
  replace(app, h("div", { class: "state state--error" }, h("h1", {}, "Erreur de chargement"), h("p", {}, errorMessage(error)), h("button", { class: "btn", onclick: () => location.reload() }, "Recharger")));
});
