# HelpDesk SLA

Système de gestion des incidents informatiques et de suivi des engagements
de service (SLA), projet JEE de l'ESEN Manouba, 2026-2027.

## Phase en cours : maquette du frontend

Maquette fonctionnelle en HTML, CSS et JavaScript (modules ES), sans
aucune bibliothèque. Les pages sont rangées à l'emplacement exact de leurs
futures JSP : elles deviendront la couche de vues de l'application A
(helpdesk-web, Servlets, JSP et JPA sur Tomcat 10.1).

## Structure résumée

```
helpdesk-web/
  package.json            scripts de la maquette, aucune dépendance
  outils-maquette/        serveur local, routes, vérificateur (hors WAR)
  src/main/webapp/
    WEB-INF/vues/         une page HTML par future JSP
    ressources/           CSS et JavaScript
  src/test/js/            tests node:test
```

## Lancement (invite de commandes Windows)

```
cd /d C:\JavaJEE\helpdesk-sla\helpdesk-web
npm run dev
```

Puis ouvrir http://localhost:5173/styleguide dans le navigateur.
Arrêt du serveur : Ctrl+C.

## Commandes

| Commande           | Rôle                                            |
|--------------------|-------------------------------------------------|
| `npm run dev`      | serveur local sur http://localhost:5173         |
| `npm test`         | tests unitaires (node:test)                     |
| `npm run verifier` | vérifie les routes, les ressources, les inclusions |

Aucun `npm install` n'est nécessaire : le projet n'a aucune dépendance.
Node.js 22 ou plus récent est requis.

## Règles du projet

Les règles permanentes (architecture, vocabulaire, encodage, qualité)
sont dans [CLAUDE.md](CLAUDE.md).
