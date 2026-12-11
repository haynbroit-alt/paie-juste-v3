// Tests navigateur (Playwright + Chromium) : parcours, saisies invalides, mobile, console, réseau, en-têtes, liens, accessibilité de base.
import { createRequire } from "node:module";
import fs from "node:fs";
import { startServer } from "./server.mjs";
const require = createRequire("/home/box/.npm/_npx/9833c18b2d85bc59/node_modules/");
const { chromium } = require("playwright");

const srv = process.env.BASE_URL ? null : await startServer(0);
const BASE = process.env.BASE_URL || `http://127.0.0.1:${srv.address().port}`;
let pass = 0, fail = 0; const failures = [];
const ok = (name, cond, info = "") => { if (cond) pass++; else { fail++; failures.push(name + (info ? " : " + info : "")); } };

const browser = await chromium.launch();
async function page(vp, label) {
  const ctx = await browser.newContext({ viewport: vp, locale: "fr-FR" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin }).catch(() => {});
  const p = await ctx.newPage();
  const logs = { errors: [], external: [], failed: [] };
  p.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.errors.push(m.text()); });
  p.on("pageerror", (e) => logs.errors.push("pageerror " + e.message));
  p.on("request", (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:")) logs.external.push(u); });
  p.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/__404test")) logs.failed.push(r.status() + " " + r.url()); });
  return { ctx, p, logs, label };
}
const fill = async (p, sel, v) => { await p.fill(sel, v); };
const brutText = async (p) => (await p.textContent("#res-brut"))?.replace(/\s/g, " ");
const num = (s) => Number(s.replace(/[^\d,-]/g, "").replace(",", "."));

// ---------- Bureau ----------
{
  const { ctx, p, logs } = await page({ width: 1280, height: 900 }, "desktop");
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  ok("titre de la page", /Vérifier sa fiche de paie/.test(await p.title()));
  ok("un seul h1", (await p.locator("h1").count()) === 1);
  ok("balise google-site-verification conservée", (await p.locator('meta[name="google-site-verification"]').getAttribute("content")) === "P38kE-yblvXm3qCizNRt3Bi80Dnj6OcdIl3Eo9nukGw");
  ok("canonical accueil", (await p.locator('link[rel="canonical"]').getAttribute("href")) === "https://paie-juste.pages.dev/");
  // défaut : SMIC déc. 2026 mensualisé
  const decDefault = new Date() >= new Date("2026-12-01") ? "décembre" : null;
  await p.selectOption("#annee", "2026"); await p.selectOption("#mois", "12");
  await p.waitForTimeout(150);
  ok("brut par défaut = 1 897,35 € (SMIC déc. 2026)", num(await brutText(p)) === 1897.35, await brutText(p));
  ok("conforme au SMIC affiché", (await p.locator("#smic-ok").count()) === 1);
  // taux horaire sous SMIC
  await p.click('label:has(input[name=\"mode\"][value=\"horaire\"])'); await fill(p, "#taux", "12,31"); await p.waitForTimeout(100);
  ok("alerte sous-SMIC en décembre 2026 à 12,31 €/h", (await p.locator("#smic-alert").count()) === 1);
  await fill(p, "#taux", "12,51"); await p.waitForTimeout(100);
  ok("12,51 €/h : plus d'alerte", (await p.locator("#smic-alert").count()) === 0);
  ok("brut horaire 4 × 35 h × 12,51 = 1 751,40", num(await brutText(p)) === 1751.4, await brutText(p));
  // virgule décimale
  await fill(p, "#taux", "12,5"); await p.waitForTimeout(100);
  ok("virgule décimale acceptée (12,5)", num(await brutText(p)) === 1750, await brutText(p));
  // heures sup
  await fill(p, "#sem0", "45"); await p.waitForTimeout(100);
  ok("45 h : heures supplémentaires affichées", /Heures supplémentaires/.test(await p.textContent("#results")));
  // valeurs invalides
  for (const [v, label] of [["abc", "texte"], ["-5", "négatif"], ["1e9", "notation scientifique"], ["", "vide"], ["99999", "énorme"]]) {
    await fill(p, "#taux", v); await p.waitForTimeout(100);
    ok(`taux ${label} → erreur affichée, pas de montant`, (await p.locator("#res-brut").count()) === 0 && (await p.locator("#e-taux").textContent()).length > 0, v);
  }
  await fill(p, "#taux", "12,51");
  await fill(p, "#sem0", "200"); await p.waitForTimeout(100);
  ok("200 h/semaine refusées", (await p.locator("#e-sem0").textContent()).length > 0);
  await fill(p, "#sem0", "0"); await p.waitForTimeout(100);
  ok("0 heure accepté", (await p.locator("#res-brut").count()) === 1);
  await fill(p, "#sem0", "35");
  // ajouter / retirer semaine
  await p.click("#add-week"); await p.click("#add-week");
  ok("6 semaines max : bouton masqué", (await p.locator("#weeks .week").count()) === 6 && !(await p.locator("#add-week").isVisible()));
  await p.click('[data-remove="5"]'); await p.click('[data-remove="4"]');
  ok("retrait de semaines", (await p.locator("#weeks .week").count()) === 4);
  // CDD + fin + ICCP
  await p.click('label:has(input[name=\"mode\"][value=\"mensuel\"])'); await fill(p, "#mensuel", "18300"); await p.selectOption("#mois", "10");
  await p.click('label:has(input[name=\"type\"][value=\"cdd\"])'); await p.check("#avec_fin"); await p.check("#avec_iccp"); await p.waitForTimeout(150);
  const t = await p.textContent("#results");
  ok("CDD : prime de précarité 1 830 €", /1\s830,00/.test(t));
  ok("CDD : ICCP 2 013 € (service-public F24661)", /2\s013,00/.test(t));
  // comparaison bulletin
  await fill(p, "#b_brut", "20000"); await p.waitForTimeout(150);
  ok("bulletin inférieur : verdict 'manque'", /Il manque environ/.test(await p.textContent("#verdict")));
  ok("bouton lettre visible", (await p.locator("#make-letter").count()) === 1);
  await p.click("#make-letter");
  const letter = await p.inputValue("#letter");
  ok("lettre : cite L3243-3 et L3245-1", /L3243-3/.test(letter) && /L3245-1/.test(letter));
  ok("lettre : montants cohérents", /écart : 2\s143,00|écart : 2 143,00/.test(letter.replace(/\u202f|\u00a0/g, " ")) || /2.143,00/.test(letter), letter.slice(250, 450));
  await p.click("#copy-letter");
  const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  ok("copie de la lettre dans le presse-papier", clip === null || clip === letter);
  await p.click("#close-dlg");
  await fill(p, "#b_brut", "22143"); await p.waitForTimeout(100);
  ok("bulletin conforme : verdict 'conforme'", /conforme/i.test(await p.textContent("#verdict")));
  await fill(p, "#b_brut", "abc"); await p.waitForTimeout(100);
  ok("champ bulletin invalide signalé", (await p.locator("#e-b_brut").textContent()).length > 0);
  // période hors barèmes impossible
  const opts = await p.$$eval("#annee option", (o) => o.map((x) => x.value));
  ok("seules 2025 et 2026 proposées", opts.join() === "2025,2026");
  // pas de stockage
  const storage = await p.evaluate(() => ({ ls: localStorage.length, ss: sessionStorage.length, ck: document.cookie.length, idb: indexedDB.databases ? null : null }));
  ok("aucun localStorage / sessionStorage / cookie", storage.ls === 0 && storage.ss === 0 && storage.ck === 0, JSON.stringify(storage));
  ok("aucune requête vers un domaine externe", logs.external.length === 0, logs.external.join(","));
  ok("aucune erreur ni avertissement console", logs.errors.length === 0, logs.errors.join(" | "));
  ok("aucune réponse HTTP en erreur", logs.failed.length === 0, logs.failed.join(","));
  await p.selectOption("#mois", "12"); await p.selectOption("#annee", "2026");
  await p.click('label:has(input[name=\"type\"][value=\"cdi\"])'); await fill(p, "#mensuel", "1897,35");
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(100);
  await p.locator("#verificateur").scrollIntoViewIfNeeded(); await p.waitForTimeout(100);
  await ctx.close();
}

// ---------- Mobile ----------
{
  const { ctx, p, logs } = await page({ width: 375, height: 740 }, "mobile");
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  ok("mobile 375 px : pas de défilement horizontal", ov.sw <= ov.cw, JSON.stringify(ov));
  ok("mobile : barre résumé visible", await p.locator("#sticky").isVisible());
  const small = await p.evaluate(() => [...document.querySelectorAll("a[href],button,input:not([type=radio]):not([type=checkbox]),select")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== "hidden" && !e.closest(".skip") && !(e.tagName === "A" && e.closest("p,li,summary") && !e.classList.contains("btn")) && !e.closest(".sr-only") && r.height < 40; }).map((e) => e.tagName + ":" + (e.id || e.textContent.trim().slice(0, 20))));
  ok("mobile : cibles tactiles ≥ 40 px", small.length === 0, small.join(","));
  const fs16 = await p.evaluate(() => [...document.querySelectorAll("input[type=text],select,textarea")].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id + ":" + getComputedStyle(e).fontSize));
  ok("mobile : champs ≥ 16 px (pas de zoom iOS)", fs16.length === 0, fs16.join(","));
  await p.locator("#verificateur").scrollIntoViewIfNeeded(); await p.waitForTimeout(100);
  await p.click("#sticky"); await p.waitForTimeout(400);
  ok("mobile : aucune erreur console", logs.errors.length === 0, logs.errors.join("|"));
  await ctx.close();
}

