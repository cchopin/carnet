//! Actions des notes : les cases, au format `- [ ] @personne tâche (AAAA-MM-JJ)`. Une action est à
//! faire (`[ ]`), en cours (`[/]`) ou faite (`[x]`) ; les deux premières sont ouvertes.

use std::fs;
use std::path::Path;
use std::sync::LazyLock;

use chrono::NaiveDate;
use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::deroulements::{avancement, Avancement};
use crate::erreur::{Erreur, Resultat};
use crate::liens::SuiviCode;

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum Etape {
    #[serde(rename = "todo")]
    Afaire,
    #[serde(rename = "doing")]
    Encours,
    #[serde(rename = "done")]
    Faite,
}

impl Etape {
    fn lire(marque: &str) -> Self {
        match marque {
            " " => Self::Afaire,
            "/" => Self::Encours,
            _ => Self::Faite,
        }
    }

    fn marque(self) -> &'static str {
        match self {
            Self::Afaire => " ",
            Self::Encours => "/",
            Self::Faite => "x",
        }
    }
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Action {
    pub chemin: String,
    /// Numéro de ligne dans la note, à partir de 1.
    pub ligne: usize,
    /// Texte de l'action, sans la case ni l'échéance.
    pub texte: String,
    pub personnes: Vec<String>,
    /// Échéance au format AAAA-MM-JJ.
    pub echeance: Option<String>,
    pub etape: Etape,
}

static CASE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[)([ /xX])\]\s+(.*\S)\s*$").unwrap());
// L'arobase doit ouvrir un mot : une adresse de courriel ne désigne personne.
static PERSONNE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:^|[\s(,;])@([\p{L}\p{N}][\p{L}\p{N}_.-]*)").unwrap());
static ECHEANCE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s*\((\d{4}-\d{2}-\d{2})\)").unwrap());

/// Action portée par une ligne, s'il y en a une.
fn analyser_ligne(chemin: &str, numero: usize, ligne: &str) -> Option<Action> {
    let case = CASE.captures(ligne)?;
    let contenu = case.get(3)?.as_str();
    // Dernière date valide entre parenthèses.
    let echeance = ECHEANCE
        .captures_iter(contenu)
        .filter(|c| NaiveDate::parse_from_str(&c[1], "%Y-%m-%d").is_ok())
        .last();
    let (texte, echeance) = match echeance {
        Some(c) => {
            let tout = c.get(0).unwrap();
            let texte = format!("{}{}", &contenu[..tout.start()], &contenu[tout.end()..]);
            (texte.trim().to_string(), Some(c[1].to_string()))
        }
        None => (contenu.to_string(), None),
    };
    if texte.is_empty() {
        return None;
    }
    let mut personnes: Vec<String> = Vec::new();
    for c in PERSONNE.captures_iter(&texte) {
        let nom = c[1].trim_end_matches(['.', '-']).to_string();
        if !nom.is_empty() && !personnes.contains(&nom) {
            personnes.push(nom);
        }
    }
    Some(Action { chemin: chemin.to_string(), ligne: numero, texte, personnes, echeance, etape: Etape::lire(&case[2]) })
}

/// Actions d'une note, faites ou non. L'en-tête YAML et les blocs de code sont ignorés. Les étapes d'un
/// déroulement de procédure n'en sont pas : elles se suivent dans leur note.
pub fn extraire(chemin: &str, texte: &str) -> Vec<Action> {
    let mut actions = Vec::new();
    if avancement(texte.lines()) != Avancement::Aucun {
        return actions;
    }
    let mut code = SuiviCode::default();
    let mut entete = false;
    for (i, ligne) in texte.lines().enumerate() {
        let nue = ligne.trim();
        if i == 0 && nue == "---" {
            entete = true;
            continue;
        }
        if entete {
            entete = nue != "---" && nue != "...";
            continue;
        }
        if code.avale(ligne) {
            continue;
        }
        actions.extend(analyser_ligne(chemin, i + 1, ligne));
    }
    actions
}

const TAILLE_MAX: u64 = 2 * 1024 * 1024;

