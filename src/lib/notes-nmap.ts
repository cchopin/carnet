// Notes tirées d'un scan nmap : une par scan de machine, une par machine et une par port ouvert, reliées
// entre elles. Chaque port reçoit des vérifications à faire, selon son service.

import type { NoteNeuve } from "./api";
import { tr } from "./langue";
import type { Machine, Port, Scan } from "./nmap";

export interface NotesDuScan {
  notes: NoteNeuve[];
  /** Lien vers le scan, à ajouter à la note d'une machine déjà connue. */
  liens: { dossier: string; nom: string; lien: string }[];
  /** Note à montrer une fois l'import fini. */
  accueil: { dossier: string; nom: string };
}

/**
 * Texte venu de la machine scannée, sans rien qui forme un lien, un tableau, une image, une valeur à
 * remplir, ni la personne, le tag ou l'échéance d'une action.
 */
const sur = (texte: string) =>
  texte
    .replace(/[[\]{}|`*<>\\]/g, (c) => ({ "[": "(", "]": ")", "{": "(", "}": ")", "|": "/", "`": "'" })[c] ?? " ")
    .replace(/[@#]/g, " ")
    .replace(/:\/\/|\b(www)\./gi, (_, www?: string) => (www ? `${www} ` : " "))
    .replace(/\((\d{4}-\d{2}-\d{2})\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** Nom de fichier sûr sur tous les systèmes : une adresse IPv6 perd ses deux-points. */
export function nomSur(texte: string): string {
  return texte.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^[.-]+|[.-]+$/g, "").slice(0, 80) || "machine";
}

/** Nom de chaque machine ; deux machines du même nom sont distinguées par leur adresse. */
export function nommer(machines: Machine[]): string[] {
  const bases = machines.map((m) => nomSur(m.nom ?? m.adresse));
  const compte = new Map<string, number>();
  for (const base of bases) compte.set(base.toLowerCase(), (compte.get(base.toLowerCase()) ?? 0) + 1);
  const pris = new Set<string>();
  return bases.map((base, i) => {
    const voulu = compte.get(base.toLowerCase())! > 1 && machines[i].adresse ? `${base}-${nomSur(machines[i].adresse)}` : base;
    let nom = voulu;
    for (let n = 2; pris.has(nom.toLowerCase()); n++) nom = `${voulu}-${n}`;
    pris.add(nom.toLowerCase());
    return nom;
  });
}

const BASES = /^(mysql|mariadb|postgres|ms-sql|oracle|mongod|redis|memcache|couchdb|elasticsearch|cassandra|db2|firebird)/;

/** Vérifications propres à un service : celui que nmap a reconnu, sinon celui du port. */
function verificationsDuService({ service, numero, tls }: Port): string[] {
  const est = (motif: RegExp, ...ports: number[]) => motif.test(service) || (service === "" && ports.includes(numero));
  if (est(/^ssh/, 22)) return [tr("vérifier que seules les clés sont acceptées, sans mot de passe")];
  if (est(/^telnet/, 23)) return [tr("remplacer telnet par SSH : tout y passe en clair")];
  if (est(/^t?ftp/, 21, 69)) return [tr("vérifier que la connexion anonyme est refusée"), tr("prévoir le passage à SFTP : tout y passe en clair")];
  if (est(/^(smtp|submission)/, 25, 587)) return [tr("vérifier que le serveur ne relaie pas le courrier d'inconnus")];
  if (est(/^(domain|dns)/, 53)) return [tr("vérifier que la récursion et le transfert de zone sont refusés de l'extérieur")];
  if (est(/^(microsoft-ds|netbios|smb|samba)/, 139, 445)) {
    return [tr("vérifier que la signature est exigée et que SMBv1 est désactivé"), tr("lister les partages ouverts sans compte")];
  }
  if (est(/^(ms-wbt-server|rdp|vnc)/, 3389, 5900)) {
    return [tr("lister les comptes autorisés à prendre la main"), tr("limiter l'accès au VPN ou au réseau d'administration")];
  }
  if (est(BASES, 1433, 1521, 3306, 5432, 6379, 9200, 27017)) {
    return [tr("vérifier d'où la base répond, et la fermer au reste du réseau"), tr("vérifier qu'aucun compte n'est resté sans mot de passe")];
  }
  if (est(/^snmp/, 161)) return [tr("vérifier que les communautés public et private sont refusées")];
  if (est(/^(ldap|globalcatldap)/, 389, 636)) return [tr("vérifier que la lecture anonyme est refusée")];
  if (est(/^(nfs|rpcbind|mountd)/, 111, 2049)) return [tr("vérifier à qui les partages sont ouverts")];
  if (est(/^(wsman|winrm)/, 5985, 5986)) return [tr("lister les comptes autorisés à administrer à distance")];
  if (est(/^docker/, 2375, 2376)) return [tr("vérifier que l'API Docker exige un certificat")];
  if (tls || est(/^https/, 443, 8443)) return [tr("relever la date de fin du certificat et les versions de TLS acceptées")];
  if (est(/^http/, 80, 8080)) return [tr("vérifier que le site renvoie vers https")];
  return [tr("identifier le service et vérifier qu'il doit être ouvert")];
}

/** Actions proposées pour un port, la plus propre au service d'abord. */
export function verifications(port: Port): string[] {
  const connues = port.version ? [tr("chercher les failles connues de {0}", sur(port.version))] : [];
  return [...verificationsDuService(port), ...connues];
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);
const nomService = (port: Port) => sur(port.tls && port.service === "http" ? "https" : port.service) || tr("service inconnu");
const nomPort = (machine: string, { numero, protocole }: Port) => `${machine} port ${numero}${protocole === "tcp" ? "" : ` ${nomSur(protocole)}`}`;

const SORTIE_MAX = 6000;

/** Bloc de code dont la clôture est plus longue que tout ce qui lui ressemble dans le texte. */
function bloc(texte: string, langage: string): string {
  const longueur = Math.max(2, ...[...texte.matchAll(/`+/g)].map((m) => m[0].length)) + 1;
  const cloture = "`".repeat(longueur);
  return `${cloture}${langage}\n${texte}\n${cloture}`;
}

function notePort(titre: string, port: Port, scan: string): string {
  const sortie = port.scripts.join("\n").replace(/[^\P{Cc}\n\t]/gu, "");
  return [
    `# ${titre}`,
    `**${nomService(port)}**${port.version ? `, ${sur(port.version)}` : ""}. ${tr("Gravité : à évaluer")}`,
    `${tr("Vu par")} [[${scan}]]`,
    `## ${tr("Actions")}`,
    verifications(port).map((v) => `- [ ] ${v}`).join("\n"),
    ...(sortie ? [`## ${tr("Relevé par nmap")}`, bloc(sortie.length > SORTIE_MAX ? `${sortie.slice(0, SORTIE_MAX)}\n[...]` : sortie, "text")] : []),
  ].join("\n\n") + "\n";
}

const entete = (date: string, cible?: string) =>
  ["---", `date: ${date}`, "type: nmap", "tags: [nmap]", ...(cible ? [`${tr("cible")}: ${JSON.stringify(cible)}`] : []), "---", ""].join("\n");

function tableau(colonnes: string[], lignes: string[][]): string {
  return [colonnes, colonnes.map(() => "---"), ...lignes].map((l) => `| ${l.join(" | ")} |`).join("\n");
}

function noteScan(titre: string, nom: string, machine: Machine, commande: string | null, date: string): string {
  const lignes = machine.ports.map((p) => [`[[${nomPort(nom, p)}]]`, nomService(p), sur(p.version), tr("À évaluer"), majuscule(verifications(p)[0])]);
  return entete(date, machine.adresse) + [
    `# ${titre}`,
    `${tr("Machine :")} [[${nom}]]${machine.systeme ? `, ${sur(machine.systeme)}` : ""}`,
    lignes.length > 0
      ? tableau([tr("Port"), tr("Service"), tr("Version"), tr("Gravité"), tr("Prochaine action")], lignes)
      : tr("Aucun port ouvert."),
    ...(commande ? [bloc(commande, "bash")] : []),
  ].join("\n\n") + "\n";
}

/** Machines retenues pour l'import : celles qui ont au moins un port ouvert. */
export const interessantes = (scan: Scan) => scan.machines.filter((m) => m.ports.length > 0);

/** Nombre de notes que donneraient ces machines, sans les préparer. */
export const compter = (machines: Machine[]) =>
  machines.reduce((n, m) => n + 2 + m.ports.length, machines.length > 1 ? 1 : 0);

/** Premier nom libre : un second scan du même jour ne remplace pas le premier. */
function nomLibre(dossier: string, nom: string, pris: ReadonlySet<string>): string {
  let libre = nom;
  for (let n = 2; pris.has(`${dossier}/${libre}.md`.toLowerCase()); n++) libre = `${nom} ${n}`;
  return libre;
}

/**
 * Notes d'un scan, à ranger sous `dossier` (vide pour la racine de l'espace). `pris` donne les
 * chemins des notes de l'espace, en minuscules.
 */
export function notesDuScan(scan: Scan, dossier: string, aujourdhui: string, pris: ReadonlySet<string> = new Set()): NotesDuScan {
  const sous = (nom: string) => (dossier ? `${dossier}/${nom}` : nom);
  const [scans, machines, ports] = [sous("Scans"), sous("Machines"), sous("Ports")];
  const date = scan.date ?? aujourdhui;
  const retenues = interessantes(scan);
  const noms = nommer(retenues);
  const notes: NoteNeuve[] = [];
  const liens: NotesDuScan["liens"] = [];
  const titres = noms.map((nom) => nomLibre(scans, `Nmap ${nom} ${date}`, pris));
  retenues.forEach((machine, i) => {
    const [nom, titre] = [noms[i], titres[i]];
    notes.push({ dossier: scans, nom: titre, contenu: noteScan(titre, nom, machine, scan.commande, date) });
    notes.push({ dossier: machines, nom, contenu: `# ${nom}\n\n#machine\n\n${sur(machine.adresse)}\n\n- [[${titre}]]\n` });
    liens.push({ dossier: machines, nom, lien: `- [[${titre}]]` });
    for (const port of machine.ports) {
      const nomDuPort = nomPort(nom, port);
      notes.push({ dossier: ports, nom: nomDuPort, contenu: notePort(nomDuPort, port, titre) });
    }
  });
  if (retenues.length === 1) return { notes, liens, accueil: { dossier: scans, nom: titres[0] } };
  const ensemble = nomLibre(scans, tr("Scan du réseau {0}", date), pris);
  const lignes = retenues.map((m, i) => [`[[${titres[i]}]]`, sur(m.adresse), m.ports.map((p) => p.numero).join(", ")]);
  const corps = [`# ${ensemble}`, tableau([tr("Machine"), tr("Adresse"), tr("Ports ouverts")], lignes), ...(scan.commande ? [bloc(scan.commande, "bash")] : [])];
  notes.unshift({ dossier: scans, nom: ensemble, contenu: entete(date) + corps.join("\n\n") + "\n" });
  return { notes, liens, accueil: { dossier: scans, nom: ensemble } };
}
