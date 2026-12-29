//! Le moteur Git intégré face au `git` du système : un appareil qui n'a que libgit2 et un
//! ordinateur partagent un dépôt distant nu, en clair puis chiffré.
#![cfg(feature = "git-integre")]

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Once;

use carnet_lib::chiffrement;
use carnet_lib::git;
use carnet_lib::git_appareil as appareil;
use carnet_lib::git_integre::{self as integre, Bilan, Issue};

const HEURE: &str = "2026-12-29 14h30";

fn preparer() {
    static PREPARATION: Once = Once::new();
    PREPARATION.call_once(|| {
        let trousseau = std::env::temp_dir().join(format!("carnet-trousseau-integre-{}", std::process::id()));
        fs::create_dir_all(&trousseau).unwrap();
        // SAFETY: exécuté une seule fois (`Once`), avant que chaque essai lise ces variables ou lance git.
        unsafe {
            std::env::set_var(chiffrement::VARIABLE_TROUSSEAU, &trousseau);
            std::env::set_var("GIT_CONFIG_GLOBAL", "/dev/null");
            std::env::set_var("GIT_CONFIG_NOSYSTEM", "1");
        }
        chiffrement::definir_binaire(PathBuf::from(env!("CARGO_BIN_EXE_carnet")));
    });
}

fn brut(dossier: &Path, args: &[&str]) -> Vec<u8> {
    let sortie = Command::new("git").current_dir(dossier).args(args).output().unwrap();
    assert!(sortie.status.success(), "git {args:?} : {}", String::from_utf8_lossy(&sortie.stderr));
    sortie.stdout
}

fn texte(dossier: &Path, args: &[&str]) -> String {
    String::from_utf8_lossy(&brut(dossier, args)).trim().to_string()
}

struct Banc {
    dossier: tempfile::TempDir,
    chiffre: bool,
}

impl Banc {
    /// Un ordinateur qui a envoyé trois fichiers, et un appareil qui les a récupérés.
    fn nouveau(chiffre: bool) -> Self {
        preparer();
        let banc = Banc { dossier: tempfile::tempdir().unwrap(), chiffre };
        fs::create_dir(banc.distant()).unwrap();
        brut(&banc.distant(), &["init", "-q", "--bare", "-b", "main"]);
        fs::create_dir_all(banc.mac().join("Projets")).unwrap();
        fs::write(banc.mac().join("Accueil.md"), "# Accueil\n\nun\n\ndeux\n\ntrois\n").unwrap();
        fs::write(banc.mac().join("Projets/Été.md"), "# Été\n").unwrap();
        fs::write(banc.mac().join("image.png"), [0u8, 159, 146, 150, 0]).unwrap();
        git::initialiser(&banc.mac()).unwrap();
        if chiffre {
            git::activer_chiffrement(&banc.mac()).unwrap();
        }
        brut(&banc.mac(), &["remote", "add", "origin", banc.distant().to_str().unwrap()]);
        banc.synchro_mac();
        let bilan = integre::cloner(banc.distant().to_str().unwrap(), &banc.tel(), None, HEURE).unwrap();
        assert_eq!(bilan, a_jour());
        banc
    }

    fn distant(&self) -> PathBuf {
        self.dossier.path().join("distant.git")
    }
    fn mac(&self) -> PathBuf {
        self.dossier.path().join("mac")
    }
    fn tel(&self) -> PathBuf {
        self.dossier.path().join("tel")
    }

    fn synchro_mac(&self) {
        let bilan = git::synchroniser(&self.mac(), "notes: mac").unwrap();
        assert_eq!(bilan.issue, git::Issue::AJour);
    }

    fn synchro_tel(&self) -> Bilan {
        integre::synchroniser(&self.tel(), None, "notes: téléphone", HEURE).unwrap()
    }

    fn commits(&self) -> usize {
        texte(&self.distant(), &["rev-list", "--count", "main"]).parse().unwrap()
    }

