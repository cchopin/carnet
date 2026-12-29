//! Synchronisation sans programme `git`, par la bibliothèque libgit2 : pour les systèmes qui
//! n'en ont pas (iOS, Android). L'application de bureau garde `git.rs`.
//!
//! Les deux moteurs partagent les mêmes dépôts : même format chiffré, même historique linéaire.
//! Celui-ci ne rejoue pas les commits : il compare trois états complets de l'espace (le dernier
//! point commun, le disque, le dépôt distant), en clair, et en fait un seul commit posé sur le
//! dépôt distant. Il ne s'arrête jamais sur un conflit : la version distante garde le nom de la
//! note, celle de l'appareil est mise à côté, dans une copie.
//!
//! Le disque fait foi. `HEAD` n'avance qu'une fois le disque à jour : une synchronisation
//! interrompue à n'importe quel moment se reprend en la relançant.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use git2::{Commit, FetchOptions, Oid, PushOptions, RemoteCallbacks, Repository, Signature};
use sha2::{Digest, Sha256};

use crate::chiffrement::{self, filtre::Memoire};
use crate::erreur::{Erreur, Resultat};
use crate::secrets::{self, Trouvaille};
use crate::{fichiers, git, transport_git};

const FICHIER_ORDINAIRE: i32 = 0o100644;
const FICHIER_EXECUTABLE: i32 = 0o100755;
/// Reprises quand le dépôt distant ou le disque change pendant la synchronisation.
const ESSAIS: usize = 4;

impl From<git2::Error> for Erreur {
    fn from(e: git2::Error) -> Self {
        let message = e.message();
        Erreur::message(if message.contains(transport_git::REFUS) {
            "accès refusé par le dépôt distant : vérifiez le token".to_string()
        } else if let Some((_, cause)) = message.split_once(transport_git::INJOIGNABLE) {
            format!("dépôt distant injoignable : {}", cause.trim_start_matches([' ', ':']))
        } else {
            format!("dépôt Git : {message}")
        })
    }
}

#[derive(Debug, PartialEq)]
pub enum Issue {
    AJour,
    /// Un secret est écrit dans une note modifiée : rien n'a été reçu ni envoyé.
    Secrets(Vec<Trouvaille>),
    /// Espace chiffré dont la clé, pour cette clé publique, manque sur l'appareil.
    Verrouille(String),
}

#[derive(Debug, PartialEq)]
pub struct Bilan {
    pub issue: Issue,
    /// Copies créées parce qu'une note a été modifiée des deux côtés au même endroit.
    pub copies: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Debug)]
struct Entree {
    mode: i32,
    objet: Oid,
}

impl Entree {
    fn ordinaire(&self) -> bool {
        matches!(self.mode, FICHIER_ORDINAIRE | FICHIER_EXECUTABLE)
    }
}

/// Tous les fichiers d'un état de l'espace, par chemin.
type Arbre = BTreeMap<String, Entree>;

/// L'espace tel que lu sur le disque.
#[derive(Default)]
struct Disque {
    arbre: Arbre,
    /// Empreinte du contenu lu, pour ne pas écraser ce qui a changé depuis.
    empreintes: BTreeMap<String, [u8; 32]>,
    secrets: Vec<Trouvaille>,
}

struct Cle {
    destinataire: String,
    secret: String,
    memoire: Option<Memoire>,
}

struct Depot<'a> {
    racine: &'a Path,
    depot: Repository,
    jeton: Option<&'a str>,
    cle: Option<Cle>,
}

/// Prépare un dossier vide pour recevoir l'espace, puis le récupère.
pub fn cloner(url: &str, racine: &Path, jeton: Option<&str>, horodatage: &str) -> Resultat<Bilan> {
    let url = adresse(url)?;
    std::fs::create_dir_all(racine)?;
    if std::fs::read_dir(racine)?.next().is_some() {
        return Err(Erreur::message("le dossier de destination n'est pas vide"));
    }
    let mut options = git2::RepositoryInitOptions::new();
    options.initial_head("main")?.no_reinit(true);
    let depot = Repository::init_opts(racine, &options)?;
    depot.remote("origin", url)?;
    synchroniser(racine, jeton, "", horodatage)
}

