//! Les opérations de `git.rs` dont l'interface a besoin, faites par le Git intégré : ce que les
//! commandes appellent sur un appareil qui n'a pas de programme `git`. Mêmes noms, mêmes résultats.

use std::path::{Path, PathBuf};

use git2::{Commit as CommitGit, Oid, Repository};

use crate::chiffrement;
use crate::erreur::{Erreur, Resultat};
use crate::systeme::coffre;
use crate::{fichiers, git_integre};

pub use crate::git::{
    est_depot, message_du_moment, valider_url, verrouiller, Bilan, Choix, Commit, Conflit, Depot, EtatSynchro, Issue, Jour, Version,
};

/// Nom sous lequel les tokens sont rangés dans le coffre du système, un par serveur.
const SERVICE: &str = "app.carnet.git";
const VERSIONS_MAX: usize = 500;

fn ouvrir(racine: &Path) -> Resultat<Repository> {
    Ok(Repository::open_ext(racine, git2::RepositoryOpenFlags::NO_SEARCH, [] as [&Path; 0])?)
}

// --- Dépôt et dépôt distant ---

/// Dépôt qui porte un espace : son dossier, ou le dépôt Carnet dont il est un dossier.
pub fn depot_de(racine: &Path) -> Depot {
    let seul = || Depot { racine: racine.to_path_buf(), prefixe: String::new() };
    if est_depot(racine) {
        return seul();
    }
    let Ok(ici) = racine.canonicalize() else { return seul() };
    match ici.ancestors().skip(1).find(|d| est_depot(d)) {
        Some(sommet) if sommet.join(".carnet").is_dir() => {
            Depot { racine: sommet.to_path_buf(), prefixe: fichiers::relatif(sommet, &ici) }
        }
        _ => seul(),
    }
}

pub fn initialiser(racine: &Path) -> Resultat<()> {
    if est_depot(racine) {
        return Ok(());
    }
    let mut options = git2::RepositoryInitOptions::new();
    options.initial_head("main")?.no_reinit(true);
    Repository::init_opts(racine, &options)?;
    Ok(())
}

pub fn distant(racine: &Path) -> Resultat<Option<String>> {
    if !est_depot(racine) {
        return Ok(None);
    }
    let depot = ouvrir(racine)?;
    let adresse = match depot.find_remote("origin") {
        Ok(origine) => Some(origine.url()?.to_string()).filter(|u| !u.is_empty()),
        Err(e) if e.code() == git2::ErrorCode::NotFound => None,
        Err(e) => return Err(e.into()),
    };
    Ok(adresse)
}

pub fn definir_distant(racine: &Path, url: Option<&str>) -> Resultat<()> {
    initialiser(racine)?;
    let depot = ouvrir(racine)?;
    let existe = distant(racine)?.is_some();
    match url.map(str::trim).filter(|u| !u.is_empty()) {
        Some(url) => {
            let url = git_integre::adresse(url)?;
            if existe {
                depot.remote_set_url("origin", url)?;
            } else {
                depot.remote("origin", url)?;
            }
        }
        None if existe => depot.remote_delete("origin")?,
        None => {}
    }
    Ok(())
}

/// Clone `url` dans `destination`, qui doit être absente ou vide. Un échec n'y laisse rien.
pub fn cloner(url: &str, destination: &Path) -> Resultat<()> {
    let resultat = git_integre::cloner(url, destination, jeton(url)?.as_deref(), &horodatage());
    if resultat.is_err() && !matches!(Repository::open(destination).and_then(|d| d.head().map(|_| ())), Ok(())) {
        // Le dossier était vide : ce dépôt sans aucun commit vient de cet essai.
        let _ = std::fs::remove_dir_all(destination.join(".git"));
    }
    resultat.map(|_| ())
}

/// Range le token d'un serveur dans le coffre du système.
pub fn enregistrer_token(_: &Path, url: &str, token: &str) -> Resultat<()> {
    let hote = crate::git::hote_https(url)?.to_lowercase();
    let token = token.trim();
    if token.is_empty() || token.contains(char::is_whitespace) {
        return Err(Erreur::message("token invalide"));
    }
    coffre::ecrire(SERVICE, &hote, token)?;
    if coffre::lire(SERVICE, &hote)?.as_deref() != Some(token) {
        return Err(Erreur::message(format!("le {} n'a pas conservé le token", coffre::NOM)));
    }
    Ok(())
}

fn jeton(url: &str) -> Resultat<Option<String>> {
    match crate::git::hote_https(url) {
        Ok(hote) => coffre::lire(SERVICE, &hote.to_lowercase()),
        Err(_) => Ok(None),
    }
}

// --- État et synchronisation ---

