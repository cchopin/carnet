//! Déroulements de procédures : des notes datées, de type « déroulement », rangées à côté de la
//! procédure. L'interface les prépare et suit leurs étapes ; ici, on les range et on les reconnaît.

use std::path::Path;

use crate::langue::{self, Langue};
use crate::liens::{cle, dossier_de};

const DOSSIERS: [&str; 2] = ["Déroulements", "Runs"];

/// Dossier des déroulements d'une procédure : celui qui existe à côté d'elle, dans une langue ou
/// l'autre, ou celui de la langue en cours.
pub fn dossier(racine: &Path, procedure: &str) -> String {
    let parent = dossier_de(procedure);
    let sous = |nom: &str| if parent.is_empty() { nom.to_string() } else { format!("{parent}/{nom}") };
    let habituel = DOSSIERS[usize::from(langue::actuelle() == Langue::En)];
    let existant = DOSSIERS.iter().find(|nom| racine.join(sous(nom)).is_dir());
    sous(existant.unwrap_or(&habituel))
}

/// Lignes de l'en-tête YAML, sans ses clôtures.
fn entete<'a>(lignes: impl Iterator<Item = &'a str>) -> impl Iterator<Item = &'a str> {
    let mut lignes = lignes.peekable();
    let present = lignes.next_if(|l| l.trim_end() == "---").is_some();
    lignes.take_while(move |l| present && !matches!(l.trim_end(), "---" | "..."))
}

/// Ce que l'en-tête d'une note dit de son déroulement.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Avancement {
    /// La note n'est pas un déroulement.
    Aucun,
    EnCours,
    Termine,
}

pub fn avancement<'a>(lignes: impl Iterator<Item = &'a str>) -> Avancement {
    let mut deroulement = false;
    let mut fini = false;
    for ligne in entete(lignes) {
        let Some((nom, valeur)) = ligne.split_once(':') else { continue };
        let valeur = valeur.trim().trim_matches(['"', '\'']);
        match nom {
            "type" => deroulement = matches!(cle(valeur).as_str(), "deroulement" | "run"),
            "fin" | "end" => fini = !valeur.is_empty(),
            _ => {}
        }
    }
    match (deroulement, fini) {
        (false, _) => Avancement::Aucun,
        (true, false) => Avancement::EnCours,
        (true, true) => Avancement::Termine,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lit_l_avancement_dans_l_en_tete_seulement() {
        let de = |texte: &str| avancement(texte.lines());
        assert_eq!(de("---\ntype: déroulement\ndébut: 2026-12-31 14:05\n---\nfin: x"), Avancement::EnCours);
        assert_eq!(de("---\ntype: \"run\"\nend: 2026-12-31 14:05\n---\n"), Avancement::Termine);
        assert_eq!(de("---\ntype: procédure\n---\n"), Avancement::Aucun);
        assert_eq!(de("type: run\n"), Avancement::Aucun);
        assert_eq!(de(""), Avancement::Aucun);
    }

    #[test]
    fn range_a_cote_de_la_procedure() {
        let d = tempfile::tempdir().unwrap();
        assert_eq!(dossier(d.path(), "Sauvegardes/Restaurer.md"), "Sauvegardes/Déroulements");
        assert_eq!(dossier(d.path(), "Restaurer.md"), "Déroulements");
        std::fs::create_dir(d.path().join("Runs")).unwrap();
        assert_eq!(dossier(d.path(), "Restaurer.md"), "Runs");
    }
}
