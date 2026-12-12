// navigateur.mjs — Chrome sans tête piloté par le protocole DevTools (CDP),
// sans aucune dépendance (DF-15, DF-38).
//
// Factorise la façon de faire des étapes 3 à 15, jusque-là écrite dans des
// scripts jetables : Chrome lancé avec --headless=new, --remote-debugging-port
// et un profil jetable sous helpdesk-web/target (jamais %TEMP%, jamais le
// profil de l'utilisateur), piloté par le WebSocket global de Node. Le profil
// est supprimé à la fermeture, même après un échec.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';

export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Emplacements habituels de Chrome (Windows, macOS, Linux) ; CHROME les précède. */
function cheminsChrome() {
  const env = process.env;
  return [
    env.CHROME,
    env.PROGRAMFILES && path.join(env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env['PROGRAMFILES(X86)'] && path.join(env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
}

export function trouverChrome() {
  const trouve = cheminsChrome().find((c) => existsSync(c));
  if (!trouve) throw new Error('Chrome introuvable. Indiquez son chemin dans la variable CHROME.');
  return trouve;
}

/** Emplacements habituels d'Edge (Windows) ; EDGE les précède. Edge se pilote comme Chrome (CDP). */
export function trouverEdge() {
  const env = process.env;
  const trouve = [
    env.EDGE,
    env['PROGRAMFILES(X86)'] && path.join(env['PROGRAMFILES(X86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    env.PROGRAMFILES && path.join(env.PROGRAMFILES, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    '/usr/bin/microsoft-edge',
  ].filter(Boolean).find((c) => existsSync(c));
  return trouve ?? null;
}

/**
 * Lance Chrome (ou Edge) sans tête avec un profil jetable.
 * @param {{ profil: string, port?: number, executable?: string }} options
 *   profil : dossier sous helpdesk-web/target ; executable : Chrome par défaut
 * @returns {Promise<{ port: number, fermer: () => Promise<void> }>}
 */
export async function lancerChrome({ profil, port = 9333, executable = trouverChrome() }) {
  if (!profil.includes(`${path.sep}target${path.sep}`)) throw new Error(`Profil hors de helpdesk-web/target refusé : ${profil}`);
  await rm(profil, { recursive: true, force: true });
  const processus = spawn(executable, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profil}`,
    '--disable-extensions',
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: 'ignore' });
  let termine = false;
  const fin = new Promise((r) => processus.once('exit', () => {
    termine = true;
    r();
  }));

  async function fermer() {
    if (!termine) {
      // Sous Windows, kill() n'arrête que le processus principal : taskkill /T
      // arrête aussi ses processus enfants, qui tiennent les fichiers du profil.
      if (process.platform === 'win32') {
        await new Promise((r) => spawn('taskkill', ['/pid', String(processus.pid), '/T', '/F'], { stdio: 'ignore' }).once('exit', r).once('error', r));
      } else {
        processus.kill();
      }
      await Promise.race([fin, pause(5000)]);
    }
    // Chrome relâche ses fichiers un peu après sa sortie : plusieurs essais.
    for (let essai = 0; essai < 30; essai += 1) {
      await rm(profil, { recursive: true, force: true }).catch(() => {});
      if (!existsSync(profil)) return;
      await pause(500);
    }
    console.error(`Profil de navigateur non supprimé : ${profil}`);
    process.exitCode = 2;
  }

  for (let essai = 0; essai < 50; essai += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return { port, fermer };
    } catch {
      // Chrome démarre encore
    }
    await pause(200);
  }
  await fermer();
  throw new Error(`Chrome ne répond pas sur le port ${port}.`);
}

/** Onglet piloté par CDP. */
export class Onglet {
  constructor(port, cible) {
    this.port = port;
    this.cible = cible;
    this.n = 0;
    this.attente = new Map();
    this.console = [];
    // Navigation demandée par la page (location.replace, lien) et pas encore
    // aboutie : l'événement vient du moteur de rendu, avant la réponse de toute
    // évaluation suivante ; le nouveau document (ou l'arrêt du chargement) la solde.
    this.navigationDemandee = false;
  }

  /** Ouvre un nouvel onglet ou se branche sur le premier. */
  static async ouvrir(port, { nouveau = false } = {}) {
    let cible;
    if (nouveau) {
      cible = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    } else {
      cible = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((o) => o.type === 'page');
    }
    const onglet = new Onglet(port, cible);
    await onglet.brancher();
    return onglet;
  }

  async brancher() {
    this.ws = new WebSocket(this.cible.webSocketDebuggerUrl);
    await new Promise((r, e) => {
      this.ws.addEventListener('open', r, { once: true });
      this.ws.addEventListener('error', e, { once: true });
    });
    this.ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.attente.has(m.id)) {
        this.attente.get(m.id)(m);
        this.attente.delete(m.id);
      }
      if (m.method === 'Page.frameRequestedNavigation') this.navigationDemandee = true;
      if ((m.method === 'Page.frameNavigated' && !m.params.frame.parentId) || m.method === 'Page.navigatedWithinDocument' || m.method === 'Page.frameStoppedLoading') {
        this.navigationDemandee = false;
      }
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
        this.console.push(`${m.params.type} : ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      }
      if (m.method === 'Runtime.exceptionThrown') {
        this.console.push(`exception : ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
      }
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) {
        this.console.push(`journal : ${m.params.entry.text} ${m.params.entry.url ?? ''}`.trim());
      }
    });
    await this.cdp('Page.enable');
    await this.cdp('Runtime.enable');
    await this.cdp('Log.enable');
  }

  cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      this.n += 1;
      const id = this.n;
      const minuterie = setTimeout(() => {
        this.attente.delete(id);
        reject(new Error(`${method} : pas de réponse`));
      }, 60000);
      this.attente.set(id, (m) => {
        clearTimeout(minuterie);
        if (m.error) reject(new Error(`${method} : ${m.error.message}`));
        else resolve(m.result);
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluer(expression) {
    const r = await this.cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(`${expression.slice(0, 100)} : ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    }
    return r.result.value;
  }

  async attendre(expression, delai = 8000) {
    const fin = Date.now() + delai;
    while (Date.now() < fin) {
      try {
        if (await this.evaluer(expression)) return true;
      } catch {
        // page en cours de chargement
      }
      await pause(80);
    }
    return false;
  }

  /**
   * Attend la fin du rendu en cours : polices chargées, puis deux images
   * (requestAnimationFrame). Un onglet en arrière-plan ne produit pas d'image :
   * borne d'une seconde dans la page.
   */
  async rendu() {
    await this.evaluer(`Promise.race([
      document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))),
      new Promise((r) => setTimeout(r, 1000)),
    ]).then(() => true)`).catch(() => {});
  }

  /** Attend qu'une navigation demandée par la page ait abouti ; faux après le délai. */
  async finNavigation(delai = 15000) {
    const fin = Date.now() + delai;
    while (this.navigationDemandee && Date.now() < fin) await pause(80);
    return !this.navigationDemandee;
  }

  /** Charge une adresse et attend la fin du chargement (nouveau document). */
  async aller(url) {
    // Adresse à fragment (#sla…) sur le même document : Chrome ne recharge pas la
    // page ; on passe par une page vide pour forcer un vrai chargement.
    if (url.includes('#')) {
      const actuelle = await this.evaluer('location.href').catch(() => '');
      if (String(actuelle).split('#')[0] === url.split('#')[0]) {
        await this.cdp('Page.navigate', { url: 'about:blank' });
        await this.attendre('location.href === "about:blank" && document.readyState === "complete"', 15000);
      }
    }
    await this.evaluer('window.__auditAncien = true').catch(() => {});
    await this.cdp('Page.navigate', { url });
    await this.attendre('!window.__auditAncien && document.readyState === "complete"', 15000);
  }

  async recharger() {
    await this.evaluer('window.__auditAncien = true').catch(() => {});
    await this.cdp('Page.reload', { ignoreCache: false });
    await this.attendre('!window.__auditAncien && document.readyState === "complete"', 15000);
  }

  async taille(largeur, { hauteur = 900, echelle = 1, mobile = false } = {}) {
    await this.cdp('Emulation.setDeviceMetricsOverride', { width: largeur, height: hauteur, deviceScaleFactor: echelle, mobile });
  }

  async tactile(actif) {
    await this.cdp('Emulation.setTouchEmulationEnabled', { enabled: actif, maxTouchPoints: actif ? 5 : 1 });
    await this.cdp('Emulation.setEmitTouchEventsForMouse', { enabled: actif });
  }

  async medias(caracteristiques) {
    await this.cdp('Emulation.setEmulatedMedia', { features: caracteristiques });
  }

  async touche(key, { code = key, text, modifiers = 0, vk } = {}) {
    const base = { key, code, modifiers, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    await this.cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...base, text });
    await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }

  tab(arriere = false) {
    return this.touche('Tab', { code: 'Tab', vk: 9, modifiers: arriere ? 8 : 0 });
  }

  entree() {
    return this.touche('Enter', { code: 'Enter', vk: 13, text: '\r' });
  }

  echap() {
    return this.touche('Escape', { code: 'Escape', vk: 27 });
  }

  async ecrire(texte) {
    await this.cdp('Input.insertText', { text: texte });
  }

  async capture(fichier, { pleinePage = true } = {}) {
    const { writeFile } = await import('node:fs/promises');
    const r = await this.cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: pleinePage });
    await writeFile(fichier, Buffer.from(r.data, 'base64'));
  }

  async fermer() {
    try {
      await fetch(`http://127.0.0.1:${this.port}/json/close/${this.cible.id}`);
    } catch {
      // déjà fermé
    }
    this.ws?.close();
  }
}
