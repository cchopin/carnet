---
date: {{date}}
type: chronogramme
tags: [chronogramme]
---
# {{titre}}

- Serveur :
- Fenêtre autorisée :
- Qui pilote, qui décide :
- Canal de suivi (salon, téléphone) :
- Dernière heure pour revenir en arrière :

## Planning

L'heure de départ se change sur la première ligne, « Sauvegarde » : toutes les autres suivent.

```mermaid
gantt
    title Déploiement du serveur
    dateFormat YYYY-MM-DD HH:mm
    axisFormat %H:%M
    tickInterval 30minute
    section Préparation
    Sauvegarde             :a1, {{date}} 20:00, 20m
    Création du serveur    :a2, after a1, 15m
    section Installation
    Système et mises à jour :b1, after a2, 30m
    Sécurité et supervision :b2, after b1, 20m
    Application             :b3, after b2, 25m
    section Bascule
    Essais                  :c1, after b3, 20m
    Décision                :milestone, m1, after c1, 0m
    Bascule du trafic       :crit, c2, after c1, 10m
    Surveillance            :c3, after c2, 30m
```

## Déroulé minuté

| Repère | Durée | Étape | Qui | C'est bon quand | Heure réelle |
| --- | --- | --- | --- | --- | --- |
| T+0:00 | 20 min | Sauvegarde |  | la restauration a été essayée |  |
| T+0:20 | 15 min | Création du serveur |  | il répond sur le réseau |  |
| T+0:35 | 30 min | Système et mises à jour |  | plus aucune mise à jour en attente |  |
| T+1:05 | 20 min | Sécurité et supervision |  | une alerte d'essai est arrivée |  |
| T+1:25 | 25 min | Application |  | le service démarre sans erreur |  |
| T+1:50 | 20 min | Essais |  | la liste des essais est cochée |  |
| T+2:10 |  | Décision : on bascule ou non |  | la personne qui décide a répondu |  |
| T+2:10 | 10 min | Bascule du trafic |  | les utilisateurs arrivent sur le nouveau serveur |  |
| T+2:20 | 30 min | Surveillance |  | aucune erreur nouvelle |  |
| T+2:50 |  | Fin |  | la fin est annoncée |  |

## Avant le départ

- [ ] Sauvegarde vérifiée
- [ ] Accès et mots de passe essayés par ceux qui interviennent
- [ ] Utilisateurs prévenus de l'heure et de la durée
- [ ] Retour arrière écrit et essayé

## Retour arrière

- On revient en arrière si :
- Durée du retour arrière :

1. 

## Bilan

- Écarts avec le planning :
- À changer la prochaine fois :
