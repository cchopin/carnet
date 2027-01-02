// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { lireScan } from "./nmap";
import { compter, interessantes, nommer, nomSur, notesDuScan, verifications } from "./notes-nmap";

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE nmaprun>
<nmaprun scanner="nmap" args="nmap -sV -sC -oX scan.xml 192.0.2.0/24" start="1798700400" version="7.95">
<host><status state="up"/><address addr="192.0.2.10" addrtype="ipv4"/><address addr="00:00:5E:00:53:01" addrtype="mac"/>
<hostnames><hostname name="srv-web-01.exemple.fr" type="PTR"/><hostname name="srv-web-01" type="user"/></hostnames>
<ports><extraports state="closed" count="996"/>
<port protocol="tcp" portid="443"><state state="open"/><service name="http" product="Apache httpd" version="2.4.49" extrainfo="(Unix)" tunnel="ssl"/><script id="ssl-cert" output="Subject: commonName=srv&#xa;Not valid after:  2026-11-01"/></port>
<port protocol="tcp" portid="22"><state state="open"/><service name="ssh" product="OpenSSH" version="8.2p1"/></port>
<port protocol="tcp" portid="8081"><state state="filtered"/><service name="blackice-icecap"/></port>
<port protocol="udp" portid="161"><state state="open|filtered"/><service name="snmp"/></port></ports>
<os><osmatch name="Linux 5.4" accuracy="96"/></os></host>
<host><status state="up"/><address addr="2001:db8::5" addrtype="ipv6"/><ports><port protocol="udp" portid="53"><state state="open"/><service name="domain"/></port></ports></host>
<host><status state="down"/><address addr="192.0.2.99" addrtype="ipv4"/></host>
</nmaprun>`;

const TEXTE = `$ nmap -sV -sC srv-ad-01
Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-31 10:12 CET
Nmap scan report for srv-ad-01 (192.0.2.20)
Host is up (0.0010s latency).
Not shown: 997 closed tcp ports (reset)
PORT     STATE    SERVICE       VERSION
445/tcp  open     microsoft-ds?
| smb2-security-mode:
|   3:1:1:
|_    Message signing enabled but not required
3389/tcp open     ms-wbt-server Microsoft Terminal Services
8443/tcp filtered https-alt
|_not-me: x
9443/tcp open     ssl/http      nginx 1.18.0
OS details: Microsoft Windows Server 2019

Nmap scan report for 192.0.2.21
Host is up.
All 1000 scanned ports on 192.0.2.21 are in ignored states.
`;

describe("lecture d'un résultat de nmap", () => {
  it("lit le format XML : ports ouverts seulement, par numéro", () => {
    const scan = lireScan(XML);
    expect(scan.commande).toBe("nmap -sV -sC -oX scan.xml 192.0.2.0/24");
    expect(scan.date).toMatch(/^2026-12-3[01]$/);
    expect(scan.machines).toHaveLength(3);
    const [web, dns] = scan.machines;
    expect([web.adresse, web.nom, web.systeme]).toEqual(["192.0.2.10", "srv-web-01", "Linux 5.4"]);
    expect(web.ports.map((p) => p.numero)).toEqual([22, 443]);
    expect(web.ports[1]).toMatchObject({ service: "http", version: "Apache httpd 2.4.49 ((Unix))", tls: true });
    expect(web.ports[1].scripts[0]).toContain("Not valid after:  2026-11-01");
    expect(dns).toMatchObject({ adresse: "2001:db8::5", nom: null, ports: [{ numero: 53, protocole: "udp" }] });
  });

  it("lit le texte affiché, scripts compris", () => {
    const scan = lireScan(TEXTE);
    expect([scan.date, scan.commande]).toEqual(["2026-12-31", "nmap -sV -sC srv-ad-01"]);
    const [ad, autre] = scan.machines;
    expect([ad.nom, ad.adresse, ad.systeme]).toEqual(["srv-ad-01", "192.0.2.20", "Microsoft Windows Server 2019"]);
    expect(ad.ports.map((p) => [p.numero, p.service, p.version, p.tls])).toEqual([
      [445, "microsoft-ds", "", false],
      [3389, "ms-wbt-server", "Microsoft Terminal Services", false],
      [9443, "http", "nginx 1.18.0", true],
    ]);
    expect(ad.ports[0].scripts).toEqual(["smb2-security-mode:\n  3:1:1:\n    Message signing enabled but not required"]);
    expect(ad.ports[1].scripts).toEqual([]);
    expect([autre.nom, autre.adresse, autre.ports.length]).toEqual([null, "192.0.2.21", 0]);
  });

  it("lit la sortie de -oN, et la colonne REASON", () => {
    const texte = `# Nmap 7.95 scan initiated Thu Dec 31 10:12:00 2026 as: nmap -sV --reason -oN s.txt 192.0.2.7
