// Lecture d'un résultat de nmap : le format XML (-oX) ou le texte affiché (-oN, ou copié du terminal).
// Carnet ne lance jamais nmap : il ne fait que lire ce qu'on lui donne.

import { tr } from "./langue";

export interface Port {
  numero: number;
  protocole: string;
  service: string;
  /** Produit et version annoncés, ou vide. */
  version: string;
  /** Le service passe par TLS. */
  tls: boolean;
  /** Sorties des scripts de nmap pour ce port. */
  scripts: string[];
}

export interface Machine {
  adresse: string;
  nom: string | null;
  systeme: string | null;
  /** Ports ouverts seulement, par numéro. */
  ports: Port[];
}

export interface Scan {
  commande: string | null;
  /** Date du scan, AAAA-MM-JJ. */
  date: string | null;
  machines: Machine[];
}

export const TAILLE_MAX = 30 * 1024 * 1024;

/** Une bannière est écrite par la machine scannée : elle tient sur une ligne, sans caractère de contrôle. */
const ligne = (texte: string | null | undefined) =>
  (texte ?? "")
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ")
    .trim()
    .slice(0, 200);

const jourDe = (date: Date) =>
  Number.isNaN(date.getTime())
    ? null
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const parNumero = (ports: Port[]) => ports.sort((a, b) => a.numero - b.numero || a.protocole.localeCompare(b.protocole));

// --- Format XML ---

function portXml(port: Element): Port | null {
  const numero = Number(port.getAttribute("portid"));
  if (port.querySelector(":scope > state")?.getAttribute("state") !== "open" || !Number.isInteger(numero)) return null;
  const service = port.querySelector(":scope > service");
  const lire = (nom: string) => service?.getAttribute(nom) ?? "";
  return {
    numero,
    protocole: ligne(port.getAttribute("protocol")) || "tcp",
    service: ligne(lire("name")),
    version: ligne([lire("product"), lire("version"), lire("extrainfo") && `(${lire("extrainfo")})`].filter(Boolean).join(" ")),
    tls: lire("tunnel") === "ssl",
    scripts: [...port.querySelectorAll(":scope > script")].map((s) => `${ligne(s.getAttribute("id"))}: ${(s.getAttribute("output") ?? "").trim()}`),
  };
}

function machineXml(hote: Element): Machine {
  const adresses = [...hote.querySelectorAll(":scope > address")].filter((a) => a.getAttribute("addrtype") !== "mac");
  const noms = [...hote.querySelectorAll(":scope > hostnames > hostname")];
  // Le nom donné à nmap passe avant celui que le réseau annonce.
  const nom = noms.find((n) => n.getAttribute("type") === "user") ?? noms[0];
  return {
    adresse: ligne(adresses[0]?.getAttribute("addr")),
    nom: ligne(nom?.getAttribute("name")) || null,
    systeme: ligne(hote.querySelector(":scope > os > osmatch")?.getAttribute("name")) || null,
    ports: parNumero([...hote.querySelectorAll(":scope > ports > port")].map(portXml).filter((p) => p !== null)),
  };
}

function lireXml(texte: string): Scan {
  // nmap n'écrit jamais d'entité : un fichier qui en déclare cherche à faire lire ou gonfler autre chose.
  if (/<!ENTITY/i.test(texte)) throw new Error(tr("ce fichier n'est pas un résultat de nmap"));
  const document = new DOMParser().parseFromString(texte, "application/xml");
  const racine = document.documentElement;
  // Selon le moteur, un fichier coupé garde sa racine et signale l'erreur à l'intérieur.
  if (racine.nodeName !== "nmaprun" || document.getElementsByTagName("parsererror").length > 0) throw new Error(tr("ce fichier n'est pas un résultat de nmap, ou il est incomplet"));
  const debut = Number(racine.getAttribute("start"));
  return {
    commande: ligne(racine.getAttribute("args")) || null,
    date: debut > 0 ? jourDe(new Date(debut * 1000)) : null,
    machines: [...racine.querySelectorAll(":scope > host")].map(machineXml),
  };
}

// --- Texte affiché ---

const RAPPORT = /^Nmap scan report for (\S+)(?: \(([^()\s]+)\))?/;
const PORT = /^(\d{1,5})\/(\w+)\s+open\s+(\S+)(.*)$/;

/** Première ligne qui répond au motif. Ligne par ligne, et bornée : un fichier étrange ne fige pas la fenêtre. */
function premiere(lignes: string[], motif: RegExp): RegExpExecArray | null {
  for (const source of lignes) {
    const trouve = motif.exec(source.slice(0, 2000));
    if (trouve) return trouve;
  }
  return null;
}

