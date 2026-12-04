/** Mon compte : photo de profil, mot de passe, sessions. Langue et affichage : views/settings.js. */
import { h, replace } from "../lib/dom.js";
import { post, del, upload } from "../lib/api.js";
import { pageHead, field, input, toast, errorMessage, busy, showFieldErrors, confirm, avatar, icon } from "../lib/ui.js";
import { session } from "../lib/session.js";

/** Photo de profil changée : la pastille du menu suit (sinon : au prochain chargement). */
function refreshSidebarAvatar() {
  const old = document.querySelector(".me__avatar");
  if (old) old.replaceWith(avatar(session.user, { className: "me__avatar" }));
}

/**
 * Photo de profil (facultative) : choisie ici ou à la création du compte. Sans photo, l'initiale du nom.
 * Recadrée en carré et réduite par le serveur (WebP 256 px) ; JPEG, PNG, WebP ou AVIF.
 */
function profileCard() {
  const preview = h("div", {});
  const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/avif", hidden: true });
  const choose = h("button", { type: "button", class: "btn", onclick: () => file.click() }, icon("camera"), "");
  const remove = h("button", { type: "button", class: "btn btn--ghost", onclick: async () => {
    if (!(await confirm({ title: "Retirer la photo de profil ?", message: "L'initiale de votre nom la remplacera.", confirmLabel: "Retirer la photo" }))) return;
    busy(remove, async () => {
      try {
        Object.assign(session.user, await del("/api/auth/avatar"));
        render();
        toast("Photo de profil retirée.");
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    });
  } }, icon("trash"), "Retirer la photo");
  file.addEventListener("change", () => {
    const picked = file.files[0];
    file.value = "";
    if (!picked) return;
    busy(choose, async () => {
      try {
        Object.assign(session.user, await upload("/api/auth/avatar", picked, { method: "PUT" }));
        render();
        toast("Photo de profil enregistrée.");
      } catch (error) {
        toast(errorMessage(error), "error");
      }
    });
  });
  function render() {
    replace(preview, avatar(session.user, { size: 96 }));
    choose.lastChild.textContent = session.user.avatarUrl ? "Changer la photo" : "Ajouter une photo";
    remove.hidden = !session.user.avatarUrl;
    refreshSidebarAvatar();
  }
  render();
  return h("section", { class: "card" },
    h("div", { class: "card__head" }, h("h2", {}, "Photo de profil")),
    h("div", { class: "profile" }, preview,
      h("div", { class: "stack" },
        h("div", { class: "profile__actions" }, choose, remove, file),
        h("p", { class: "small muted" }, "Facultative. Visible seulement dans l'administration (menu, comptes). Sans photo, l'initiale de votre nom s'affiche."))));
}

export function accountView(ctx, main) {
  document.title = "Mon compte — Administration TND";
  const current = input({ type: "password", autocomplete: "current-password" });
  const next = input({ type: "password", autocomplete: "new-password" });
  const again = input({ type: "password", autocomplete: "new-password" });
  const save = h("button", { type: "submit", class: "btn btn--primary" }, "Changer le mot de passe");
  const form = h("form", { class: "fields", novalidate: true },
    field({ label: "Mot de passe actuel", control: current, name: "currentPassword" }),
    field({ label: "Nouveau mot de passe", control: next, name: "newPassword", hint: "12 caractères minimum ; une phrase de plusieurs mots est idéale." }),
    field({ label: "Confirmer", control: again, name: "confirm" }),
    h("div", {}, save));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (next.value !== again.value) return showFieldErrors(form, { confirm: "Les deux mots de passe ne correspondent pas." });
    busy(save, async () => {
      try {
        await post("/api/auth/password", { currentPassword: current.value, newPassword: next.value });
        form.reset();
        showFieldErrors(form, {});
        toast("Mot de passe changé. Vos autres sessions ont été fermées.");
      } catch (error) {
        if (error.status === 422) showFieldErrors(form, error.fields);
        else toast(errorMessage(error), "error");
      }
    });
  });
  replace(main,
    pageHead({ title: "Mon compte", subtitle: `${session.user.name} · ${session.user.email} · ${session.user.roleLabel}` }),
    h("div", { class: "grid grid--2" },
      profileCard(),
      h("section", { class: "card" }, h("div", { class: "card__head" }, h("h2", {}, "Mot de passe")), form),
      h("section", { class: "card" }, h("div", { class: "card__head" }, h("h2", {}, "Sessions")),
        h("p", { class: "muted" }, `Vous êtes déconnecté·e après ${session.idleMinutes} minutes d'inactivité. Si vous avez oublié de vous déconnecter sur un autre appareil :`),
        h("button", { type: "button", class: "btn", onclick: async (e) => {
          const btn = e.currentTarget;
          if (!(await confirm({ title: "Fermer mes autres sessions ?", message: "Vous resterez connecté·e ici uniquement.", confirmLabel: "Fermer les autres sessions" }))) return;
          busy(btn, async () => {
            try {
              await post("/api/auth/logout-others");
              toast("Autres sessions fermées.");
            } catch (error) {
              toast(errorMessage(error), "error");
            }
          });
        } }, "Déconnecter mes autres appareils")),
      h("section", { class: "card" }, h("div", { class: "card__head" }, h("h2", {}, "Langue et affichage")),
        h("p", { class: "muted" }, "Langue de l'interface (français, allemand, anglais), taille du texte, animations."),
        h("a", { class: "btn", href: "/admin/settings" }, icon("settings"), "Ouvrir les préférences"))));
}
