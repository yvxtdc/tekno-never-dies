/**
 * Équipe de la page Association (association.html, qui charge ce module directement), « Le mur du local » :
 * les membres de js/data/equipe.js en affichage sauvage, toutes les affiches au même format, photocopiées, collées
 * en grille serrée et un peu de travers, avec quelques doublons ; le nom imprimé en grand sur une bande claire en bas
 * de l'affiche, le rôle en petit, le logo du crew.
 * Un clic ouvre la fiche (#team-modal) : la carte du membre, dessinée dans l'éditeur de mise en page du CMS,
 * puis sa bio et ses missions.
 * Rendu d'une carte : team-card.js (partagé avec le CMS) ; mise en page : team-composition.js et
 * team-layout.js ; styles : css/components/association.css (affiches) et css/components/team.css (carte, fiche).
 * Contrairement aux autres modules de js/components/, celui-ci agit dès son chargement (DOM requis) :
 * il n'est importé ni par les outils Node ni par le CMS.
 */
import { TEAM } from '../data/equipe.js';
import { t } from '../i18n/i18n.js';
import { track as trackClick, photocopyPath } from '../pages/helpers.js';
import { cardComposition } from './team-composition.js';
import { teamSlide, missionBadge } from './team-card.js';

const list = document.querySelector('#team-posters');

if (!list) {
  throw new Error('Composant équipe introuvable.');
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}


/* =========================================================
   LES AFFICHES DE L'ÉQUIPE
   Affichage sauvage : une affiche par membre, toutes au même format, collées en grille serrée ; inclinaison,
   décalages et coupe du papier tournent d'une affiche à l'autre (motifs fixes : le rendu reste le même d'une
   visite à l'autre). Le nom est imprimé dans le bas de la même feuille que la photo, sur une bande claire, avec le
   rôle en petit ; le logo du crew est tamponné dans le coin de la photo (css/components/association.css,
   « L'équipe en affichage sauvage »). Sur grand écran, chaque case reçoit en plus un désordre plus marqué
   (--jx, --jy, --jr : la grappe ne se lit pas en deux rangées propres).
   Quelques doublons (l'affiche d'un autre membre, collée plus tôt, derrière les autres) complètent la grille :
   leur bande du nom a été arrachée, aucun nom ne s'y lit. Décor pur, cachés aux lecteurs d'écran et hors de la
   navigation (aria-hidden, inert).
========================================================= */

const TILTS = [-2.2, 1.6, -1, 2.4, -1.6, 1.1, -2.6, 1.9, -.8];
const DROPS = [0, 12, 4, 16, 6, 10, 2, 14, 8];
const NUDGES = [0, -6, 4, -3, 6, -4, 2, -5, 3];
// Coupes qui laissent intact le bas de la feuille (la bande du nom)
const CUTS = ['cut-2', '', 'cut-top', '', 'cut-2', 'cut-top', '', 'cut-2', ''];
// Le désordre de grand écran, par case de la grille (6 colonnes × 2 rangées) : décalage horizontal et vertical
// (px), inclinaison (deg). Une affiche monte vers le pochoir (case 2), une autre tombe sous la grappe (case 7).
const JUMBLE = [
  [-10, -16, -4.5], [8, 10, 2.2], [-4, -48, -1.4], [12, 18, 5], [-6, -6, -3.2], [4, 26, 3.6],
  [6, 34, 2.6], [-12, 72, -5.4], [0, 8, 1.2], [10, 46, -2.6], [-8, 20, 4.2], [2, 38, -1.6]
];
// Les doublons : [case de la grille, membre recopié]. La grappe fait 12 cases sur 6 colonnes (ordinateur) ou 4
// (tablette) ; aucun au milieu de la première rangée ; sur téléphone, seul le dernier reste
// (css/components/association.css). Chaque doublon recopie un membre collé loin de lui, jamais un voisin.
const DUPES = [[5, 2], [8, 0], [11, 1]];

// La photo de l'affiche : sa photocopie, calculée une fois pour toutes (tools/photocopies.mjs) ; tant qu'elle
// n'existe pas (membre ajouté depuis la dernière génération, photo hors du site), la photo d'origine passe par le
// filtre de photocopie en direct (.is-live, plus coûteux à dessiner). La fiche du membre garde la photo d'origine.
function photoOf(member) {
  const img = el('img');
  const copy = photocopyPath(member.photo);
  const live = () => {
    img.classList.add('is-live');
    img.src = member.photo;
  };
  if (copy) {
    img.addEventListener('error', live, { once: true });
    img.src = copy;
  } else {
    live();
  }
  return img;
}