function dateDuTexte(lignes: string[]): string | null {
  const iso = premiere(lignes, /^Starting Nmap .* at (\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const longue = premiere(lignes, /^# Nmap .* scan initiated (.+?) as:/);
  return longue ? jourDe(new Date(longue[1])) : null;
}

/** Version écrite au bout d'une ligne de port. Avec `--reason`, une colonne la précède ; sans `-sV`, il n'y en a pas. */
function versionDuTexte(source: string, reste: string, colonne: number): string {
  return ligne(colonne > 0 ? source.slice(colonne) : reste);
}

/** Colonne où lire la version, d'après l'en-tête de la liste ; -1 quand elle suit le service. */
function versionEn(entete: string): number {
  if (!entete.includes("REASON")) return -1;
  const colonne = entete.indexOf("VERSION");
  return colonne < 0 ? Infinity : colonne;
}

function lireTexte(texte: string): Scan {
  const machines: Machine[] = [];
  let machine: Machine | null = null;
  let port: Port | null = null;
  let colonne = -1;
  const lignes = texte.split(/\r?\n/);
  for (const source of lignes) {
    const rapport = RAPPORT.exec(source);
    if (rapport) {
      const [, premier, second] = rapport;
      machine = { adresse: ligne(second ?? premier), nom: second ? ligne(premier) : null, systeme: null, ports: [] };
      machines.push(machine);
      port = null;
      continue;
    }
    if (!machine) continue;
    if (/^PORT\s+STATE\s+SERVICE/.test(source)) colonne = versionEn(source);
    const trouve = PORT.exec(source);
    if (trouve) {
      const service = trouve[3].replace(/\?$/, "");
      port = {
        numero: Number(trouve[1]),
        protocole: trouve[2],
        service: service.replace(/^ssl\//, ""),
        version: versionDuTexte(source, trouve[4], colonne),
        tls: service.startsWith("ssl/"),
        scripts: [],
      };
      machine.ports.push(port);
    } else if (port && /^\|/.test(source)) {
      const suite = source.replace(/^\|[_ ]?/, "");
      // Un script commence sans retrait ; la suite de sa sortie est en retrait.
      if (/^\S/.test(suite) || port.scripts.length === 0) port.scripts.push(suite);
      else port.scripts[port.scripts.length - 1] += `\n${suite}`;
    } else {
      // Un port fermé ou filtré, ou la fin de la liste : ce qui suit n'est plus au port précédent.
      port = null;
      const systeme = /^(?:OS details|Running): (.+)$/.exec(source);
      if (systeme) machine.systeme = ligne(systeme[1]);
    }
  }
  if (machines.length === 0) throw new Error(tr("aucune machine trouvée : donnez le résultat de nmap, en XML (-oX) ou tel qu'il s'affiche"));
  machines.forEach((m) => parNumero(m.ports));
  const commande = premiere(lignes, /^# Nmap .* as: (.+)$/) ?? premiere(lignes, /^[$#%>]?\s*((?:sudo\s+)?nmap\s.+)$/);
  return { commande: commande ? ligne(commande[1]) : null, date: dateDuTexte(lignes), machines };
}

/** Une machine scannée en plusieurs fois (TCP puis UDP, par exemple) n'en fait qu'une. */
function reunir(machines: Machine[]): Machine[] {
  const connues = new Map<string, Machine>();
  for (const machine of machines) {
    const cle = `${machine.adresse} ${(machine.nom ?? "").toLowerCase()}`;
    const connue = connues.get(cle);
    if (!connue) {
      connues.set(cle, { ...machine });
      continue;
    }
    const nouveaux = machine.ports.filter((p) => !connue.ports.some((q) => q.numero === p.numero && q.protocole === p.protocole));
    connue.ports = parNumero([...connue.ports, ...nouveaux]);
    connue.systeme ??= machine.systeme;
  }
  return [...connues.values()];
}

/** Lit un résultat de nmap. Lève une erreur lisible s'il n'en est pas un. */
export function lireScan(texte: string): Scan {
  if (texte.length > TAILLE_MAX) throw new Error(tr("ce résultat est trop volumineux (30 Mo au plus)"));
  const debut = texte.replace(/^\uFEFF/, "").trimStart();
  const scan = debut.startsWith("<") ? lireXml(debut) : lireTexte(debut);
  return { ...scan, machines: reunir(scan.machines) };
}
