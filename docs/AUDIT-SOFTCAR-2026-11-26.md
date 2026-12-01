# Audit TimeTeknika et livraison Softcar

## Version et périmètre

La branche de travail locale `softcar-jauge` part de `origin/codex/react-shadcn` au commit `6ab748d`. `main` contient l’ancienne interface JavaScript. Le contrôle depuis l’adresse de service a confirmé la version `2026.11.25-postgres-7` et les empreintes des 16 ressources publiques React.

La revue couvre le parcours Mon temps, la source des durées, les droits, la synchronisation, les rapports et exports, les deux stockages, le client Windows et le chemin de mise à jour PostgreSQL. L’[audit du 25 novembre](AUDIT-ARCHITECTURE-2026-11-25.md) documente la refonte d’architecture et les sujets d’exploitation déjà identifiés. Les essais de cette livraison ont utilisé des données fictives.

## Constats et décisions

| Domaine | Constat et intégration |
| --- | --- |
| Interface React | `Mon temps` utilise un instantané personnel limité à certaines semaines. La jauge s’affiche entre les quatre compteurs et le chrono. La progression mensuelle, les repères et les valeurs par semaine tiennent dans un bandeau compact. La navigation du mois garde son propre état. |
| Durées comptabilisées | La lecture identifie le client Softcar dans le catalogue et inclut ses projets même archivés. Le cumul retient les temps arrêtés et non supprimés. Une entrée à cheval sur une borne est découpée à minuit en Europe/Zurich, selon les mêmes règles de durée que les rapports. Les anciens salariés restent comptés sur les périodes où ils ont saisi du temps. |
| Facturation | Le modèle des pointages ne porte pas d’état facturable ou facturé. Le suivi porte donc sur les heures saisies et arrêtées des projets Softcar. Pour suivre les factures émises, il faudra relier une source de validation ou de facturation. |
| Objectif | Les 430 h sont réparties au prorata des jours du lundi au vendredi. Les congés personnels et jours fériés de l’application continuent de servir aux objectifs personnels. L’arrondi des repères cumulés garantit un total mensuel de 430 h. Les heures réalisées le week-end entrent aussi au cumul. |
| Droits et confidentialité | L’interface et la route serveur exigent le rôle responsable ou administrateur, comme les rapports d’équipe. La réponse transmet des totaux hebdomadaires et mensuels, sans noms ni pointages individuels. La session et le rôle sont relus dans la transaction. |
| Synchronisation | La jauge suit la révision des rapports, qui progresse à la suite des mutations de pointages et de catalogue. Elle annule une ancienne lecture au changement de mois. Pas de nouvelle interrogation périodique. |
| PostgreSQL et SQLite | La lecture SQL sélectionne les dates des pointages Softcar qui recoupent le mois. Les index PostgreSQL existants sur projet et client sont disponibles. Cette livraison ne requiert aucune migration ni changement de dépendance. La charge sur PostgreSQL natif reste à mesurer sur le serveur. |
| Rapports, exports et Windows | Les écrans et routes existants conservent leur comportement. L’application Windows affichera l’interface servie par le serveur lors du rechargement. Le statut léger du chrono reste indépendant de la jauge. |
| Livraison | Le dépôt Windows et la livraison Linux précédente ont des fins de ligne différentes sur certains fichiers. L’installateur vérifie les empreintes du paquet puis conserve les octets déjà installés hors du périmètre Softcar. Les fichiers ajoutés ou remplacés dans ce périmètre sont identifiés explicitement. |

## Validation locale

- Les 175 tests Node passent, dont les scénarios Softcar avec SQLite et PostgreSQL via PGlite. Ils couvrent les rôles, les projets archivés, les autres clients, les temps supprimés, le chrono actif, les limites de mois et de semaine et un changement d’heure.
- Les 17 parcours Chromium passent. Le nouveau parcours contrôle le placement, la hauteur de la jauge sous 125 px sur ordinateur, les boutons de semaine et de mois et l’affichage à 360 px. Deux tests existants attendent désormais l’affichage de l’espace de travail avant de lire la session.
- La compilation React, le typage TypeScript, le contrôle Drizzle et le contrôle de publication du dépôt passent.
- L’audit npm de production signale deux avis modérés sur les dépendances transitives existantes `uuid` via ExcelJS et `minimatch` via shadcn. Aucun avis élevé ou critique n’a été remonté. [Avis uuid](https://github.com/advisories/GHSA-w5hq-g745-h8pq) · [Avis minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249)
- Le test Python de préparation de l’installation vérifie la conservation des fichiers déployés malgré des fins de ligne différentes, ainsi que le refus d’une archive modifiée ou d’un fichier hors périmètre.
- Le paquet `2026.11.26-postgres-8` contient le build React et les sources nécessaires. Son empreinte SHA-256 et les 16 ressources publiques servies par une instance locale correspondent à son manifeste.

## Bascule sur le serveur PostgreSQL

Le point de départ attendu est `2026.11.25-postgres-7`. La bascule nécessite une session SSH autorisée sur le serveur et l’exécution de l’installateur avec `sudo`. La version déployée a été vérifiée publiquement. L’accès SSH depuis ce poste et la sauvegarde de production restent à valider.

Depuis une session SSH autorisée, placer l’archive et son fichier `.sha256` dans un dossier privé. Exécuter ensuite dans ce dossier.

```bash
umask 077
archive=timeteknika-2026.11.26-postgres-8.tar.gz
sha256sum -c "$archive.sha256" &&
stage=$(mktemp -d "$PWD/timeteknika-softcar.XXXXXXXX") &&
tar -xzf "$archive" -C "$stage" &&
sudo bash "$stage/scripts/install-ui-update.sh" "$stage"
```

L’installateur construit l’image sur la base de l’image actuellement en service, sauvegarde PostgreSQL et vérifie le journal. Il contrôle le nouveau conteneur avant la bascule et rétablit l’image précédente si les contrôles après bascule échouent. Confirmer ensuite la version via `/health` et vérifier la jauge du mois courant avec un compte responsable ou administrateur.