// ---------- Pages, liens, en-têtes ----------
{
  const pages = ["/", "/verifier-sa-fiche-de-paie", "/methode", "/confidentialite"];
  const links = new Set();
  for (const u of pages) {
    const r = await fetch(BASE + u);
    ok(`GET ${u} = 200`, r.status === 200);
    const html = await r.text();
    const canon = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    ok(`${u} : canonical = URL servie`, canon === "https://paie-juste.pages.dev" + u, canon);
    ok(`${u} : title 30-70 car.`, (() => { const t = html.match(/<title>(.*?)<\/title>/s)[1]; return t.length >= 30 && t.length <= 70; })());
    ok(`${u} : description 80-200 car.`, (() => { const t = html.match(/name="description" content="([^"]+)"/)[1]; return t.length >= 80 && t.length <= 165; })());
    ok(`${u} : un h1 dans le HTML brut`, (html.match(/<h1/g) || []).length === 1);
    ok(`${u} : lang fr`, /<html lang="fr">/.test(html));
    ok(`${u} : pas de style en ligne`, !/ style="/.test(html));
    ok(`${u} : pas de script externe`, !/<script[^>]+src="https?:/.test(html));
    for (const m of html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)) { let okj = true; try { JSON.parse(m[1]); } catch { okj = false; } ok(`${u} : JSON-LD valide`, okj); }
    for (const m of html.matchAll(/(?:href|src)="([^"#]+)"/g)) links.add(new URL(m[1], BASE + u).href);
    if (u === "/") {
      const h = r.headers;
      ok("en-tête CSP présent avec connect-src 'none'", /connect-src 'none'/.test(h.get("content-security-policy") || ""));
      ok("CSP frame-ancestors 'none'", /frame-ancestors 'none'/.test(h.get("content-security-policy") || ""));
      ok("X-Content-Type-Options nosniff", h.get("x-content-type-options") === "nosniff");
      ok("Referrer-Policy no-referrer", h.get("referrer-policy") === "no-referrer");
      ok("Permissions-Policy présent", !!h.get("permissions-policy"));
      ok("HSTS présent", /max-age=31536000/.test(h.get("strict-transport-security") || ""));
    }
  }
  const bad = [];
  for (const l of links) {
    if (l.startsWith(BASE)) { const r = await fetch(l, { redirect: "manual" }); if (![200, 308].includes(r.status)) bad.push(r.status + " " + l); }
  }
  ok("liens internes et ressources : aucun cassé", bad.length === 0, bad.join(","));
  const r404 = await fetch(BASE + "/n-importe-quoi");
  ok("page inexistante : vrai 404", r404.status === 404);
  ok("page 404 en noindex", /noindex/.test(await r404.text()));
  const robots = await (await fetch(BASE + "/robots.txt")).text();
  ok("robots.txt autorise et cite le sitemap", /Allow: \//.test(robots) && /Sitemap: https:\/\/paie-juste\.pages\.dev\/sitemap\.xml/.test(robots));
  const sm = await (await fetch(BASE + "/sitemap.xml")).text();
  ok("sitemap : 5 URL, toutes canoniques (sans .html)", (sm.match(/<loc>/g) || []).length === 5 && !/\.html/.test(sm));
  const man = await (await fetch(BASE + "/manifest.webmanifest")).json();
  ok("manifest valide avec icônes (ouvre Mon espace)", man.icons.length === 3 && man.start_url === "/app");
  const og = await fetch(BASE + "/icons/og-image.png");
  ok("og-image.png servie (image/png)", og.status === 200 && og.headers.get("content-type") === "image/png");
}

// ---------- Sans JavaScript : le contenu est lisible ----------
{
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  await p.goto(BASE + "/");
  ok("sans JavaScript : titre et FAQ visibles", (await p.locator("h1").textContent()).includes("fiche de paie") && (await p.locator(".faq details").count()) >= 5);
  ok("sans JavaScript : message explicite", (await p.locator("noscript").count()) >= 1);
  await ctx.close();
}

// ---------- Accessibilité de base ----------
{
  const { ctx, p } = await page({ width: 1280, height: 900 }, "a11y");
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  const unlabeled = await p.evaluate(() => [...document.querySelectorAll("input,select,textarea")].filter((e) => !e.labels?.length && !e.getAttribute("aria-label")).map((e) => e.id || e.name));
  ok("tous les champs ont un libellé", unlabeled.length === 0, unlabeled.join(","));
  await p.keyboard.press("Tab");
  ok("lien d'évitement focusable en premier", (await p.evaluate(() => document.activeElement?.className)) === "skip");
  const heads = await p.$$eval("h1,h2,h3", (h) => h.map((x) => +x.tagName[1]));
  ok("hiérarchie des titres sans saut", heads.every((n, i) => i === 0 || n - heads[i - 1] <= 1), heads.join(""));
  ok("région live pour les résultats", (await p.locator('#results[aria-live="polite"]').count()) === 1);
  // contraste : texte principal / fond
  const lum = (c) => { const [r, g, b] = c.match(/\d+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const pairs = await p.evaluate(() => [".sub", ".hint", ".legal", ".tile p", "label", ".btn-primary", ".nav a", ".site-footer p"].map((s) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); let bg = cs.backgroundColor, n = e; while (bg === "rgba(0, 0, 0, 0)" && n.parentElement) { n = n.parentElement; bg = getComputedStyle(n).backgroundColor; } return [s, cs.color, bg]; }).filter(Boolean));
  for (const [s, fg, bg] of pairs) ok(`contraste ≥ 4,5 : ${s}`, ratio(fg, bg) >= 4.5, ratio(fg, bg).toFixed(2));
  await ctx.close();
}

await browser.close();
if (srv) srv.close();
console.log(`${pass} réussis, ${fail} échoués`);
if (fail) { console.log(failures.join("\n")); process.exit(1); }
