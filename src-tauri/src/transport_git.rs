//! Connexion HTTPS du Git intégré. Sur iOS et Android, libgit2 n'en a pas qui sache vérifier les
//! certificats avec le système : celle-ci le fait, et sert aussi aux essais sur ordinateur.
//!
//! Le protocole « smart HTTP » de Git tient en deux requêtes : la liste des branches, puis un
//! échange. Chacune est un flux : ce que libgit2 écrit part à la première lecture.

use std::cell::RefCell;
use std::io::{self, Read, Write};
use std::sync::{Arc, LazyLock, Mutex, Once};
use std::time::Duration;

use git2::transport::{Service, SmartSubtransport, SmartSubtransportStream, Transport};
use ureq::ResponseExt;

/// Début des messages d'erreur que `git_integre` reconnaît.
pub const REFUS: &str = "identification refusée";
pub const INJOIGNABLE: &str = "connexion impossible";

thread_local! {
    /// En-tête d'identification et adresse du dépôt de l'opération en cours sur ce fil.
    static ACCES: RefCell<Option<(String, String)>> = const { RefCell::new(None) };
}

/// Retire l'identification à la fin de l'opération, même en cas d'erreur.
pub struct Acces;

impl Drop for Acces {
    fn drop(&mut self) {
        ACCES.with_borrow_mut(|a| *a = None);
    }
}

/// Installe la connexion, et donne le token aux requêtes de ce fil vers l'hôte de ce dépôt, tant
/// que la valeur renvoyée existe.
pub fn ouvrir(url: &str, jeton: Option<&str>) -> Acces {
    static INSTALLATION: Once = Once::new();
    INSTALLATION.call_once(|| {
        // SAFETY: exécuté une seule fois (`Once`), et avant toute opération distante : aucune autre
        // connexion n'est enregistrée ni cherchée au même moment.
        let resultat = unsafe {
            git2::transport::register("https", |distant| Transport::smart(distant, true, Connexion::default()))
        };
        if let Err(e) = resultat {
            eprintln!("connexion https du Git intégré : {e}");
        }
    });
    let identification = jeton.map(|j| format!("Basic {}", base64(format!("x-access-token:{j}").as_bytes())));
    ACCES.with_borrow_mut(|a| *a = hote(url).zip(identification));
    Acces
}

fn hote(url: &str) -> Option<String> {
    crate::git::hote_https(url).ok().map(str::to_lowercase)
}

fn base64(octets: &[u8]) -> String {
    const LETTRES: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut texte = String::new();
    for trio in octets.chunks(3) {
        let n = trio.iter().fold(0u32, |n, o| n << 8 | u32::from(*o)) << (8 * (3 - trio.len()));
        for i in 0..4 {
            let lettre = LETTRES[(n >> (18 - 6 * i) & 63) as usize] as char;
            texte.push(if i <= trio.len() { lettre } else { '=' });
        }
    }
    texte
}

static AGENT: LazyLock<ureq::Agent> = LazyLock::new(|| {
    use ureq::tls::{RootCerts, TlsConfig};
    // Le vérificateur d'Android demande du code Java : l'application emporte les autorités de Mozilla.
    let racines = if cfg!(target_os = "android") { RootCerts::WebPki } else { RootCerts::PlatformVerifier };
    let tls = TlsConfig::builder()
        .root_certs(racines)
        .unversioned_rustls_crypto_provider(Arc::new(rustls::crypto::aws_lc_rs::default_provider()))
        .build();
    ureq::Agent::config_builder()
        .tls_config(tls)
        .https_only(true)
        .http_status_as_error(false)
        // Un dépôt renommé répond par une redirection. L'identification ne suit que sur le même hôte.
        .redirect_auth_headers(ureq::config::RedirectAuthHeaders::SameHost)
        .timeout_connect(Some(Duration::from_secs(15)))
        .timeout_recv_response(Some(Duration::from_secs(60)))
        // GitHub ne parle le protocole « smart » qu'à un programme qui se présente comme Git.
        .user_agent("git/2.0 (Carnet)")
        .build()
        .into()
});