fn horodatage() -> String {
    chrono::Local::now().format("%Y-%m-%d %Hh%M").to_string()
}

/// Commit de `HEAD` et de la même branche sur le dépôt distant, telle que reçue la dernière fois.
fn pointes(depot: &Repository) -> (Option<Oid>, Option<Oid>) {
    let tete = depot.find_reference("HEAD").ok();
    let suivi = tete
        .as_ref()
        .and_then(|t| t.symbolic_target().ok().flatten())
        .and_then(|t| t.strip_prefix("refs/heads/"))
        .and_then(|b| depot.refname_to_id(&format!("refs/remotes/origin/{b}")).ok());
    (depot.refname_to_id("HEAD").ok(), suivi)
}

pub fn etat(racine: &Path) -> Resultat<EtatSynchro> {
    if !est_depot(racine) {
        return Ok(EtatSynchro::default());
    }
    let distant = distant(racine)?;
    let depot = ouvrir(racine)?;
    let a_envoyer = match (&distant, pointes(&depot)) {
        (Some(_), (Some(local), Some(suivi))) => depot.graph_ahead_behind(local, suivi)?.0,
        (Some(_), (Some(local), None)) => {
            let mut parcours = depot.revwalk()?;
            parcours.push(local)?;
            parcours.count()
        }
        _ => 0,
    };
    Ok(EtatSynchro {
        depot: true,
        distant,
        // Un espace qui ne peut pas être lu le dira à la synchronisation, avec l'explication.
        modifications: git_integre::modifications(racine).unwrap_or(0),
        a_envoyer,
        // Ce moteur ne s'arrête jamais sur un conflit : il fait une copie.
        conflit: false,
        chiffrement: chiffrement::etat(racine),
    })
}

/// Vrai si des notes de cet espace ont déjà été envoyées au dépôt distant.
pub fn deja_envoye(racine: &Path) -> bool {
    est_depot(racine) && ouvrir(racine).is_ok_and(|d| pointes(&d).1.is_some())
}

fn issue(integree: git_integre::Issue, a_jour: Issue) -> (Issue, Vec<crate::secrets::Trouvaille>) {
    match integree {
        git_integre::Issue::AJour => (a_jour, vec![]),
        git_integre::Issue::Secrets(trouvailles) => (Issue::Secrets, trouvailles),
        git_integre::Issue::Verrouille(_) => (Issue::Verrouille, vec![]),
    }
}

/// Enregistre les modifications, reçoit celles du dépôt distant et envoie le tout.
pub fn synchroniser(racine: &Path, message: &str) -> Resultat<Bilan> {
    initialiser(racine)?;
    let ((issue, secrets), copies) = match distant(racine)? {
        None => (issue(git_integre::enregistrer(racine, message)?, Issue::Local), vec![]),
        Some(url) => {
            let bilan = git_integre::synchroniser(racine, jeton(&url)?.as_deref(), message, &horodatage())?;
            (issue(bilan.issue, Issue::AJour), bilan.copies)
        }
    };
    Ok(Bilan { issue, secrets, copies, etat: etat(racine)? })
}

/// Enregistre toutes les modifications dans l'historique de l'appareil, sans rien envoyer.
pub fn committer(racine: &Path, message: &str) -> Resultat<Commit> {
    let avant = pointes(&ouvrir(racine)?).0;
    if let git_integre::Issue::Secrets(trouvailles) = git_integre::enregistrer(racine, message)? {
        return Ok(Commit::Bloque(trouvailles));
    }
    Ok(if pointes(&ouvrir(racine)?).0 == avant { Commit::Rien } else { Commit::Fait })
}

// --- Conflits : ce moteur n'en laisse jamais en attente ---

const SANS_CONFLIT: &str = "aucun conflit n'est en attente sur cet appareil";

pub fn conflits(_: &Path) -> Resultat<Vec<Conflit>> {
    Ok(Vec::new())
}

pub fn resoudre(_: &Path, _: &str, _: Choix, _: &str) -> Resultat<()> {
    Err(Erreur::message(SANS_CONFLIT))
}

pub fn continuer(_: &Path) -> Resultat<Bilan> {
    Err(Erreur::message(SANS_CONFLIT))
}

pub fn abandonner(_: &Path) -> Resultat<()> {
    Err(Erreur::message(SANS_CONFLIT))
}

// --- Chiffrement ---

/// Le chiffrement s'active depuis un ordinateur, où l'historique déjà écrit peut être repris.
pub fn activer_chiffrement(_: &Path) -> Resultat<String> {
    Err(Erreur::message("activez le chiffrement de cet espace depuis un ordinateur : cet appareil saura ensuite le lire"))
}

