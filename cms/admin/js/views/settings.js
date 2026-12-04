/**
 * Préférences : réglages personnels de l'interface, enregistrés avec le compte (PUT /api/auth/preferences)
 * et donc retrouvés sur tous les appareils. Langue (français par défaut, allemand, anglais : lib/i18n.js),
 * taille du texte, animations réduites. Les contenus du site ne changent pas de langue : ils se traduisent
 * dans « Traductions ».
 */
import { h, replace } from "../lib/dom.js";
import { put } from "../lib/api.js";
import { pageHead, toast, errorMessage, icon, checkbox } from "../lib/ui.js";
import { session } from "../lib/session.js";
import { LANGS, lang, rememberLang } from "../lib/i18n.js";

// Drapeaux dessinés (SVG en data:, autorisé par la CSP) : les drapeaux emoji ne s'affichent pas sous Windows.
const svgUrl = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40">${body}</svg>`)}`;
export const FLAGS = {
  fr: svgUrl('<rect width="20" height="40" fill="#0055a4"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#ef4135"/>'),
  de: svgUrl('<rect width="60" height="14" fill="#000"/><rect y="13.3" width="60" height="14" fill="#dd0000"/><rect y="26.6" width="60" height="13.4" fill="#ffce00"/>'),
  en: svgUrl('<clipPath id="c"><path d="M0 0h60v40H0z"/></clipPath><g clip-path="url(#c)"><path fill="#012169" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="M0 0l60 40M60 0L0 40"/><path stroke="#c8102e" stroke-width="3" d="M0 0l60 40M60 0L0 40"/><path stroke="#fff" stroke-width="12" d="M30 0v40M0 20h60"/><path stroke="#c8102e" stroke-width="7" d="M30 0v40M0 20h60"/></g>')
};

/** Classes de la page selon les préférences d'affichage (css/admin.css : .pref-text-large, .pref-reduce-motion). */
export function applyDisplayPreferences(prefs = {}) {
  const root = document.documentElement;
  root.classList.toggle("pref-text-large", prefs.textSize === "large");
  root.classList.toggle("pref-reduce-motion", prefs.reduceMotion === true);
}

async function savePreferences(changes) {
  const prefs = await put("/api/auth/preferences", changes);
  session.user.preferences = prefs;
  return prefs;
}

export function settingsView(ctx, main) {
  document.title = "Préférences — Administration TND";
  const prefs = { lang: "fr", textSize: "normal", reduceMotion: false, ...session.user.preferences };

  /* ---------- Langue ---------- */
  const langButtons = LANGS.map((l) => h("button", {
    type: "button",
    class: "lang-option",
    lang: l.code,
    translate: "no",
    "aria-pressed": String(l.code === prefs.lang),
    onclick: async (e) => {
      if (l.code === prefs.lang) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await savePreferences({ lang: l.code });
        rememberLang(l.code);
        // Rechargement : menus, dates et messages repartent directement dans la nouvelle langue.
        location.reload();
      } catch (error) {
        btn.disabled = false;
        toast(errorMessage(error), "error");
      }
    }
  },
  h("img", { class: "lang-option__flag", src: FLAGS[l.code], alt: "", width: 36, height: 24 }),
  h("span", { class: "lang-option__text" },
    h("span", { class: "lang-option__name" }, l.label),
    l.code === "fr" ? h("span", { class: "lang-option__note", translate: "yes" }, "par défaut") : null)));

  /* ---------- Affichage ---------- */
  const sizeButtons = [["normal", "Normale"], ["large", "Grande"]].map(([value, label]) => h("button", {
    type: "button",
    class: "chip",
    "aria-pressed": String(prefs.textSize === value),
    onclick: () => update({ textSize: value })
  }, label));
  const motion = checkbox("Réduire les animations (transitions, clignotements)", { checked: prefs.reduceMotion, onchange: (e) => update({ reduceMotion: e.target.checked }) });

  async function update(changes) {
    const before = { ...prefs };
    Object.assign(prefs, changes);
    applyDisplayPreferences(prefs);
    sizeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(prefs.textSize === ["normal", "large"][i])));
    try {
      await savePreferences(changes);
      toast("Préférence enregistrée.");
    } catch (error) {
      Object.assign(prefs, before);
      applyDisplayPreferences(prefs);
      sizeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(prefs.textSize === ["normal", "large"][i])));
      motion.input.checked = prefs.reduceMotion;
      toast(errorMessage(error), "error");
    }
  }

  replace(main,
    pageHead({ title: "Préférences", subtitle: "Vos réglages de l'administration : ils suivent votre compte sur tous vos appareils." }),
    h("div", { class: "grid grid--2" },
      h("section", { class: "card" },
        h("div", { class: "card__head" }, h("h2", {}, "Langue de l'interface")),
        h("div", { class: "lang-options", role: "group", "aria-label": "Langue de l'interface" }, langButtons),
        h("p", { class: "small muted" }, "Menus, boutons et messages de l'administration. Les contenus du site (soirées, FAQ, textes) restent saisis en français : leurs versions allemande et anglaise se rédigent dans Traductions."),
        lang !== "fr" ? h("p", { class: "small muted" }, "Un texte pas encore traduit reste affiché en français.") : null),
      h("section", { class: "card" },
        h("div", { class: "card__head" }, h("h2", {}, "Affichage")),
        h("div", { class: "stack" },
          h("div", {}, h("p", { class: "settings-label" }, "Taille du texte"), h("div", { class: "chips", role: "group", "aria-label": "Taille du texte" }, sizeButtons)),
          motion,
          h("p", { class: "small muted" }, "Les animations sont aussi réduites quand l'appareil le demande (réglage d'accessibilité du système)."))),
      h("section", { class: "card" },
        h("div", { class: "card__head" }, h("h2", {}, "Mon compte")),
        h("p", { class: "muted" }, "Photo de profil, mot de passe et sessions ouvertes."),
        h("a", { class: "btn", href: "/admin/account" }, icon("users"), "Ouvrir Mon compte"))));
}