    /// Mêmes fichiers des deux côtés, plus rien à envoyer, historique sans fusion, et rien de
    /// lisible dans un dépôt chiffré.
    fn verifier(&self) {
        self.synchro_mac();
        assert_eq!(self.synchro_tel(), a_jour());
        let avant = self.commits();
        self.synchro_mac();
        assert_eq!(self.synchro_tel(), a_jour());
        assert_eq!(self.commits(), avant, "une synchronisation sans changement ne crée pas de commit");
        assert_eq!(contenu(&self.mac()), contenu(&self.tel()));
        assert_eq!(texte(&self.tel(), &["rev-parse", "HEAD"]), texte(&self.mac(), &["rev-parse", "HEAD"]));
        assert_eq!(texte(&self.distant(), &["rev-list", "--merges", "--count", "main"]), "0");
        brut(&self.distant(), &["fsck", "--strict"]);
        if self.chiffre {
            for ligne in texte(&self.distant(), &["rev-list", "--objects", "--all"]).lines() {
                let Some((objet, chemin)) = ligne.split_once(' ') else { continue };
                if texte(&self.distant(), &["cat-file", "-t", objet]) == "blob" && !chiffrement::EN_CLAIR.contains(&chemin) {
                    let octets = brut(&self.distant(), &["cat-file", "blob", objet]);
                    assert!(octets.is_empty() || chiffrement::est_chiffre(&octets), "{chemin} est lisible");
                }
            }
        }
    }
}

fn a_jour() -> Bilan {
    Bilan { issue: Issue::AJour, copies: vec![] }
}

fn contenu(racine: &Path) -> Vec<(String, Vec<u8>)> {
    fn parcourir(racine: &Path, dossier: &Path, liste: &mut Vec<(String, Vec<u8>)>) {
        for entree in fs::read_dir(dossier).unwrap().map(Result::unwrap) {
            let chemin = entree.path();
            if entree.file_name() == ".git" {
            } else if chemin.is_dir() {
                parcourir(racine, &chemin, liste);
            } else {
                liste.push((chemin.strip_prefix(racine).unwrap().to_string_lossy().into_owned(), fs::read(&chemin).unwrap()));
            }
        }
    }
    let mut liste = Vec::new();
    parcourir(racine, racine, &mut liste);
    liste.sort();
    liste
}

fn dans_les_deux_cas(essai: impl Fn(Banc) + Sync) {
    std::thread::scope(|s| {
        for chiffre in [false, true] {
            let essai = &essai;
            s.spawn(move || essai(Banc::nouveau(chiffre)));
        }
    });
}

#[test]
fn recupere_un_espace() {
    dans_les_deux_cas(|banc| {
        assert_eq!(fs::read_to_string(banc.tel().join("Projets/Été.md")).unwrap(), "# Été\n");
        assert_eq!(texte(&banc.tel(), &["-c", "filter.carnet.clean=", "status", "--porcelain", "--untracked-files=no", ".gitignore"]), "");
        banc.verifier();
    });
}

#[test]
fn envoie_cree_supprime_et_renomme() {
    dans_les_deux_cas(|banc| {
        fs::write(banc.tel().join("Capture.md"), "idée\n").unwrap();
        fs::write(banc.tel().join("vide.md"), "").unwrap();
        fs::rename(banc.tel().join("Projets/Été.md"), banc.tel().join("Hiver.md")).unwrap();
        assert_eq!(banc.synchro_tel(), a_jour());
        banc.synchro_mac();
        assert_eq!(fs::read_to_string(banc.mac().join("Capture.md")).unwrap(), "idée\n");
        assert!(!banc.mac().join("Projets").exists());
        fs::remove_file(banc.mac().join("Hiver.md")).unwrap();
        banc.verifier();
        assert!(!banc.tel().join("Hiver.md").exists());
    });
}

#[test]
fn reunit_deux_modifications_de_la_meme_note() {
    dans_les_deux_cas(|banc| {
        fs::write(banc.mac().join("Accueil.md"), "# Accueil\n\nun (mac)\n\ndeux\n\ntrois\n").unwrap();
        banc.synchro_mac();
        fs::write(banc.tel().join("Accueil.md"), "# Accueil\n\nun\n\ndeux\n\ntrois (tel)\n").unwrap();
        assert_eq!(banc.synchro_tel(), a_jour());
        assert_eq!(fs::read_to_string(banc.tel().join("Accueil.md")).unwrap(), "# Accueil\n\nun (mac)\n\ndeux\n\ntrois (tel)\n");
        banc.verifier();
    });
}