/// Adresse du dépôt après redirection, partagée entre les deux requêtes d'une opération.
#[derive(Default)]
struct Connexion {
    base: Arc<Mutex<Option<String>>>,
}

impl SmartSubtransport for Connexion {
    fn action(&self, url: &str, action: Service) -> Result<Box<dyn SmartSubtransportStream>, git2::Error> {
        let (service, liste) = match action {
            Service::UploadPackLs => ("git-upload-pack", true),
            Service::UploadPack => ("git-upload-pack", false),
            Service::ReceivePackLs => ("git-receive-pack", true),
            Service::ReceivePack => ("git-receive-pack", false),
        };
        let base = self.base.lock().unwrap().clone().unwrap_or_else(|| url.trim_end_matches('/').to_string());
        Ok(Box::new(Flux { base, service, liste, envoi: Vec::new(), reponse: None, suivi: self.base.clone() }))
    }

    fn close(&self) -> Result<(), git2::Error> {
        Ok(())
    }
}

struct Flux {
    base: String,
    service: &'static str,
    liste: bool,
    envoi: Vec<u8>,
    reponse: Option<ureq::BodyReader<'static>>,
    suivi: Arc<Mutex<Option<String>>>,
}

impl Flux {
    fn demander(&mut self) -> io::Result<ureq::BodyReader<'static>> {
        let acces = ACCES.with_borrow(Clone::clone).filter(|(h, _)| hote(&self.base).as_ref() == Some(h)).map(|(_, a)| a);
        let service = self.service;
        let reponse = if self.liste {
            let mut requete = AGENT.get(format!("{}/info/refs?service={service}", self.base));
            if let Some(acces) = acces {
                requete = requete.header("Authorization", acces);
            }
            requete.call()
        } else {
            let mut requete = AGENT
                .post(format!("{}/{service}", self.base))
                .header("Content-Type", format!("application/x-{service}-request"))
                .header("Accept", format!("application/x-{service}-result"));
            if let Some(acces) = acces {
                requete = requete.header("Authorization", acces);
            }
            requete.send(&self.envoi[..])
        };
        let reponse = reponse.map_err(|e| io::Error::other(format!("{INJOIGNABLE} : {e}")))?;
        match reponse.status().as_u16() {
            200 => {}
            // GitHub répond 404 pour un dépôt privé que le token n'ouvre pas.
            401 | 403 | 404 => return Err(io::Error::other(REFUS)),
            code => return Err(io::Error::other(format!("{INJOIGNABLE} : réponse {code}"))),
        }
        if self.liste {
            let adresse = reponse.get_uri().to_string();
            *self.suivi.lock().unwrap() = adresse.split("/info/refs").next().map(str::to_string);
        }
        Ok(reponse.into_body().into_reader())
    }
}

impl Read for Flux {
    fn read(&mut self, tampon: &mut [u8]) -> io::Result<usize> {
        if self.reponse.is_none() {
            self.reponse = Some(self.demander()?);
        }
        self.reponse.as_mut().expect("réponse reçue").read(tampon)
    }
}

impl Write for Flux {
    fn write(&mut self, octets: &[u8]) -> io::Result<usize> {
        self.envoi.extend_from_slice(octets);
        Ok(octets.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn code_en_base64() {
        for (clair, code) in [("", ""), ("a", "YQ=="), ("ab", "YWI="), ("abc", "YWJj"), ("x-access-token:é", "eC1hY2Nlc3MtdG9rZW46w6k=")] {
            assert_eq!(base64(clair.as_bytes()), code);
        }
    }

    #[test]
    fn le_token_ne_vaut_que_le_temps_de_l_operation() {
        let acces = ouvrir("https://github.com/a/b.git", Some("jeton"));
        assert_eq!(ACCES.with_borrow(|a| a.as_ref().map(|(h, _)| h.clone())).as_deref(), Some("github.com"));
        drop(acces);
        assert!(ACCES.with_borrow(Option::is_none));
    }
}
