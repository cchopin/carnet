//! Le moteur Git de ce système, sous un seul nom : le programme `git` sur ordinateur (`git.rs`),
//! la bibliothèque intégrée sur téléphone (`git_appareil.rs`).

#[cfg(not(mobile))]
pub use crate::git::*;
#[cfg(mobile)]
pub use crate::git_appareil::*;
