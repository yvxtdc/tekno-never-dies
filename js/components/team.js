/**
 * Équipe de la page Association (association.html, qui charge ce module directement), « Le mur du local » :
 * les membres de js/data/equipe.js en affiches collées sur le mur, en grappe, chacune un peu penchée, avec sa
 * coupe (coin arraché, coin qui se décolle… ; plus large pour une fiche qui présente deux personnes), le nom
 * tagué sous l'affiche.
 * Un clic ouvre la fiche (#team-modal) : la carte du membre, dessinée dans l'éditeur de mise en page du CMS,
 * puis sa bio et ses missions.
 * Rendu d'une carte : team-card.js (partagé avec le CMS) ; mise en page : team-composition.js et
 * team-layout.js ; styles : css/components/association.css (affiches) et css/components/team.css (carte, fiche).
 * Contrairement aux autres modules de js/components/, celui-ci agit dès son chargement (DOM requis) :
 * il n'est importé ni par les outils Node ni par le CMS.
 */
import { TEAM } from '../data/equipe.js';
import { t } from '../i18n/i18n.js';
import { track as trackClick } from '../pages/helpers.js';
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
   Collées en collage de rue : inclinaison, décalage vertical, taille, coupe du papier et usure tournent
   d'une affiche à l'autre (motifs fixes : le rendu reste le même d'une visite à l'autre). Affiche large pour
   une fiche à deux noms (« Céleste & Yelena »). Au survol ou au focus, l'affiche passe devant ses voisines.
========================================================= */

const isDuo = (member) => /\s(?:&|et)\s/.test(member.name);
const TILTS = [-3, 2.4, -1.2, 3.2, -2.2, 1.6, -3.6, 2];
const SHIFTS = [0, 26, -10, 14, -18, 22, -6, 30];
const SCALES = [1.06, .92, 1, .96, 1.1, .9, 1, .94];
const CUTS = ['cut-1', 'cut-flap', 'cut-3', 'cut-2', 'cut-flap', 'cut-1', 'cut-2', 'cut-3'];

list.replaceChildren(...TEAM.map((member, index) => {
  const li = el('li', `wall-poster${isDuo(member) ? ' wall-poster--duo' : ''}`);
  li.style.setProperty('--i', index);
  li.style.setProperty('--r', `${TILTS[index % TILTS.length]}deg`);
  li.style.setProperty('--dy', `${SHIFTS[index % SHIFTS.length]}px`);
  li.style.setProperty('--s', SCALES[index % SCALES.length]);
  // Usure du papier : chaque affiche montre un autre morceau de la texture
  li.style.setProperty('--wear', `${(index * 173) % 512}px ${(index * 97) % 512}px`);

  const button = el('button', 'wall-poster__btn');
  button.type = 'button';
  button.dataset.index = index;
  button.setAttribute('aria-label', t('Voir la fiche de {name}', { name: member.name }));

  const cut = CUTS[index % CUTS.length];
  const paper = el('span', 'poster wall-poster__paper');
  const sheet = el('span', `poster__sheet ${cut}`);
  const img = el('img');
  img.src = member.photo;
  img.alt = '';
  img.width = 360;
  img.height = 450;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.style.objectPosition = cardComposition(member).photo.position;
  sheet.append(img);
  paper.append(sheet);
  // Coin qui se décolle : le dos du papier, replié
  if (cut === 'cut-flap') {
    const flap = el('span', 'poster__flap');
    flap.append(el('i'));
    paper.append(flap);
  }

  // Le nom tagué au marqueur ; le rôle dessous, plus petit
  const tag = el('span', 'wall-poster__tag');
  tag.setAttribute('aria-hidden', 'true');
  const name = el('b', null, member.name);
  name.translate = false;
  tag.append(name);
  if (member.role) tag.append(el('span', null, member.role));

  button.append(paper, tag);
  button.addEventListener('click', () => openModal(index, button));
  li.append(button);
  return li;
}));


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
