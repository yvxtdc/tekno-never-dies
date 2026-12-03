// Règles partagées du site public pendant une soirée (js/pages/ics.js, js/components/tickets.js) :
// « Soirée en cours » et billetterie réellement ouverte. Elles pilotent le header, le menu, l'accueil,
// la liste des événements et la fiche : un écart remettrait « Prendre ma place » sur une vente fermée.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { isLive } from "../../js/pages/ics.js";
import { ticketingUrl } from "../../js/components/tickets.js";

const URL_BILLETTERIE = "https://www.helloasso.com/associations/tnd/evenements/test";
const soiree = (overrides = {}) => ({ slug: "test", title: "Test", date: "2030-03-16", time: "21h00 – 4h00", ticketUrl: URL_BILLETTERIE, ...overrides });
// Heure de Paris (hiver : UTC+1)
const at = (iso) => new Date(`${iso}+01:00`).getTime();

describe("soirée en cours (isLive)", () => {
  test("de l'heure de début à l'heure de fin, fin après minuit comprise", () => {
    assert.equal(isLive(soiree(), at("2030-03-16T20:59:00")), false);
    assert.equal(isLive(soiree(), at("2030-03-16T21:00:00")), true);
    assert.equal(isLive(soiree(), at("2030-03-17T03:59:00")), true);
    assert.equal(isLive(soiree(), at("2030-03-17T04:00:00")), false);
  });

  test("jamais pour une soirée annulée, sans horaire ou datée au mois", () => {
    const pendant = at("2030-03-16T23:00:00");
    assert.equal(isLive(soiree({ cancelled: true }), pendant), false);
    assert.equal(isLive(soiree({ time: "" }), pendant), false);
    assert.equal(isLive(soiree({ datePrecision: "month" }), pendant), false);
  });
});

describe("billetterie ouverte (ticketingUrl)", () => {
  const avant = at("2030-03-10T12:00:00");
  const pendant = at("2030-03-16T23:00:00");
  const caisse = { label: "Caisse du soir", price: 18, door: true };

  test("sans tarifs saisis : ouverte jusqu'à l'heure de début", () => {
    assert.equal(ticketingUrl(soiree(), avant), URL_BILLETTERIE);
    assert.equal(ticketingUrl(soiree(), pendant), "");
  });

  test("avec des tarifs en prévente : ouverte seulement si l'un d'eux est en vente", () => {
    assert.equal(ticketingUrl(soiree({ tickets: [{ label: "Late", price: 16 }, caisse] }), pendant), URL_BILLETTERIE);
    assert.equal(ticketingUrl(soiree({ tickets: [{ label: "Early", price: 10, status: "soldout" }, { label: "Late", price: 16, status: "closed" }, caisse] }), avant), "");
    assert.equal(ticketingUrl(soiree({ tickets: [{ label: "Early", price: 10, status: "soon" }, caisse] }), avant), "");
    assert.equal(ticketingUrl(soiree({ tickets: [{ label: "Early", price: 10, until: "2020-01-01" }] }), avant), "");
  });

  test("caisse du soir seule : comme sans tarifs (lien jusqu'au début)", () => {
    assert.equal(ticketingUrl(soiree({ tickets: [caisse] }), avant), URL_BILLETTERIE);
    assert.equal(ticketingUrl(soiree({ tickets: [caisse] }), pendant), "");
  });

  test("fermée pour une soirée annulée ou passée, ou un lien invalide", () => {
    assert.equal(ticketingUrl(soiree({ cancelled: true }), avant), "");
    assert.equal(ticketingUrl(soiree({ date: "2020-03-14" }), avant), "");
    assert.equal(ticketingUrl(soiree({ ticketUrl: "javascript:alert(1)" }), avant), "");
    assert.equal(ticketingUrl(soiree({ ticketUrl: "" }), avant), "");
  });
});

// Même règle côté CMS (liste des soirées, tableau de bord, contrôles) : une soirée reste « à venir »
// jusqu'à son heure de fin, après minuit compris (cms/server/services/timeutil.mjs).
describe("soirée pas encore terminée côté CMS (eventNotOver)", async () => {
  const { eventNotOver, eventNotOverSql } = await import("../server/services/timeutil.mjs");
  const nuit = { date: "2030-03-16", startTime: "21:00", endTime: "04:00" };
  const { DatabaseSync } = await import("node:sqlite");

  test("jusqu'à l'heure de fin le lendemain matin, comme le site", () => {
    assert.equal(eventNotOver(nuit, new Date(at("2030-03-16T23:00:00"))), true);
    assert.equal(eventNotOver(nuit, new Date(at("2030-03-17T03:59:00"))), true);
    assert.equal(eventNotOver(nuit, new Date(at("2030-03-17T04:00:00"))), false);
    assert.equal(eventNotOver({ ...nuit, endTime: "23:30" }, new Date(at("2030-03-17T01:00:00"))), false);
    assert.equal(eventNotOver({ ...nuit, datePrecision: "month" }, new Date(at("2030-03-17T01:00:00"))), false);
  });

  test("version SQL identique", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE events (date TEXT, date_precision TEXT, start_time TEXT, end_time TEXT)");
    db.prepare("INSERT INTO events VALUES (?, ?, ?, ?)").run(nuit.date, "day", nuit.startTime, nuit.endTime);
    const count = (iso) => { const q = eventNotOverSql("", new Date(at(iso))); return db.prepare(`SELECT COUNT(*) AS n FROM events WHERE ${q.sql}`).get(...q.params).n; };
    assert.equal(count("2030-03-17T03:00:00"), 1);
    assert.equal(count("2030-03-17T05:00:00"), 0);
    db.close();
  });
});

// Titre et description saisis dans le CMS (Référencement) : utilisés par la fiche générée.
describe("titre et description de référencement d'une fiche", async () => {
  const fs = await import("node:fs");
  const { renderEventPage } = await import("../../tools/lib/event-page.mjs");
  const template = fs.readFileSync(new URL("../../evenement.html", import.meta.url), "utf8");
  const ev = soiree({ place: "Salle, Ville", genres: ["Techno"], description: "Résumé.", lineup: [], practical: [] });

  test("par défaut : « Nom — Tekno Never Dies » et l'aperçu factuel (date, lieu, styles)", () => {
    const html = renderEventPage(template, ev);
    assert.match(html, /<title>Test — Tekno Never Dies<\/title>/);
    assert.match(html, /<meta name="description" content="Samedi 16 mars 2030, 21h00 – 4h00 · Salle, Ville\. Techno\." \/>/);
  });

  test("saisis : titre de la page (Google) et des partages, description", () => {
    const html = renderEventPage(template, { ...ev, seo: { title: "Titre SEO", description: "Description SEO." } });
    assert.match(html, /<title>Titre SEO<\/title>/);
    assert.match(html, /property="og:title" content="Titre SEO"/);
    assert.match(html, /name="description" content="Description SEO\."/);
  });
});