/// Enregistre les modifications du disque, reçoit celles du dépôt distant et envoie le tout.
/// `horodatage` nomme les copies faites en cas de conflit. L'appelant tient `git::verrouiller`.
pub fn synchroniser(racine: &Path, jeton: Option<&str>, message: &str, horodatage: &str) -> Resultat<Bilan> {
    let mut espace = Depot { jeton, ..Depot::ouvrir(racine)? };
    let mut copies = Vec::new();
    for _ in 0..ESSAIS {
        if let Some(issue) = espace.passer(message, horodatage, &mut copies)? {
            copies.dedup();
            return Ok(Bilan { issue, copies });
        }
    }
    Err(Erreur::message("l'espace change sans arrêt pendant la synchronisation : réessayez dans un instant"))
}

/// Enregistre l'état du disque dans l'historique de l'appareil, sans réseau.
pub fn enregistrer(racine: &Path, message: &str) -> Resultat<Issue> {
    Depot::ouvrir(racine)?.enregistrer_sur_place(message)
}

/// Nombre de fichiers ajoutés, modifiés ou supprimés depuis le dernier enregistrement.
pub fn modifications(racine: &Path) -> Resultat<usize> {
    let mut espace = Depot::ouvrir(racine)?;
    let local = espace.commit("HEAD")?;
    if espace.ouvrir_la_cle(local, None)?.is_some() {
        return Ok(0);
    }
    let connu = espace.arbre(local)?;
    let disque = espace.lire_disque(&connu)?.arbre;
    let supprimes = connu.keys().filter(|c| !disque.contains_key(*c)).count();
    Ok(supprimes + disque.iter().filter(|(c, e)| connu.get(*c) != Some(e)).count())
}

/// Adresse de dépôt que ce moteur sait joindre : pas de SSH.
pub(crate) fn adresse(url: &str) -> Resultat<&str> {
    let url = git::sans_secret(git::valider_url(url)?)?;
    if url.starts_with("ssh://") || (!url.contains("://") && !Path::new(url).is_absolute()) {
        return Err(Erreur::message("sur cet appareil, l'adresse du dépôt doit commencer par https://"));
    }
    Ok(url)
}

fn empreinte(octets: &[u8]) -> [u8; 32] {
    Sha256::digest(octets).into()
}

impl<'a> Depot<'a> {
    fn ouvrir(racine: &'a Path) -> Resultat<Self> {
        let depot = Repository::open_ext(racine, git2::RepositoryOpenFlags::NO_SEARCH, [] as [&Path; 0])?;
        Ok(Depot { racine, depot, jeton: None, cle: None })
    }
}