function paperOf(member, cut, band) {
  const paper = el('span', 'poster wall-poster__paper');
  const sheet = el('span', `poster__sheet${cut ? ` ${cut}` : ''}`);
  const img = photoOf(member);
  img.alt = '';
  img.width = 360;
  img.height = 450;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.style.objectPosition = cardComposition(member).photo.position;
  sheet.append(img, el('i', 'wall-poster__logo'));
  if (band) sheet.append(bandOf(member));
  paper.append(sheet);
  return paper;
}

// Le bas de la feuille, imprimé sur une bande claire : le nom en grand, le rôle en petit
function bandOf(member) {
  const band = el('span', 'wall-poster__band');
  band.setAttribute('aria-hidden', 'true');
  const name = el('b', null, member.name);
  name.translate = false;
  band.append(name);
  // Une coupure possible après chaque barre oblique (« sonorisation/lumières »)
  if (member.role) band.append(el('small', null, member.role.replace(/\//g, '/\u200B')));
  return band;
}

function look(li, index) {
  li.style.setProperty('--r', `${TILTS[index % TILTS.length]}deg`);
  li.style.setProperty('--dy', `${DROPS[index % DROPS.length]}px`);
  li.style.setProperty('--dx', `${NUDGES[index % NUDGES.length]}px`);
  // Usure du papier : chaque affiche montre un autre morceau de la texture
  li.style.setProperty('--wear', `${(index * 173) % 512}px ${(index * 97) % 512}px`);
}

const posters = TEAM.map((member, index) => {
  const li = el('li', 'wall-poster');
  li.style.setProperty('--i', index);
  look(li, index);

  const button = el('button', 'wall-poster__btn');
  button.type = 'button';
  button.dataset.index = index;
  button.setAttribute('aria-label', t('Voir la fiche de {name}', { name: member.name }));
  button.append(paperOf(member, CUTS[index % CUTS.length], true));
  button.addEventListener('click', () => openModal(index, button));
  li.append(button);
  return li;
});

// Les doublons : l'affiche d'un autre membre, collée plus tôt derrière ses voisines, le bas arraché avec sa bande
DUPES.forEach(([at, copied], n) => {
  if (TEAM.length < 6 || at > posters.length) return;
  const index = copied % TEAM.length;
  const li = el('li', 'wall-poster wall-poster--dup');
  li.setAttribute('aria-hidden', 'true');
  li.inert = true;
  li.style.setProperty('--i', at);
  look(li, index + 3);
  const copy = el('span', 'wall-poster__copy');
  copy.append(paperOf(TEAM[index], n % 2 ? 'cut-torn-band' : 'cut-torn-band2', false));
  li.append(copy);
  posters.splice(at, 0, li);
});

// Le désordre de grand écran, case par case (doublons compris)
posters.forEach((li, at) => {
  const [x, y, r] = JUMBLE[at % JUMBLE.length];
  li.style.setProperty('--jx', `${x}px`);
  li.style.setProperty('--jy', `${y}px`);
  li.style.setProperty('--jr', `${r}deg`);
});

list.replaceChildren(...posters);


/* =========================================================
   FICHE D'UN MEMBRE (MODALE)
   La carte du membre telle que dessinée dans le CMS (team-card.js), puis son texte.
========================================================= */

const modal = document.querySelector('#team-modal');
const modalMedia = document.querySelector('#team-modal-media');
const modalName = document.querySelector('#team-modal-name');
const modalRole = document.querySelector('#team-modal-role');
const modalTags = document.querySelector('#team-modal-tags');
const modalExtra = document.querySelector('#team-modal-extra');
const modalBio = document.querySelector('#team-modal-bio');
const modalPole = document.querySelector('#team-modal-pole');
const modalMood = document.querySelector('#team-modal-mood');
const modalCount = document.querySelector('#team-modal-count');
const modalTagsLabel = document.querySelector('#team-modal-tags-label');

let lastFocused = null;
let current = -1;
let closeTimer = null;

const focusableSelector = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

if (!modal || !modalMedia || !modalName || !modalRole || !modalTags || !modalExtra) {
  throw new Error('La fenêtre modale de l’équipe est incomplète.');
}

/** Carte non interactive (div au lieu du bouton), comme l'aperçu de l'éditeur du CMS. */
function staticCard(member) {
  const li = teamSlide(member, { clone: true });
  const button = li.querySelector('.team-card');
  const card = el('div', button.className);
  card.append(...button.childNodes);
  button.replaceWith(card);
  const wrap = el('div', 'team-modal-slide');
  wrap.append(...li.childNodes);
  return wrap;
}

function fillModal(member) {
  const { colors } = cardComposition(member);

  modalMedia.replaceChildren(staticCard(member));

  // Ambiance : la photo elle-même, très floutée, derrière la fiche
  if (modalMood) {
    modalMood.style.backgroundImage = `url("${encodeURI(member.photo)}")`;
  }

  modalName.textContent = member.name;
  modalRole.textContent = member.role || '';
  modalRole.hidden = !member.role;

  if (modalBio) {
    modalBio.textContent = member.bio || '';
    modalBio.hidden = !member.bio;
  }

  if (modalPole) {
    modalPole.textContent = member.extra?.['Pôle'] || '';
    modalPole.hidden = !modalPole.textContent;
  }

  // Chaque médaillon de la carte, avec le texte de sa mission
  modalTags.replaceChildren(
    ...(member.tags || []).map(tag => {
      const item = el('li', 'team-modal-mission');
      item.append(missionBadge(tag, colors.missions, false), el('span', null, tag));
      return item;
    })
  );
  modalTags.hidden = !modalTags.children.length;
  if (modalTagsLabel) modalTagsLabel.hidden = modalTags.hidden;

  // Pôle (dans le surtitre) et rôle (sous le nom) sont déjà affichés : seules les autres informations du CMS restent
  const shown = ['Pôle', 'Rôle'];
  modalExtra.replaceChildren(
    ...Object.entries(member.extra || {}).filter(([key]) => !shown.includes(key)).map(([key, value]) => {
      const wrap = el('div');
      wrap.append(el('dt', null, key), el('dd', null, value));
      return wrap;
    })
  );
  modalExtra.hidden = !modalExtra.children.length;

  if (modalCount) {
    modalCount.textContent = `${current + 1} / ${TEAM.length}`;
  }
}

function openModal(index, trigger) {
  const member = TEAM[index];
  if (!member) return;

  clearTimeout(closeTimer);
  modal.classList.remove('is-closing');

  lastFocused = trigger;
  current = index;
  trackClick(`Équipe · ${member.name}`);

  fillModal(member);

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  modal.querySelector('.team-modal-close')?.focus();
}

// Membre précédent / suivant ; à la fermeture, le focus revient sur l'affiche du membre affiché
function step(delta) {
  if (TEAM.length < 2) return;

  current = (current + delta + TEAM.length) % TEAM.length;
  trackClick(`Équipe · ${TEAM[current].name}`);
  fillModal(TEAM[current]);
  lastFocused = list.querySelector(`[data-index="${current}"]`) || lastFocused;

  // Courte transition de contenu (relancée à chaque changement)
  const card = modal.querySelector('.team-modal-card');
  card?.classList.remove('is-swapping');
  void card?.offsetWidth;
  card?.classList.add('is-swapping');
}

modal.querySelectorAll('[data-step]').forEach(button => {
  button.hidden = TEAM.length < 2;
  button.addEventListener('click', () => step(Number(button.dataset.step)));
});

// Fermeture : courte sortie animée, sauf si le système limite les animations.
function closeModal() {
  if (modal.hidden || modal.classList.contains('is-closing')) return;

  const done = () => {
    modal.classList.remove('is-closing');
    modal.hidden = true;
    document.body.style.overflow = '';
    lastFocused?.focus();
  };

  if (reducedMotion()) {
    done();
    return;
  }

  modal.classList.add('is-closing');
  closeTimer = setTimeout(done, 180);
}

document.querySelectorAll('[data-close]').forEach(element => {
  element.addEventListener('click', closeModal);
});

// Clavier : Échap, flèches, tabulation gardée dans la fiche
document.addEventListener('keydown', event => {
  if (modal.hidden) return;

  if (event.key === 'Escape') {
    closeModal();
    return;
  }

  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    step(event.key === 'ArrowLeft' ? -1 : 1);
    return;
  }

  if (event.key !== 'Tab') return;

  const focusable = [...modal.querySelectorAll(focusableSelector)].filter(node => !node.hidden);
  if (!focusable.length) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