/// Donne à cet appareil la clé d'un espace chiffré ailleurs. Les notes arrivent avec la
/// synchronisation suivante.
pub fn deverrouiller(racine: &Path, secret: &str) -> Resultat<()> {
    let destinataire = chiffrement::destinataire(racine).ok_or_else(|| Erreur::message("cet espace n'est pas chiffré"))?;
    if chiffrement::public_de(secret)? != destinataire {
        return Err(Erreur::message("cette clé n'est pas celle de cet espace"));
    }
    chiffrement::trousseau::ecrire(&destinataire, secret)
}

// --- Historique d'une note ---

fn objet_de(commit: &CommitGit, chemin: &str) -> Option<Oid> {
    commit.tree().ok()?.get_path(Path::new(chemin)).ok().map(|e| e.id())
}

/// Ancien chemin d'une note que ce commit a renommée ou déplacée sans la modifier.
fn ancien_chemin(depot: &Repository, parent: &CommitGit, commit: &CommitGit, objet: Oid) -> Resultat<Option<String>> {
    let ecarts = depot.diff_tree_to_tree(Some(&parent.tree()?), Some(&commit.tree()?), None)?;
    let ancien = ecarts
        .deltas()
        .find(|d| d.status() == git2::Delta::Deleted && d.old_file().id() == objet)
        .and_then(|d| d.old_file().path().map(PathBuf::from));
    Ok(ancien.map(|c| c.to_string_lossy().into_owned()))
}

/// Notes écrites chaque jour. Relire un an de versions serait trop long sur un téléphone :
/// l'interface se contente alors des jours du journal.
pub fn activite(_depot: &Depot, _depuis: &str, _aujourdhui: chrono::NaiveDate) -> Resultat<Vec<Jour>> {
    Ok(Vec::new())
}

/// Versions d'une note, de la plus récente à la plus ancienne, renommages suivis.
pub fn historique(racine: &Path, chemin: &str) -> Resultat<Vec<Version>> {
    fichiers::resoudre(racine, chemin)?;
    let mut versions = Vec::new();
    if !est_depot(racine) {
        return Ok(versions);
    }
    let depot = ouvrir(racine)?;
    let mut chemin = chemin.to_string();
    let mut suivant = pointes(&depot).0.map(|c| depot.find_commit(c)).transpose()?;
    while let Some(commit) = suivant.take().filter(|_| versions.len() < VERSIONS_MAX) {
        let parent = commit.parent(0).ok();
        let objet = objet_de(&commit, &chemin);
        let avant = parent.as_ref().and_then(|p| objet_de(p, &chemin));
        if objet != avant {
            if objet.is_some() {
                versions.push(version(&commit, &chemin));
            }
            if let (Some(objet), None, Some(parent)) = (objet, avant, &parent) {
                if let Some(ancien) = ancien_chemin(&depot, parent, &commit, objet)? {
                    chemin = ancien;
                }
            }
        }
        suivant = parent;
    }
    Ok(versions)
}

fn version(commit: &CommitGit, chemin: &str) -> Version {
    let quand = commit.author().when();
    let date = chrono::FixedOffset::east_opt(quand.offset_minutes() * 60)
        .and_then(|zone| chrono::DateTime::from_timestamp(quand.seconds(), 0).map(|d| d.with_timezone(&zone).to_rfc3339()));
    Version {
        commit: commit.id().to_string(),
        date: date.unwrap_or_default(),
        auteur: String::from_utf8_lossy(commit.author().name_bytes()).into_owned(),
        message: String::from_utf8_lossy(commit.message_bytes()).lines().next().unwrap_or_default().to_string(),
        chemin: chemin.to_string(),
    }
}

/// Texte d'une note dans une version donnée, déchiffré si l'espace est chiffré.
pub fn contenu_version(racine: &Path, commit: &str, chemin: &str) -> Resultat<String> {
    fichiers::resoudre(racine, chemin)?;
    let commit = Oid::from_str(commit).map_err(|_| Erreur::message("version inconnue"))?;
    let depot = ouvrir(racine)?;
    let objet = depot
        .find_commit(commit)
        .ok()
        .and_then(|c| objet_de(&c, chemin))
        .ok_or_else(|| Erreur::message("cette version de la note est introuvable"))?;
    let objet = depot.find_blob(objet)?;
    let octets = if chiffrement::est_chiffre(objet.content()) {
        let secret = chiffrement::destinataire(racine).map(|d| chiffrement::trousseau::lire(&d)).transpose()?.flatten();
        let secret = secret.ok_or_else(|| Erreur::message("la clé de cet espace manque sur cet appareil"))?;
        chiffrement::dechiffrer(objet.content(), &secret)?
    } else {
        objet.content().to_vec()
    };
    String::from_utf8(octets).map_err(|_| Erreur::message("cette version n'est pas du texte lisible"))
}