fn parcourir(racine: &Path, dossier: &Path, actions: &mut Vec<Action>) -> Resultat<()> {
    let mut entrees: Vec<_> = fs::read_dir(dossier)?.filter_map(Result::ok).collect();
    entrees.sort_by_key(|e| e.file_name());
    for entree in entrees {
        let nom = entree.file_name().to_string_lossy().into_owned();
        if nom.starts_with('.') {
            continue;
        }
        let chemin = entree.path();
        let Ok(genre) = entree.file_type() else { continue };
        if genre.is_dir() {
            if nom != "assets" {
                parcourir(racine, &chemin, actions)?;
            }
        } else if genre.is_file() && nom.to_lowercase().ends_with(".md") {
            if entree.metadata().map(|m| m.len() > TAILLE_MAX).unwrap_or(true) {
                continue;
            }
            // Une note illisible (encodage) est laissée de côté sans interrompre le relevé.
            if let Ok(texte) = fs::read_to_string(&chemin) {
                let relatif = crate::fichiers::relatif(racine, &chemin);
                actions.extend(extraire(&relatif, &texte));
            }
        }
    }
    Ok(())
}

/// Actions de toutes les notes d'un espace, faites comprises.
pub fn lister_toutes(racine: &Path) -> Resultat<Vec<Action>> {
    let mut actions = Vec::new();
    parcourir(racine, racine, &mut actions)?;
    Ok(actions)
}

/// Actions ouvertes de toutes les notes d'un espace.
pub fn lister(racine: &Path) -> Resultat<Vec<Action>> {
    let mut actions = lister_toutes(racine)?;
    actions.retain(|a| a.etape != Etape::Faite);
    Ok(actions)
}

