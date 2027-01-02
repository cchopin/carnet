//! Images d'un espace qui ne servent plus.

use std::fs;
use std::path::Path;

use percent_encoding::percent_decode_str;

use crate::erreur::{Erreur, Resultat};
use crate::fichiers;
use crate::liens::cle;
use crate::modeles;

/// Vrai si le texte nomme le fichier, tel quel ou encodé comme dans un lien. Casse et accents ne
/// comptent pas : sur la plupart des disques, `Capture.PNG` et `capture.png` sont le même fichier.
fn citee(texte: &str, nom: &str) -> bool {
    cle(texte).contains(nom) || cle(&percent_decode_str(texte).decode_utf8_lossy()).contains(nom)
}

/// Vrai si une note de l'espace nomme le fichier. Une note illisible compte comme si elle le nommait :
/// dans le doute, l'image est gardée.
fn nommee(racine: &Path, noeuds: &[fichiers::Noeud], fichier: &str) -> bool {
    noeuds.iter().any(|n| {
        if n.dossier {
            return nommee(racine, &n.enfants, fichier);
        }
        fichiers::lire(racine, &n.chemin).map_or(true, |t| citee(&t, fichier))
    })
}

/// Même question pour les modèles de l'espace, que la liste des notes ne montre pas.
fn nommee_par_un_modele(racine: &Path, fichier: &str) -> bool {
    let Ok(modeles) = fs::read_dir(racine.join(modeles::DOSSIER)) else { return false };
    modeles
        .filter_map(Result::ok)
        .filter(|m| m.path().extension().is_some_and(|e| e.eq_ignore_ascii_case("md")))
        .any(|m| fs::read_to_string(m.path()).map_or(true, |t| citee(&t, fichier)))
}

/// Met une image à la corbeille si plus aucune note ne s'en sert. Renvoie faux si elle est gardée.
pub fn jeter(racine: &Path, chemin: &str) -> Resultat<bool> {
    let image = fichiers::resoudre(racine, chemin)?;
    if !fichiers::est_image(chemin) || !fs::symlink_metadata(&image)?.is_file() {
        return Err(Erreur::message("ce fichier n'est pas une image"));
    }
    let nom = cle(&image.file_name().unwrap_or_default().to_string_lossy());
    if nommee(racine, &fichiers::lister(racine)?, &nom) || nommee_par_un_modele(racine, &nom) {
        return Ok(false);
    }
    fichiers::supprimer(racine, chemin)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn espace() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir_all(d.path().join("Projets/assets")).unwrap();
        fs::write(d.path().join("Projets/assets/ma capture.png"), b"image").unwrap();
        d
    }

    #[test]
    fn garde_une_image_dont_une_note_se_sert() {
        let textes = [&b"![](assets/ma%20capture.png)"[..], b"voir ma capture.png", b"![](assets/Ma%20Capture.PNG)", b"\xff\xfe illisible"];
        for (texte, note) in textes.into_iter().flat_map(|t| [(t, "Autre.md"), (t, ".carnet/modeles/fiche.md")]) {
            let d = espace();
            fs::create_dir_all(d.path().join(".carnet/modeles")).unwrap();
            fs::write(d.path().join(note), texte).unwrap();
            assert!(!jeter(d.path(), "Projets/assets/ma capture.png").unwrap());
            assert!(d.path().join("Projets/assets/ma capture.png").is_file());
        }
    }

    #[test]
    fn ne_jette_que_des_images_de_l_espace() {
        let d = espace();
        fs::write(d.path().join("Note.md"), "texte").unwrap();
        for chemin in ["Note.md", "Projets/assets", "../ailleurs.png", "absente.png"] {
            assert!(jeter(d.path(), chemin).is_err(), "{chemin}");
        }
        assert!(d.path().join("Note.md").is_file());
    }
}