impl Depot<'_> {
    fn enregistrer_sur_place(&mut self, message: &str) -> Resultat<Issue> {
        let local = self.commit("HEAD")?;
        if let Some(destinataire) = self.ouvrir_la_cle(local, None)? {
            return Ok(Issue::Verrouille(destinataire));
        }
        let connu = self.arbre(local)?;
        let disque = self.lire_disque(&connu)?;
        if !disque.secrets.is_empty() {
            return Ok(Issue::Secrets(disque.secrets));
        }
        if let Some(commit) = self.enregistrer(&disque.arbre, &connu, &Arbre::new(), local, None, message)? {
            self.avancer(&self.branche()?, commit)?;
        }
        Ok(Issue::AJour)
    }

    /// Un tour complet. `None` : le disque ou le dépôt distant a changé entre-temps, à refaire.
    fn passer(&mut self, message: &str, horodatage: &str, copies: &mut Vec<String>) -> Resultat<Option<Issue>> {
        let branche = self.recevoir()?;
        let suivi = format!("refs/remotes/origin/{branche}");
        let distant = self.commit(&suivi)?;
        let local = self.commit("HEAD")?;
        let commun = match (&local, &distant) {
            (Some(l), Some(d)) => match self.depot.merge_base(*l, *d) {
                Ok(commun) => Some(commun),
                Err(e) if e.code() == git2::ErrorCode::NotFound => None,
                Err(e) => return Err(e.into()),
            },
            _ => None,
        };
        if let Some(destinataire) = self.ouvrir_la_cle(commun.or(local), distant)? {
            self.poser_reglage(distant)?;
            return Ok(Some(Issue::Verrouille(destinataire)));
        }

        let connu = self.arbre(local)?;
        let disque = self.lire_disque(&connu)?;
        if !disque.secrets.is_empty() {
            return Ok(Some(Issue::Secrets(disque.secrets)));
        }
        let arbre_distant = self.arbre(distant)?;
        let mut nouvelles = Vec::new();
        let fusion = if distant.is_some() {
            self.fusionner(&self.arbre(commun)?, &disque.arbre, &arbre_distant, horodatage, &mut nouvelles)?
        } else {
            disque.arbre.clone()
        };
        self.verifier_chiffrement(&fusion, &arbre_distant)?;

        let commit = self.enregistrer(&fusion, &connu, &arbre_distant, local, distant, message)?;
        if !self.poser(&fusion, &disque)? {
            return Ok(None);
        }
        copies.append(&mut nouvelles);
        let Some(commit) = commit else { return Ok(Some(Issue::AJour)) };
        self.avancer(&branche, commit)?;
        Ok((Some(commit) == distant || self.envoyer(&branche)?).then_some(Issue::AJour))
    }

    // --- Dépôt distant ---

    /// Récupère le dépôt distant et renvoie le nom de la branche de l'espace.
    fn recevoir(&self) -> Resultat<String> {
        let mut origine = self.depot.find_remote("origin")?;
        let _acces = transport_git::ouvrir(adresse(origine.url()?)?, self.jeton);
        if self.commit("HEAD")?.is_none() {
            // Premier passage : la branche est celle que le dépôt distant présente. Un dépôt
            // distant vide n'en a pas.
            let connexion = origine.connect_auth(git2::Direction::Fetch, None, None)?;
            if let Ok(defaut) = connexion.default_branch() {
                self.depot.set_head(defaut.as_str()?)?;
            }
        }
        let mut options = FetchOptions::new();
        options.download_tags(git2::AutotagOption::None);
        origine.fetch(&["+refs/heads/*:refs/remotes/origin/*"], Some(&mut options), None)?;
        self.branche()
    }

    fn branche(&self) -> Resultat<String> {
        let tete = self.depot.find_reference("HEAD")?;
        let cible = tete.symbolic_target()?.and_then(|t| t.strip_prefix("refs/heads/")).map(str::to_string);
        cible.ok_or_else(|| Erreur::message("l'espace n'est sur aucune branche"))
    }

    /// Envoie la branche. `false` : le dépôt distant a avancé entre-temps.
    fn envoyer(&self, branche: &str) -> Resultat<bool> {
        let refus = std::cell::RefCell::new(None);
        let mut origine = self.depot.find_remote("origin")?;
        let _acces = transport_git::ouvrir(adresse(origine.url()?)?, self.jeton);
        let mut rappels = RemoteCallbacks::new();
        rappels.push_update_reference(|_, etat| {
            *refus.borrow_mut() = etat.map(str::to_string);
            Ok(())
        });
        let mut options = PushOptions::new();
        options.remote_callbacks(rappels);
        let reference = format!("refs/heads/{branche}");
        let resultat = origine.push(&[format!("{reference}:{reference}")], Some(&mut options));
        drop(options);
        match (resultat, refus.into_inner()) {
            (Ok(()), None) => Ok(true),
            (Err(e), _) if e.code() == git2::ErrorCode::NotFastForward => Ok(false),
            (Err(e), _) => Err(e.into()),
            // Un autre appareil a envoyé pendant ce temps : le tour suivant en tiendra compte.
            (_, Some(raison)) if ["fetch first", "non-fast-forward", "failed to update ref", "cannot lock ref"].iter().any(|r| raison.contains(r)) => Ok(false),
            (_, Some(raison)) => Err(Erreur::message(format!("envoi refusé par le dépôt distant : {raison}"))),
        }
    }

    // --- Commits et arbres ---

    fn commit(&self, reference: &str) -> Resultat<Option<Oid>> {
        match self.depot.refname_to_id(reference) {
            Ok(commit) => Ok(Some(commit)),
            Err(e) if matches!(e.code(), git2::ErrorCode::NotFound | git2::ErrorCode::UnbornBranch) => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    fn arbre(&self, commit: Option<Oid>) -> Resultat<Arbre> {
        let mut arbre = Arbre::new();
        let Some(commit) = commit else { return Ok(arbre) };
        let mut illisible = false;
        self.depot.find_commit(commit)?.tree()?.walk(git2::TreeWalkMode::PreOrder, |dossier, entree| {
            if entree.kind() != Some(git2::ObjectType::Tree) {
                match entree.name() {
                    Ok(nom) => {
                        arbre.insert(format!("{}{nom}", dossier), Entree { mode: entree.filemode(), objet: entree.id() });
                    }
                    Err(_) => illisible = true,
                }
            }
            git2::TreeWalkResult::Ok
        })?;
        // L'ignorer reviendrait à le supprimer au prochain envoi.
        if illisible {
            return Err(Erreur::message("le dépôt contient un nom de fichier illisible : renommez-le depuis un ordinateur"));
        }
        Ok(arbre)
    }

    /// Commit qui porte cet état : l'un des deux existants s'il convient, sinon un nouveau, posé
    /// sur le dépôt distant. `None` : l'espace est vide des deux côtés.
    fn enregistrer(
        &self, fusion: &Arbre, connu: &Arbre, arbre_distant: &Arbre, local: Option<Oid>, distant: Option<Oid>, message: &str,
    ) -> Resultat<Option<Oid>> {
        if fusion == arbre_distant && (distant.is_some() || local.is_none()) {
            return Ok(distant);
        }
        if let Some(l) = local.filter(|_| fusion == connu) {
            if distant.map_or(Ok(true), |d| self.depot.graph_descendant_of(l, d))? {
                return Ok(Some(l));
            }
        }
        let mut index = git2::Index::new()?;
        for (chemin, entree) in fusion {
            index.add(&entree_index(chemin, entree))?;
        }
        let arbre = self.depot.find_tree(index.write_tree_to(&self.depot)?)?;
        let auteur = self.depot.signature().or_else(|_| Signature::now("Carnet", "carnet@localhost"))?;
        let parent = distant.or(local).map(|p| self.depot.find_commit(p)).transpose()?;
        let parents: Vec<&Commit> = parent.iter().collect();
        Ok(Some(self.depot.commit(None, &auteur, &auteur, message, &arbre, &parents)?))
    }

    /// Le disque est à jour : la branche et l'index le suivent.
    fn avancer(&self, branche: &str, commit: Oid) -> Resultat<()> {
        self.depot.reference(&format!("refs/heads/{branche}"), commit, true, "carnet: synchronisation")?;
        let mut index = self.depot.index()?;
        index.read_tree(&self.depot.find_commit(commit)?.tree()?)?;
        Ok(index.write()?)
    }

    // --- Chiffrement ---

    fn destinataire(&self, commit: Option<Oid>) -> Resultat<Option<String>> {
        let Some(commit) = commit else { return Ok(None) };
        let arbre = self.depot.find_commit(commit)?.tree()?;
        let Ok(entree) = arbre.get_path(Path::new(chiffrement::FICHIER)) else { return Ok(None) };
        let objet = self.depot.find_blob(entree.id())?;
        Ok(chiffrement::lire_reglage(&String::from_utf8_lossy(objet.content())).map(|r| r.destinataire))
    }

    /// Charge la clé de l'espace. Renvoie la clé publique si la clé secrète manque.
    ///
    /// Un espace chiffré le reste, avec la même clé : le réglage ne peut être ni retiré ni changé,
    /// par le dépôt distant comme sur le disque.
    fn ouvrir_la_cle(&mut self, avant: Option<Oid>, distant: Option<Oid>) -> Resultat<Option<String>> {
        let ancien = self.destinataire(avant)?;
        let recu = self.destinataire(distant)?;
        let pose = chiffrement::reglage(self.racine).map(|r| r.destinataire);
        let change = |autre: &Option<String>| ancien.is_some() && *autre != ancien;
        let incoherent = recu.is_some() && pose.is_some() && recu != pose;
        if (distant.is_some() && change(&recu)) || change(&pose) || incoherent {
            return Err(Erreur::message(
                "le réglage de chiffrement de cet espace a été retiré ou changé : la synchronisation est arrêtée pour que vos notes ne partent pas en clair. Remettez le fichier .carnet/chiffrement.json d'origine dans le dépôt",
            ));
        }
        let Some(destinataire) = recu.or(pose) else {
            self.cle = None;
            return Ok(None);
        };
        let Some(secret) = chiffrement::trousseau::lire(&destinataire)? else { return Ok(Some(destinataire)) };
        self.cle = Some(Cle { memoire: Memoire::ouvrir_dans(self.depot.path(), false), destinataire, secret });
        Ok(None)
    }

    /// Espace récupéré sans sa clé : seul son réglage de chiffrement est mis sur le disque, pour
    /// que l'interface dise qu'il est verrouillé et sache quelle clé demander.
    fn poser_reglage(&self, distant: Option<Oid>) -> Resultat<()> {
        let Some(distant) = distant.filter(|_| chiffrement::reglage(self.racine).is_none()) else { return Ok(()) };
        let arbre = self.depot.find_commit(distant)?.tree()?;
        let reglage = self.depot.find_blob(arbre.get_path(Path::new(chiffrement::FICHIER))?.id())?;
        if let Some((dossier, _)) = chiffrement::FICHIER.rsplit_once('/') {
            fichiers::creer_dossiers(self.racine, dossier)?;
        }
        fichiers::ecrire_octets(self.racine, chiffrement::FICHIER, reglage.content())
    }

    /// Contenu en clair d'un fichier du dépôt.
    fn clair(&self, entree: &Entree) -> Resultat<Vec<u8>> {
        let objet = self.depot.find_blob(entree.objet)?;
        match &self.cle {
            Some(cle) if chiffrement::est_chiffre(objet.content()) => chiffrement::dechiffrer(objet.content(), &cle.secret),
            _ => Ok(objet.content().to_vec()),
        }
    }

    /// Enregistre un contenu, chiffré s'il le faut. Un contenu inchangé garde son objet : age ne
    /// chiffre jamais deux fois pareil, et chaque note semblerait modifiée.
    fn deposer(&mut self, chemin: &str, clair: &[u8], actuel: Option<&Entree>) -> Resultat<Oid> {
        let Some(cle) = self.cle.as_ref().filter(|_| git::contenu_chiffre(chemin) && !clair.is_empty()) else {
            return Ok(self.depot.blob(clair)?);
        };
        // Une note qui a l'aspect d'un contenu chiffré n'est pas rechiffrée, comme sur ordinateur.
        if chiffrement::est_chiffre(clair) {
            return Ok(self.depot.blob(clair)?);
        }
        let marque = Memoire::cle(&cle.destinataire, chemin, clair);
        if let Some(actuel) = actuel {
            let retenu = cle.memoire.as_ref().and_then(|m| m.connus.get(&marque)).is_some_and(|o| *o == actuel.objet.to_string());
            let deja_chiffre = chiffrement::est_chiffre(self.depot.find_blob(actuel.objet)?.content());
            if deja_chiffre && (retenu || self.clair(actuel)? == clair) {
                self.retenir(marque, actuel.objet)?;
                return Ok(actuel.objet);
            }
        }
        let objet = self.depot.blob(&chiffrement::chiffrer(clair, &cle.destinataire)?)?;
        self.retenir(marque, objet)?;
        Ok(objet)
    }

    fn retenir(&mut self, marque: String, objet: Oid) -> Resultat<()> {
        if let Some(memoire) = self.cle.as_mut().and_then(|c| c.memoire.as_mut()) {
            memoire.retenir_objet(marque, objet.to_string());
        }
        Ok(())
    }

    /// Dernier contrôle : rien de lisible ne part d'un espace chiffré.
    fn verifier_chiffrement(&self, fusion: &Arbre, distant: &Arbre) -> Resultat<()> {
        if self.cle.is_none() {
            return Ok(());
        }
        for (chemin, entree) in fusion.iter().filter(|(c, e)| e.ordinaire() && git::contenu_chiffre(c) && distant.get(*c) != Some(e)) {
            let objet = self.depot.find_blob(entree.objet)?;
            if objet.size() > 0 && !chiffrement::est_chiffre(objet.content()) {
                return Err(Erreur::message(format!("envoi refusé : {chemin} n'est pas chiffré")));
            }
        }
        Ok(())
    }

    // --- Disque ---

    /// État du disque. `connu` est le dernier état enregistré : ce qui n'a pas changé en garde les
    /// objets, et ce que cet appareil ne sait pas représenter y est repris tel quel.
    fn lire_disque(&mut self, connu: &Arbre) -> Resultat<Disque> {
        let mut chemins = BTreeMap::new();
        self.parcourir(self.racine, connu, &mut chemins)?;
        let ignores = secrets::charger_ignores(self.racine);
        let mut disque = Disque::default();
        for (chemin, fichier) in chemins {
            let contenu = std::fs::read(&fichier)?;
            let actuel = connu.get(&chemin);
            let objet = self.deposer(&chemin, &contenu, actuel)?;
            let nouvelle = actuel.is_none_or(|a| a.objet != objet);
            if nouvelle && chemin != secrets::FICHIER_IGNORES && contenu.len() as u64 <= git::TAILLE_MAX_ANALYSE {
                if let Ok(texte) = std::str::from_utf8(&contenu) {
                    disque.secrets.extend(secrets::analyser(&chemin, texte, &ignores));
                }
            }
            disque.empreintes.insert(chemin.clone(), empreinte(&contenu));
            disque.arbre.insert(chemin, Entree { mode: actuel.map_or(FICHIER_ORDINAIRE, |a| a.mode), objet });
        }
        for (chemin, entree) in connu {
            // Lien symbolique, sous-dépôt, chemin refusé, ou nom que le disque confond avec un
            // autre (casse) : son absence de la liste ne veut pas dire qu'il a été supprimé.
            let represente = entree.ordinaire() && fichiers::resoudre(self.racine, chemin).is_ok_and(|f| f.symlink_metadata().is_err());
            if !disque.arbre.contains_key(chemin) && !represente {
                disque.arbre.insert(chemin.clone(), *entree);
            }
        }
        Ok(disque)
    }

    /// Fichiers de l'espace, par nom tel que le dépôt l'écrit.
    fn parcourir(&self, dossier: &Path, connu: &Arbre, chemins: &mut BTreeMap<String, PathBuf>) -> Resultat<()> {
        for entree in std::fs::read_dir(dossier)? {
            let entree = entree?;
            let (fichier, genre) = (entree.path(), entree.file_type()?);
            if entree.file_name().eq_ignore_ascii_case(".git") {
                continue;
            }
            let brut = fichiers::relatif(self.racine, &fichier);
            // Les accents s'écrivent de deux façons : le dépôt a la forme composée, comme Git sur Mac.
            let chemin = if connu.contains_key(&brut) {
                brut
            } else {
                icu_normalizer::ComposingNormalizerBorrowed::new_nfc().normalize(&brut).into_owned()
            };
            if genre.is_dir() {
                // Un dépôt imbriqué reste ce qu'il est : son contenu n'est pas celui de l'espace.
                if fichier.join(".git").symlink_metadata().is_err() {
                    self.parcourir(&fichier, connu, chemins)?;
                }
            } else if genre.is_file() && (connu.contains_key(&chemin) || !self.depot.is_path_ignored(Path::new(&chemin))?) {
                chemins.insert(chemin, fichier);
            }
        }
        Ok(())
    }

    /// Met le disque dans l'état voulu. `false` : un fichier a changé depuis la lecture, et rien
    /// de ce qui a changé n'est écrasé.
    fn poser(&mut self, voulu: &Arbre, disque: &Disque) -> Resultat<bool> {
        let racine = self.racine;
        let intact = |chemin: &str| -> bool {
            let present = fichiers::resoudre(racine, chemin).ok().and_then(|f| std::fs::read(f).ok()).map(|o| empreinte(&o));
            present == disque.empreintes.get(chemin).copied()
        };
        // Les suppressions d'abord : un dossier peut prendre la place d'un fichier.
        for chemin in disque.empreintes.keys().filter(|c| !voulu.contains_key(*c)) {
            if !intact(chemin) {
                return Ok(false);
            }
            let fichier = fichiers::resoudre(racine, chemin)?;
            std::fs::remove_file(&fichier)?;
            // Un dossier vidé disparaît, comme avec Git ; `remove_dir` refuse ceux qui ne le sont pas.
            for dossier in fichier.ancestors().skip(1).take_while(|d| *d != racine) {
                if std::fs::remove_dir(dossier).is_err() {
                    break;
                }
            }
        }
        for (chemin, entree) in voulu.iter().filter(|(c, e)| e.ordinaire() && disque.arbre.get(*c) != Some(e)) {
            // Un chemin qui sort de l'espace n'est jamais écrit ; il reste dans le dépôt.
            if fichiers::resoudre(racine, chemin).is_err() {
                continue;
            }
            if !intact(chemin) {
                return Ok(false);
            }
            let clair = self.clair(entree)?;
            if let Some((dossier, _)) = chemin.rsplit_once('/') {
                fichiers::creer_dossiers(racine, dossier)?;
            }
            fichiers::ecrire_octets(racine, chemin, &clair)?;
            if let Some(cle) = &self.cle {
                let marque = Memoire::cle(&cle.destinataire, chemin, &clair);
                self.retenir(marque, entree.objet)?;
            }
        }
        Ok(true)
    }

    // --- Fusion ---

    fn fusionner(
        &mut self, commun: &Arbre, local: &Arbre, distant: &Arbre, horodatage: &str, copies: &mut Vec<String>,
    ) -> Resultat<Arbre> {
        let mut fusion = Arbre::new();
        let mut ecartes = Vec::new();
        let chemins: std::collections::BTreeSet<&String> = local.keys().chain(distant.keys()).collect();
        for chemin in chemins {
            let (c, l, d) = (commun.get(chemin), local.get(chemin), distant.get(chemin));
            let garde = match (l, d) {
                _ if l == d || l == c => d.copied(),
                _ if d == c => l.copied(),
                // Supprimé d'un côté, modifié de l'autre : la modification l'emporte.
                (None, garde) | (garde, None) => garde.copied(),
                (Some(l), Some(d)) => {
                    let texte = self.fusionner_note(chemin, c, l, d)?;
                    if texte.is_none() {
                        ecartes.push((chemin.clone(), *l));
                    }
                    texte.or(Some(*d))
                }
            };
            if let Some(entree) = garde {
                fusion.insert(chemin.clone(), entree);
            }
        }
        // Un fichier et un dossier du même nom ne tiennent pas ensemble : le fichier est écarté.
        let genants: Vec<String> = fusion
            .keys()
            .flat_map(|c| c.match_indices('/').map(|(i, _)| c[..i].to_string()))
            .filter(|dossier| fusion.contains_key(dossier))
            .collect();
        for chemin in genants {
            ecartes.extend(fusion.remove(&chemin).map(|e| (chemin, e)));
        }
        for (chemin, entree) in ecartes {
            let copie = git::nom_de_copie(Path::new(&chemin), horodatage, |candidat| {
                let nom = candidat.to_string_lossy();
                fusion.contains_key(nom.as_ref()) || self.racine.join(candidat).symlink_metadata().is_ok()
            });
            let copie = copie.to_string_lossy().into_owned();
            fusion.insert(copie.clone(), entree);
            copies.push(copie);
        }
        Ok(fusion)
    }

    /// Réunit deux versions d'une même note. `None` : elles se contredisent.
    fn fusionner_note(&mut self, chemin: &str, commun: Option<&Entree>, local: &Entree, distant: &Entree) -> Resultat<Option<Entree>> {
        if !local.ordinaire() || !distant.ordinaire() {
            return Ok(None);
        }
        let (l, d) = (self.clair(local)?, self.clair(distant)?);
        if l == d {
            return Ok(Some(*distant));
        }
        let Some(commun) = commun.filter(|c| c.ordinaire()) else { return Ok(None) };
        let c = self.clair(commun)?;
        if c == l {
            return Ok(Some(*distant));
        }
        if c == d {
            return Ok(Some(*local));
        }
        if [&c, &l, &d].iter().any(|v| std::str::from_utf8(v).is_err() || v.contains(&0)) {
            return Ok(None);
        }
        let version = |contenu| {
            let mut version = git2::MergeFileInput::new();
            version.content(contenu);
            version
        };
        let (ancetre, notre, leur) = (version(&c[..]), version(&l[..]), version(&d[..]));
        let resultat = git2::merge_file(&ancetre, &notre, &leur, None)?;
        // Deux modifications d'un fichier de réglages peuvent se réunir en un JSON cassé.
        let casse = chemin.ends_with(".json") && serde_json::from_slice::<serde_json::Value>(resultat.content()).is_err();
        if !resultat.is_automergeable() || casse {
            return Ok(None);
        }
        let objet = self.deposer(chemin, resultat.content(), None)?;
        Ok(Some(Entree { mode: distant.mode, objet }))
    }
}

fn entree_index(chemin: &str, entree: &Entree) -> git2::IndexEntry {
    let zero = git2::IndexTime::new(0, 0);
    git2::IndexEntry {
        ctime: zero,
        mtime: zero,
        dev: 0,
        ino: 0,
        mode: entree.mode as u32,
        uid: 0,
        gid: 0,
        file_size: 0,
        id: entree.objet,
        flags: 0,
        flags_extended: 0,
        path: chemin.as_bytes().to_vec(),
    }
}