#[test]
fn garde_les_deux_versions_qui_se_contredisent() {
    dans_les_deux_cas(|banc| {
        for (racine, mot) in [(banc.mac(), "mac"), (banc.tel(), "tel")] {
            fs::write(racine.join("Accueil.md"), format!("# Accueil\n\n{mot}\n")).unwrap();
            fs::write(racine.join("image.png"), [0, 1, mot.len() as u8, mot.as_bytes()[0]]).unwrap();
            fs::write(racine.join("Neuve.md"), format!("{mot}\n")).unwrap();
        }
        banc.synchro_mac();
        let copie = |nom: &str, ext: &str| format!("{nom} (version locale {HEURE}).{ext}");
        assert_eq!(banc.synchro_tel().copies, [copie("Accueil", "md"), copie("Neuve", "md"), copie("image", "png")]);
        assert_eq!(fs::read_to_string(banc.tel().join("Accueil.md")).unwrap(), "# Accueil\n\nmac\n");
        assert_eq!(fs::read_to_string(banc.tel().join(copie("Accueil", "md"))).unwrap(), "# Accueil\n\ntel\n");
        banc.verifier();
    });
}

#[test]
fn une_modification_l_emporte_sur_une_suppression() {
    dans_les_deux_cas(|banc| {
        fs::remove_file(banc.mac().join("Accueil.md")).unwrap();
        fs::write(banc.mac().join("Projets/Été.md"), "# Été\n\nmac\n").unwrap();
        banc.synchro_mac();
        fs::write(banc.tel().join("Accueil.md"), "tel\n").unwrap();
        fs::remove_file(banc.tel().join("Projets/Été.md")).unwrap();
        assert_eq!(banc.synchro_tel(), a_jour());
        assert_eq!(fs::read_to_string(banc.tel().join("Accueil.md")).unwrap(), "tel\n");
        assert_eq!(fs::read_to_string(banc.tel().join("Projets/Été.md")).unwrap(), "# Été\n\nmac\n");
        banc.verifier();
    });
}

#[test]
fn un_fichier_et_un_dossier_du_meme_nom() {
    dans_les_deux_cas(|banc| {
        fs::create_dir(banc.mac().join("sujet")).unwrap();
        fs::write(banc.mac().join("sujet/note.md"), "mac\n").unwrap();
        banc.synchro_mac();
        fs::write(banc.tel().join("sujet"), "tel\n").unwrap();
        assert_eq!(banc.synchro_tel().copies, [format!("sujet (version locale {HEURE})")]);
        assert_eq!(fs::read_to_string(banc.tel().join("sujet/note.md")).unwrap(), "mac\n");
        banc.verifier();
    });
}

#[test]
fn reprend_apres_une_interruption() {
    dans_les_deux_cas(|banc| {
        // Le disque a reçu une partie de l'état distant, mais HEAD n'a pas avancé.
        fs::write(banc.mac().join("Accueil.md"), "mac\n").unwrap();
        fs::write(banc.mac().join("Suite.md"), "suite\n").unwrap();
        fs::remove_file(banc.mac().join("image.png")).unwrap();
        banc.synchro_mac();
        fs::write(banc.tel().join("Accueil.md"), "mac\n").unwrap();
        fs::remove_file(banc.tel().join("image.png")).unwrap();
        let avant = banc.commits();
        assert_eq!(banc.synchro_tel(), a_jour());
        assert_eq!(banc.commits(), avant);
        banc.verifier();
    });
}

#[test]
fn ne_supprime_pas_ce_que_l_appareil_ne_represente_pas() {
    dans_les_deux_cas(|banc| {
        std::os::unix::fs::symlink("Accueil.md", banc.mac().join("lien.md")).unwrap();
        banc.synchro_mac();
        fs::write(banc.tel().join("Capture.md"), "idée\n").unwrap();
        assert_eq!(banc.synchro_tel(), a_jour());
        assert_eq!(banc.synchro_tel(), a_jour());
        assert!(texte(&banc.distant(), &["ls-tree", "main", "lien.md"]).starts_with("120000"));
    });
}