/// Texte de la note, l'action passée à l'étape voulue. Seule la marque entre crochets change. La
/// ligne doit toujours porter l'action attendue : la note a pu changer depuis le relevé.
pub fn changer_etape(chemin: &str, contenu: &str, ligne: usize, texte: &str, etape: Etape) -> Resultat<String> {
    let perimee = || Erreur::message("la note a changé depuis : actualisez la liste des actions");
    if !extraire(chemin, contenu).iter().any(|a| a.ligne == ligne && a.texte == texte) {
        return Err(perimee());
    }
    let mut lignes: Vec<&str> = contenu.split('\n').collect();
    let visee = lignes.get(ligne - 1).copied().ok_or_else(perimee)?;
    let marque = CASE.captures(visee).and_then(|c| c.get(2)).ok_or_else(perimee)?;
    let nouvelle = format!("{}{}{}", &visee[..marque.start()], etape.marque(), &visee[marque.end()..]);
    lignes[ligne - 1] = &nouvelle;
    Ok(lignes.join("\n"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn une(ligne: &str) -> Option<Action> {
        extraire("n.md", ligne).into_iter().next()
    }

    #[test]
    fn un_bloc_ne_se_ferme_pas_sur_une_cloture_plus_courte() {
        assert!(extraire("n.md", "````text\n```\n- [ ] @paul payer (2020-01-01)\n````\n").is_empty());
    }

    #[test]
    fn lit_le_format_complet() {
        let a = une("- [ ] @claire vérifier les sauvegardes (2026-12-15)").unwrap();
        assert_eq!(a.texte, "@claire vérifier les sauvegardes");
        assert_eq!(a.personnes, ["claire"]);
        assert_eq!(a.echeance.as_deref(), Some("2026-12-15"));
        assert_eq!(a.ligne, 1);
    }

    #[test]
    fn personne_et_echeance_sont_facultatives() {
        let a = une("* [ ] relancer l'éditeur").unwrap();
        assert_eq!((a.texte.as_str(), a.personnes.len(), a.echeance), ("relancer l'éditeur", 0, None));
        assert_eq!(une("1. [ ] @jean-marc et @zoé : plan de reprise").unwrap().personnes, ["jean-marc", "zoé"]);
        assert_eq!(une("  - [ ] sous-tâche @Léa.").unwrap().personnes, ["Léa"]);
        assert_eq!(une("> - [ ] dans une citation").unwrap().texte, "dans une citation");
    }

    #[test]
    fn ignore_les_cases_vides_et_les_marques_inconnues() {
        assert!(une("- [-] abandonnée").is_none());
        assert!(une("- [ ] ").is_none());
        assert!(une("- [ ]").is_none());
        assert!(une("- [ ] (2026-12-15)").is_none());
        assert!(une("texte avec [ ] au milieu").is_none());
    }

    #[test]
    fn lit_l_etape_de_chaque_action() {
        for (marque, etape) in [(" ", Etape::Afaire), ("/", Etape::Encours), ("x", Etape::Faite), ("X", Etape::Faite)] {
            assert_eq!(une(&format!("- [{marque}] tâche")).unwrap().etape, etape);
        }
    }

    #[test]
    fn change_l_etape_sans_toucher_au_reste() {
        let note = "# Note\r\n\r\n> 1. [ ] @léa relire [x] (2026-12-15)  \r\nfin";
        let change = |etape| changer_etape("n.md", note, 3, "@léa relire [x]", etape).unwrap();
        assert_eq!(change(Etape::Encours), note.replace("1. [ ]", "1. [/]"));
        assert_eq!(change(Etape::Faite), note.replace("1. [ ]", "1. [x]"));
        assert_eq!(change(Etape::Afaire), note);
    }

    #[test]
    fn refuse_de_changer_une_ligne_qui_n_est_plus_la_meme_action() {
        for (ligne, texte) in [(1, "autre"), (2, "tâche"), (0, "tâche"), (99, "tâche")] {
            assert!(changer_etape("n.md", "- [ ] tâche\n", ligne, texte, Etape::Faite).is_err());
        }
        // Dans un bloc de code, ce n'est pas une action.
        assert!(changer_etape("n.md", "```\n- [ ] tâche\n```\n", 2, "tâche", Etape::Faite).is_err());
    }

    #[test]
    fn une_adresse_de_courriel_n_est_pas_une_personne() {
        assert!(une("- [ ] écrire à support@exemple.fr").unwrap().personnes.is_empty());
        assert_eq!(une("- [ ] @paul écrit à a@b.fr, @paul relance").unwrap().personnes, ["paul"]);
    }

    #[test]
    fn seule_une_date_valide_est_une_echeance() {
        let a = une("- [ ] migrer (voir ticket 42) (2026-13-45)").unwrap();
        assert_eq!((a.texte.as_str(), a.echeance), ("migrer (voir ticket 42) (2026-13-45)", None));
        let b = une("- [ ] livrer (2026-01-10) puis recetter (2026-02-01)").unwrap();
        assert_eq!((b.texte.as_str(), b.echeance.as_deref()), ("livrer (2026-01-10) puis recetter", Some("2026-02-01")));
    }

    #[test]
    fn ignore_l_entete_et_les_blocs_de_code() {
        let texte = "---\ntitre: x\n- [ ] dans l'en-tête\n---\n# Note\n\n- [ ] vraie\n\n```md\n- [ ] dans du code\n```\n\n~~~\n- [ ] encore du code\n```\n~~~\n- [ ] seconde\n";
        let actions = extraire("n.md", texte);
        assert_eq!(actions.iter().map(|a| (a.ligne, a.texte.as_str())).collect::<Vec<_>>(), [(7, "vraie"), (17, "seconde")]);
    }

    #[test]
    fn les_etapes_d_un_deroulement_ne_sont_pas_des_actions() {
        assert!(extraire("n.md", "---\ntype: déroulement\n---\n- [ ] étape\n").is_empty());
        assert_eq!(extraire("n.md", "---\ntype: procédure\n---\n- [ ] étape\n").len(), 1);
    }

    #[test]
    fn releve_les_notes_d_un_espace() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir_all(d.path().join("Réunions/assets")).unwrap();
        fs::create_dir_all(d.path().join(".carnet/modeles")).unwrap();
        fs::write(d.path().join("Réunions/a.md"), "- [ ] @x un\n- [x] deux\n").unwrap();
        fs::write(d.path().join("b.md"), "- [ ] trois (2026-01-02)\n").unwrap();
        fs::write(d.path().join("Réunions/assets/c.md"), "- [ ] masquée\n").unwrap();
        fs::write(d.path().join(".carnet/modeles/m.md"), "- [ ] modèle\n").unwrap();
        fs::write(d.path().join("notes.txt"), "- [ ] pas une note\n").unwrap();
        let actions = lister(d.path()).unwrap();
        assert_eq!(actions.iter().map(|a| a.chemin.as_str()).collect::<Vec<_>>(), ["Réunions/a.md", "b.md"]);
    }
}
