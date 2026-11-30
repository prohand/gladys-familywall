# FamilyWall

L'agenda familial et les listes (courses, tâches) de [FamilyWall](https://www.familywall.com), l'organiseur familial, dans Gladys Assistant : comptez les rendez-vous du jour, soyez prévenu avant un événement, ajoutez « Lait » à la liste de courses depuis une scène.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **FamilyWall** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **E-mail** et **Mot de passe** : ceux de votre compte FamilyWall (le mot de passe est stocké comme secret par Gladys).
- **Intervalle de rafraîchissement** : secondes entre deux lectures de FamilyWall (5 minutes par défaut).
- **Horizon de l'agenda** : nombre de jours comptés dans les « événements à venir » (7 par défaut, 30 au plus).
- **Rappel** : minutes avant un événement horaire où le déclencheur « Événement imminent » se déclenche (15 par défaut).
- **Langue des textes des appareils** : langue des noms d'appareils et des textes qu'ils publient.

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique la famille trouvée, le nombre de listes et d'événements à venir. L'état de la connexion reste affiché en haut de l'écran.

FamilyWall n'a pas d'API officielle : l'intégration utilise celle de son site web, comme l'application web. Si FamilyWall la change, l'intégration peut cesser de fonctionner jusqu'à sa mise à jour. Si votre compte appartient à plusieurs familles, c'est la première qui est lue.

## Appareils

Dans l'onglet **Découverte**, ajoutez les appareils qui vous intéressent :

- **Agenda** _(nom de la famille)_ : nombre d'événements aujourd'hui, nombre d'événements à venir, et le prochain événement en texte (« mar. 1 14:30 · Dentiste »).
- **FamilyWall** _(nom de la liste)_, un par liste : nombre d'articles restants, nombre total d'articles, et la liste de ce qui reste à faire (« Lait, Œufs (12) »).

Une liste créée dans FamilyWall apparaît dans la Découverte au rafraîchissement suivant (ou avec **Tester la connexion**).

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Article ajouté à une liste FamilyWall** : quelqu'un a ajouté un article, depuis l'application, le site ou un assistant vocal. Filtre : la liste. Variables : l'article, le nom de la liste, le nombre d'articles restants.
- **Article coché dans une liste FamilyWall** : un article a été acheté ou fait. Mêmes filtre et variables.
- **Événement FamilyWall imminent** : un événement commence dans _Rappel_ minutes (les événements d'une journée entière se déclenchent à minuit). Filtre : avec horaire ou journée entière. Variables : l'événement, le lieu, l'heure de début, les minutes restantes.

Les changements sont vus à chaque rafraîchissement : un déclencheur peut arriver jusqu'à un intervalle de rafraîchissement après le changement. Les changements faits par Gladys lui-même (actions ci-dessous) ne déclenchent rien, pour éviter les boucles.

**Actions de scène**

- **Ajouter un article à une liste FamilyWall** : la liste et l'article (« Lait »). Résultats : l'identifiant de l'article et le nombre d'articles restants.
- **Cocher un article d'une liste FamilyWall** : la liste et l'article, sans tenir compte des majuscules ni des accents (« oeufs » coche « Œufs »). Résultats : coché ou non, l'article, le nombre restant.
- **Rafraîchir FamilyWall** : lit FamilyWall tout de suite. Résultats : événements aujourd'hui, événements à venir, prochain événement — pratique pour une annonce du matin.

**Widget de tableau de bord**

**Aperçu FamilyWall** : événements du jour et à venir, les prochains rendez-vous, une liste (la liste de courses, ou celle choisie dans les réglages du widget) avec un bouton **Ajouter** pour y saisir un article, et un bouton **Rafraîchir**.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-familywall/issues).