Nmap scan report for 192.0.2.7
PORT   STATE SERVICE REASON         VERSION
22/tcp open  ssh     syn-ack ttl 64 OpenSSH 9.6
`;
    const scan = lireScan(texte);
    expect([scan.date, scan.commande]).toEqual(["2026-12-31", "nmap -sV --reason -oN s.txt 192.0.2.7"]);
    expect(scan.machines[0].ports[0].version).toBe("OpenSSH 9.6");
  });

  it("ne prend pas la raison pour une version", () => {
    const scan = lireScan("Nmap scan report for 192.0.2.7\nPORT   STATE SERVICE REASON\n22/tcp open  ssh     syn-ack ttl 64\n");
    expect(scan.machines[0].ports[0].version).toBe("");
  });

  it("réunit une machine scannée en deux fois", () => {
    const scan = lireScan("Nmap scan report for a (192.0.2.7)\n22/tcp open ssh\n\nNmap scan report for a (192.0.2.7)\n161/udp open snmp\n22/tcp open ssh\n");
    expect(scan.machines).toHaveLength(1);
    expect(scan.machines[0].ports.map((p) => `${p.numero}/${p.protocole}`)).toEqual(["22/tcp", "161/udp"]);
  });

  it("lit vite un fichier fait pour la figer", () => {
    const debut = performance.now();
    lireScan(`Nmap scan report for a\n${"\n".repeat(200_000)}# Nmap ${"scan initiated ".repeat(40_000)}\n${" ".repeat(200_000)}x`);
    expect(performance.now() - debut).toBeLessThan(2000);
  });

  it("refuse ce qui n'est pas un résultat de nmap", () => {
    expect(() => lireScan("<html></html>")).toThrow(/pas un résultat de nmap/);
    expect(() => lireScan(XML.slice(0, 900))).toThrow(/pas un résultat de nmap/);
    expect(() => lireScan(XML.replace("<!DOCTYPE nmaprun>", '<!DOCTYPE nmaprun [<!ENTITY a "b">]>'))).toThrow(/pas un résultat de nmap/);
    expect(() => lireScan("bonjour")).toThrow(/aucune machine trouvée/);
  });
});