#[test]
fn un_secret_arrete_tout() {
    dans_les_deux_cas(|banc| {
        let avant = banc.commits();
        fs::write(banc.tel().join("Acces.md"), format!("ghp_{}\n", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8")).unwrap();
        assert!(matches!(banc.synchro_tel().issue, Issue::Secrets(s) if s.len() == 1));
        assert_eq!(banc.commits(), avant);
    });
}

#[test]
fn refuse_un_chiffrement_retire_ou_change() {
    let banc = Banc::nouveau(true);
    let pirate = banc.dossier.path().join("pirate");
    brut(banc.dossier.path(), &["clone", "-q", banc.distant().to_str().unwrap(), "pirate"]);
    for attaque in 0..2 {
        if attaque == 0 {
            fs::remove_file(pirate.join(chiffrement::FICHIER)).unwrap();
        } else {
            let reglage = chiffrement::Reglage { version: 1, destinataire: chiffrement::generer().1 };
            fs::create_dir_all(pirate.join(".carnet")).unwrap();
            fs::write(pirate.join(chiffrement::FICHIER), serde_json::to_string(&reglage).unwrap()).unwrap();
        }
        brut(&pirate, &["add", "-A", ".carnet"]);
        brut(&pirate, &["-c", "user.name=x", "-c", "user.email=x@x", "commit", "-qm", "x"]);
        brut(&pirate, &["push", "-q"]);
        fs::write(banc.tel().join("Privé.md"), "privé\n").unwrap();
        let avant = banc.commits();
        assert!(integre::synchroniser(&banc.tel(), None, "x", HEURE).is_err());
        assert_eq!(banc.commits(), avant);
        assert!(banc.tel().join(chiffrement::FICHIER).exists());
    }
}

#[test]
fn sans_la_cle_rien_n_est_ecrit() {
    let banc = Banc::nouveau(true);
    let cle = chiffrement::destinataire(&banc.mac()).unwrap();
    let secret = chiffrement::trousseau::lire(&cle).unwrap().unwrap();
    chiffrement::trousseau::supprimer(&cle).unwrap();
    let autre = banc.dossier.path().join("autre");
    let bilan = integre::cloner(banc.distant().to_str().unwrap(), &autre, None, HEURE).unwrap();
    assert_eq!(bilan.issue, Issue::Verrouille(cle.clone()));
    // Seul le réglage de chiffrement arrive : il dit quelle clé demander.
    let presents: Vec<String> = contenu(&autre).into_iter().map(|(chemin, _)| chemin).collect();
    assert_eq!(presents, [chiffrement::FICHIER]);
    // La clé arrive : la même synchronisation reprend.
    chiffrement::trousseau::ecrire(&cle, &secret).unwrap();
    assert_eq!(integre::synchroniser(&autre, None, "x", HEURE).unwrap(), a_jour());
    assert_eq!(contenu(&autre), contenu(&banc.mac()));
}

#[test]
fn part_d_un_depot_distant_vide() {
    preparer();
    let dossier = tempfile::tempdir().unwrap();
    let (distant, tel) = (dossier.path().join("d.git"), dossier.path().join("tel"));
    fs::create_dir(&distant).unwrap();
    brut(&distant, &["init", "-q", "--bare", "-b", "main"]);
    assert_eq!(integre::cloner(distant.to_str().unwrap(), &tel, None, HEURE).unwrap(), a_jour());
    fs::write(tel.join("Une.md"), "une\n").unwrap();
    assert_eq!(integre::synchroniser(&tel, None, "notes: première", HEURE).unwrap(), a_jour());
    assert_eq!(texte(&distant, &["show", "main:Une.md"]), "une");
}

#[test]
fn refuse_les_adresses_ssh() {
    preparer();
    let dossier = tempfile::tempdir().unwrap();
    for url in ["git@github.com:a/b.git", "ssh://git@github.com/a/b"] {
        assert!(integre::cloner(url, &dossier.path().join("x"), None, HEURE).is_err());
    }
}

/// Modifications au hasard des deux côtés : chaque ligne ajoutée porte un numéro unique et n'est
/// jamais retirée, elle doit donc se retrouver des deux côtés à la fin.
#[test]
fn aucune_ligne_ne_se_perd_au_hasard() {
    dans_les_deux_cas(|banc| {
        let graine = if banc.chiffre { 0x9e37_79b9_u64 } else { 0x1234_5678 };
        let mut etat = graine;
        let mut hasard = |n: usize| {
            etat ^= etat << 13;
            etat ^= etat >> 7;
            etat ^= etat << 17;
            (etat % n as u64) as usize
        };
        let mut lignes = Vec::new();
        for tour in 0..5 {
            for racine in [banc.mac(), banc.tel()] {
                for _ in 0..hasard(4) {
                    let note = racine.join(format!("note{}.md", hasard(4)));
                    let ligne = format!("ligne-{}-fin", lignes.len());
                    let mut texte: Vec<String> = fs::read_to_string(&note).unwrap_or_default().lines().map(str::to_string).collect();
                    texte.insert(hasard(texte.len() + 1), ligne.clone());
                    fs::write(&note, texte.join("\n") + "\n").unwrap();
                    lignes.push(ligne);
                }
                if hasard(4) == 0 {
                    // Un renommage est une suppression et un ajout : rien ne doit disparaître.
                    let _ = fs::rename(racine.join(format!("note{}.md", hasard(4))), racine.join(format!("rangée{tour}.md")));
                }
            }
            // L'ordinateur s'arrête sur un conflit : c'est donc toujours lui qui passe en premier,
            // et l'appareil, le seul moteur essayé ici, qui réunit les versions.
            banc.synchro_mac();
            integre::synchroniser(&banc.tel(), None, "tel", &format!("tour {tour}")).unwrap();
            banc.synchro_mac();
        }
        banc.verifier();
        let tout: String = contenu(&banc.tel()).iter().map(|(_, c)| String::from_utf8_lossy(c).into_owned()).collect();
        let perdues: Vec<_> = lignes.iter().filter(|l| !tout.contains(*l)).collect();
        assert!(perdues.is_empty(), "graine {graine:x} : {perdues:?} sur {}", lignes.len());
    });
}

// --- Ce que l'interface du téléphone appelle ---

#[test]
fn l_etat_et_l_historique_sont_ceux_de_l_ordinateur() {
    dans_les_deux_cas(|banc| {
        let tel = banc.tel();
        assert_eq!(appareil::etat(&tel).unwrap(), git::etat(&tel).unwrap());
        fs::write(tel.join("Accueil.md"), "# Accueil\n\nneuf\n").unwrap();
        fs::write(tel.join("Courses.md"), "- [ ] pain\n").unwrap();
        fs::remove_file(tel.join("Projets/Été.md")).unwrap();
        assert_eq!(appareil::etat(&tel).unwrap().modifications, 3);

        assert_eq!(appareil::committer(&tel, "notes: sur place").unwrap(), git::Commit::Fait);
        assert_eq!(appareil::committer(&tel, "notes: sur place").unwrap(), git::Commit::Rien);
        let etat = appareil::etat(&tel).unwrap();
        assert_eq!((etat.modifications, etat.a_envoyer), (0, 1));

        let bilan = appareil::synchroniser(&tel, "notes: téléphone").unwrap();
        assert_eq!((bilan.issue, bilan.etat.a_envoyer), (git::Issue::AJour, 0));
        banc.verifier();

        let (ici, ailleurs) = (appareil::historique(&tel, "Accueil.md").unwrap(), git::historique(&banc.mac(), "Accueil.md").unwrap());
        // À l'heure universelle, Git écrit « Z » et le Git intégré « +00:00 » : le même instant.
        let en_z = |versions: &[git::Version]| versions.iter().cloned().map(|v| git::Version { date: v.date.replace("+00:00", "Z"), ..v }).collect::<Vec<_>>();
        assert_eq!(en_z(&ici), en_z(&ailleurs));
        assert_eq!(ici.len(), 2);
        assert_eq!(appareil::contenu_version(&tel, &ici[0].commit, &ici[0].chemin).unwrap(), "# Accueil\n\nneuf\n");
        assert_eq!(appareil::contenu_version(&tel, &ici[1].commit, &ici[1].chemin).unwrap(), "# Accueil\n\nun\n\ndeux\n\ntrois\n");
        assert!(appareil::contenu_version(&tel, &ici[1].commit, "Courses.md").is_err());
    });
}

#[test]
fn l_historique_suit_une_note_deplacee() {
    let banc = Banc::nouveau(false);
    let tel = banc.tel();
    fs::rename(tel.join("Accueil.md"), tel.join("Projets/Départ.md")).unwrap();
    appareil::synchroniser(&tel, "notes: déplacée").unwrap();
    let chemins: Vec<String> = appareil::historique(&tel, "Projets/Départ.md").unwrap().into_iter().map(|v| v.chemin).collect();
    assert_eq!(chemins, ["Projets/Départ.md", "Accueil.md"]);
}

#[test]
fn un_conflit_devient_une_copie_annoncee() {
    let banc = Banc::nouveau(false);
    fs::write(banc.mac().join("Accueil.md"), "du mac\n").unwrap();
    banc.synchro_mac();
    fs::write(banc.tel().join("Accueil.md"), "du téléphone\n").unwrap();
    let bilan = appareil::synchroniser(&banc.tel(), "notes: téléphone").unwrap();
    assert_eq!((bilan.issue, bilan.copies.len(), bilan.etat.conflit), (git::Issue::AJour, 1, false));
    assert_eq!(fs::read_to_string(banc.tel().join(&bilan.copies[0])).unwrap(), "du téléphone\n");
}

#[test]
fn un_espace_verrouille_s_ouvre_avec_sa_cle() {
    let banc = Banc::nouveau(true);
    let destinataire = chiffrement::destinataire(&banc.mac()).unwrap();
    let secret = chiffrement::trousseau::lire(&destinataire).unwrap().unwrap();
    chiffrement::trousseau::supprimer(&destinataire).unwrap();
    let neuf = banc.dossier.path().join("neuf");
    appareil::cloner(banc.distant().to_str().unwrap(), &neuf).unwrap();
    assert_eq!(appareil::etat(&neuf).unwrap().chiffrement, chiffrement::Etat::Verrouille);
    assert_eq!(appareil::synchroniser(&neuf, "notes").unwrap().issue, git::Issue::Verrouille);
    assert!(!neuf.join("Accueil.md").exists());

    assert!(appareil::deverrouiller(&neuf, &chiffrement::generer().0).is_err());
    appareil::deverrouiller(&neuf, &secret).unwrap();
    assert_eq!(appareil::synchroniser(&neuf, "notes").unwrap().issue, git::Issue::AJour);
    assert_eq!(contenu(&neuf), contenu(&banc.mac()));
    banc.verifier();
}

#[test]
fn un_espace_local_garde_son_historique() {
    preparer();
    let dossier = tempfile::tempdir().unwrap();
    let racine = dossier.path().join("perso");
    fs::create_dir(&racine).unwrap();
    fs::write(racine.join("a.md"), "a\n").unwrap();
    let bilan = appareil::synchroniser(&racine, "notes: local").unwrap();
    assert_eq!((bilan.issue, bilan.etat.distant, bilan.etat.modifications), (git::Issue::Local, None, 0));
    assert_eq!(appareil::historique(&racine, "a.md").unwrap().len(), 1);
    fs::write(racine.join("a.md"), format!("ghp_{}\n", "a1B2".repeat(9))).unwrap();
    assert_eq!(appareil::synchroniser(&racine, "notes: local").unwrap().issue, git::Issue::Secrets);
    assert_eq!(texte(&racine, &["rev-list", "--count", "HEAD"]), "1");

    appareil::definir_distant(&racine, Some("https://github.com/a/b.git")).unwrap();
    assert_eq!(appareil::distant(&racine).unwrap().as_deref(), Some("https://github.com/a/b.git"));
    assert!(appareil::definir_distant(&racine, Some("https://moi:secret@github.com/a/b.git")).is_err());
    appareil::definir_distant(&racine, None).unwrap();
    assert_eq!(appareil::distant(&racine).unwrap(), None);
}

#[test]
fn un_espace_dans_un_depot_partage() {
    let banc = Banc::nouveau(false);
    fs::create_dir(banc.tel().join(".carnet")).unwrap();
    for (chemin, prefixe) in [(banc.tel(), ""), (banc.tel().join("Projets"), "Projets")] {
        let (ici, ailleurs) = (appareil::depot_de(&chemin), git::depot_de(&chemin));
        assert_eq!(ici.prefixe, prefixe);
        assert_eq!((ici.racine.canonicalize().unwrap(), ici.prefixe), (ailleurs.racine.canonicalize().unwrap(), ailleurs.prefixe));
    }
}

#[test]
fn un_clonage_echoue_ne_laisse_rien() {
    preparer();
    let dossier = tempfile::tempdir().unwrap();
    let cible = dossier.path().join("espace");
    assert!(appareil::cloner(dossier.path().join("absent.git").to_str().unwrap(), &cible).is_err());
    assert!(!cible.join(".git").exists());
}