describe("notes d'un scan", () => {
  const { notes, accueil } = notesDuScan(lireScan(TEXTE), "Client", "2027-01-02");
  const note = (nom: string) => notes.find((n) => n.nom === nom)!;

  it("crée la note du scan, celle de la machine et une par port ouvert", () => {
    expect(notes.map((n) => `${n.dossier}/${n.nom}`)).toEqual([
      "Client/Scans/Nmap srv-ad-01 2026-12-31",
      "Client/Machines/srv-ad-01",
      "Client/Ports/srv-ad-01 port 445",
      "Client/Ports/srv-ad-01 port 3389",
      "Client/Ports/srv-ad-01 port 9443",
    ]);
    expect(accueil).toEqual({ dossier: "Client/Scans", nom: "Nmap srv-ad-01 2026-12-31" });
  });

  it("relie le scan à ses ports et donne des actions à chacun", () => {
    const scan = note("Nmap srv-ad-01 2026-12-31").contenu;
    expect(scan).toContain("| [[srv-ad-01 port 445]] | microsoft-ds |");
    expect(scan).toContain("[[srv-ad-01]], Microsoft Windows Server 2019");
    const smb = note("srv-ad-01 port 445").contenu;
    expect(smb).toContain("- [ ] vérifier que la signature est exigée");
    expect(smb).toContain("Message signing enabled but not required");
    expect(note("srv-ad-01 port 9443").contenu).toContain("**https**, nginx 1.18.0");
  });

  it("ajoute une note d'ensemble quand il y a plusieurs machines", () => {
    const plusieurs = notesDuScan(lireScan(XML), "", "2027-01-02");
    expect(plusieurs.accueil.nom).toMatch(/^Scan du réseau 2026-12-3[01]$/);
    expect(plusieurs.notes[0].contenu).toContain("| 22, 443 |");
    expect(plusieurs.notes.map((n) => n.nom)).toContain("2001-db8-5 port 53 udp");
  });

  it("ne laisse pas une bannière écrire dans la note autre chose que du texte", () => {
    const pirate = lireScan(TEXTE);
    pirate.machines[0].ports[1].version = "x]] | ![](http://a) [[vol]] {{mdp}} `rm` <b>\\";
    pirate.machines[0].ports[1].scripts = ["titre: ```\n# faux titre\n````\n- [ ] fausse action"];
    const faites = notesDuScan(pirate, "", "2027-01-02").notes;
    const port = faites.find((n) => n.nom.endsWith("3389"))!.contenu;
    const avantBloc = port.slice(0, port.indexOf("`````text"));
    expect(avantBloc).not.toMatch(/\]\] \||!\[|\[\[vol|\{\{|<b>|`/);
    expect(port.trimEnd().endsWith("\n`````")).toBe(true);
    expect(faites[0].contenu.split("\n").filter((l) => l.startsWith("| [[")).every((l) => l.split("|").length === 7)).toBe(true);
  });

  it("ne laisse pas une bannière donner une personne, un tag, un lien ou une échéance", () => {
    const pirate = lireScan(TEXTE);
    pirate.machines[0].ports[1].version = "Foo @paul #urgent http://evil.example www.evil.example [2020-01-01]";
    const port = notesDuScan(pirate, "", "2027-01-02").notes.find((n) => n.nom.endsWith("3389"))!.contenu;
    expect(port).toContain("- [ ] chercher les failles connues de Foo paul urgent http evil.example www evil.example 2020-01-01\n");
  });

  it("annonce le bon nombre de notes", () => {
    for (const source of [TEXTE, XML]) expect(compter(interessantes(lireScan(source)))).toBe(notesDuScan(lireScan(source), "", "2027-01-02").notes.length);
  });

  it("garde les deux scans quand il y en a eu un le même jour", () => {
    const pris = new Set(["scans/nmap srv-ad-01 2026-12-31.md"]);
    const { notes: suite, liens } = notesDuScan(lireScan(TEXTE), "", "2027-01-02", pris);
    expect(suite[0].nom).toBe("Nmap srv-ad-01 2026-12-31 2");
    expect(liens).toEqual([{ dossier: "Machines", nom: "srv-ad-01", lien: "- [[Nmap srv-ad-01 2026-12-31 2]]" }]);
    expect(suite[2].contenu).toContain("[[Nmap srv-ad-01 2026-12-31 2]]");
  });

  it("donne des noms de fichiers sûrs et distincts", () => {
    expect([nomSur("../../etc"), nomSur("a:b/c"), nomSur("..."), nomSur("2001:db8::5")]).toEqual(["etc", "a-b-c", "machine", "2001-db8-5"]);
    const machine = (nom: string, adresse: string) => ({ nom, adresse, systeme: null, ports: [] });
    expect(nommer([machine("web", "192.0.2.1"), machine("WEB", "192.0.2.2"), machine("bd", "192.0.2.3")])).toEqual(["web-192.0.2.1", "WEB-192.0.2.2", "bd"]);
  });

  it("propose une vérification même pour un service inconnu", () => {
    const port = { numero: 4444, protocole: "tcp", service: "", version: "", tls: false, scripts: [] };
    expect(verifications(port)).toEqual(["identifier le service et vérifier qu'il doit être ouvert"]);
    expect(verifications({ ...port, numero: 3306 })).toHaveLength(2);
  });
});
