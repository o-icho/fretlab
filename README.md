# FretLab

Prototype de la boîte à outils gratuite du guitariste. Les quatre outils sont fonctionnels côté navigateur ; les articles sont publiés depuis des fichiers Markdown locaux.

## Démarrer

Node.js 22.18 minimum et pnpm sont nécessaires (tests TypeScript natifs).

```sh
pnpm install
pnpm dev
```

Ouvrir http://127.0.0.1:3000.

Le serveur de développement utilise `.next-dev` et le build de production utilise
`.next`, pour éviter qu’un build écrase les styles d’une session de développement.
`pnpm build` exporte aussi le site autonome dans `out/`. `pnpm start` sert ce dossier
sans serveur Next.js ; `next start` n’est plus utilisé. Le même export est embarqué
dans Android avec Capacitor. Voir [le guide Android](docs/android.md).

Tailwind CSS et `@tailwindcss/postcss` sont en version 4.3.3 (voir le lockfile).
La configuration v4 repose sur `@import "tailwindcss"`, les tokens `@theme inline`
et le plugin PostCSS `@tailwindcss/postcss`. Aucun fichier de configuration v3 ni
directive `@tailwind base/components/utilities` n’est nécessaire.

```sh
pnpm lint
pnpm test
pnpm typecheck
pnpm build
pnpm start
```

## Architecture

- `src/app` : App Router, layout commun, accueil, articles, à propos, quatre routes outils et page 404.
- `src/components` : Header, Footer, Container, Button, SectionTitle, ToolCard ; présentations partagées des articles et des pages d’attente.
- `src/lib/content.ts` : données typées des outils.
- `content/articles` : contenu Markdown et métadonnées YAML.
- `src/features/articles` : lecture et validation côté serveur, recherche, articles associés, SEO, rendu Markdown et filtre de catégories.
- `src/features/chords`, `metronome`, `tuner`, `transposer` : logique, interfaces et tests propres à chacun des outils.
- `src/app/globals.css` : Tailwind CSS 4, tokens de couleur et styles responsives.

Les routes sont prérendues ; les interfaces interactives des outils et le menu mobile sont des composants clients. Pas de base de données, compte ou appel LLM. L'envoi des contributions audio utilise une fonction serveur dédiée (voir [le guide](docs/backing-track-submissions.md)). Les illustrations SVG et CSS sont locales, sans dépendance graphique. L’accordeur traite le microphone uniquement en mémoire dans le navigateur, sans transmission ni enregistrement.

## Suggestions et messages

La page `/suggestions/` envoie les messages directement à FormSubmit, sur le Web comme sur Android.
L’action publique avec identifiant opaque fournie après activation est configurée dans `config/suggestions.json`.
Un envoi depuis l’aperçu local utilise aussi cette destination. Les tests simulent les réponses du service.
Pour changer de destinataire, activer le formulaire avec la nouvelle boîte, remplacer l’action publique, puis reconstruire l’export. [Aide FormSubmit](https://formsubmit.co/help)

Les anciennes versions utilisent encore la fonction Vercel `/api/suggestions`, qui lit la variable serveur `SUGGESTIONS_RECIPIENT_EMAIL`.

## Son de guitare folk

Le manche, le dictionnaire et le test d’oreille partagent le lecteur Web Audio
`MidiNotePlayer`. Les 125 enregistrements proviennent de
[Meta Steel Guitar](https://github.com/facebookincubator/Meta-open-sound/releases/tag/meta-steel-guitar-v1.0.0)
sous licence CC0. Ils sont chargés à la demande depuis `public/audio/steel-guitar`.
Le script Python facultatif `tools/prepare-steel-guitar.py` permet de les
reproduire depuis l’archive WAV. Le build utilise directement les MP3 fournis.

Le manche et le dictionnaire conservent le timbre de chaque corde. Pour les
hauteurs absentes de la banque, le lecteur transpose la prise la plus proche
sur la même corde. Le dictionnaire décale les cordes de 12 ms pour simuler
le médiator. Les notes simultanées du test d’oreille restent synchrones.

## Entraînement de l’oreille

`/outils/oreille` mélange 24 accords courants de trois ou quatre notes : triades,
sus2/sus4, septièmes, sixtes, add9/add11 et quintes altérées. La liste explicite
`EAR_CHORDS` réutilise les formules du domaine partagé `harmony.ts` et renseigne
les degrés pour orthographier correctement les notes. Sans renversement.
L’exercice propose aussi tous les intervalles chromatiques simples de l’unisson à
l’octave, ascendants et descendants. La note choisie est la fondamentale ou la
première note, sans mode. L’écoute note par note espace les départs de 700 ms ;
les accords et les intervalles peuvent aussi être joués simultanément.
La réponse reste cachée jusqu’à la demande de l’utilisateur. Changer les réglages
annule l’exercice ; les tirages sont indépendants et équiprobables (1/24 par
accord). Les synonymes ne sont pas dupliqués. Les répétitions sont possibles. Le triton représente ses deux noms
enharmoniques sans double pondération ; l’unisson n’a pas de direction.

`src/domain/music/earTraining.ts` réutilise l’harmonisation et les gammes partagées.
`src/features/ear-training` contient l’interface et la lecture Web Audio de phrases
courtes, entièrement programmées sur l’horloge audio, sans timer musical.
Le lecteur libère les voix après lecture ou arrêt et ferme le contexte au démontage.
`useAudioPause` gère le passage en arrière-plan. Les sons sont inclus dans
l’export Android pour une écoute hors ligne.
Le feature flag `earTraining` alimente navigation, cartes et sitemap.

Les réglages permettent de mélanger les accords ou de limiter le tirage aux
3 notes (7 accords) ou 4 notes (17 accords). Pour les intervalles : ascendants,
descendants (12 chacun), ou mélangés (25 avec l’unisson sans direction).
Les filtres sont appliqués dans le domaine musical avant le tirage équiprobable.
Changer un filtre arrête le son et efface l’exercice ; chaque préférence reste
conservée en mémoire lors du passage entre Accords et Intervalles.

MANUAL TEST REQUIRED : écoute et comportement arrière-plan sur téléphone Android.

## Mesure d'audience Web

`@vercel/analytics` est intégré globalement via `Analytics` de
`@vercel/analytics/next` dans `src/app/layout.tsx`, qui reste un Server Component.
Il est rendu uniquement lors d'un build Web de production Vercel
(`NODE_ENV=production`, `VERCEL_ENV=production`, cible `FRETLAB_BUILD_TARGET`
absente ou `web`). Les builds Android (`build:android`), le développement local
et les previews ne l'activent pas. L'export statique reste inchangé.

Dans Vercel, ouvrir **Analytics / Web Analytics**, sélectionner le projet FretLab,
puis cliquer **Enable** si ce n'est pas déjà activé. Après un prochain déploiement
de production, visiter `https://fretlab.fr` et naviguer entre plusieurs pages.
Les statistiques (visiteurs, pages vues, pages, référents, pays et appareils)
apparaissent ensuite dans ce tableau de bord ; aucune donnée rétroactive n'est
collectée. Les bloqueurs de contenu peuvent empêcher la mesure.
Vérifier dans l'onglet Réseau du navigateur le chargement du script Analytics
et ses requêtes sur le domaine du site (`/_vercel/insights/*` ou la route
générée par Vercel). L'activation prend effet après déploiement, pas sur localhost.

Aucun événement métier personnalisé, cookie marketing, identifiant utilisateur,
Google Analytics ou bannière n'est ajouté. Seule l'intégration standard Vercel
Web Analytics est utilisée. Aucune clé API n'est nécessaire. La CSP existante
autorise déjà les scripts et connexions de même origine.
Voir [le guide officiel](https://vercel.com/docs/analytics/quickstart).

Manrope est chargée via `next/font/google` et servie localement en production. Le premier build nécessite l’accès aux serveurs de polices Google. TypeScript est en mode strict et ESLint utilise les règles Next.js Core Web Vitals et TypeScript.

## Accessibilité et SEO

Langue française, HTML sémantique, lien d’évitement, focus visible, état de navigation courant, menus utilisables au clavier, réduction des mouvements et métadonnées propres à chaque page. Les articles possèdent des liens internes, un sommaire, des métadonnées Open Graph et des données structurées Article / BreadcrumbList.

Définir `SITE_URL` avec le domaine public avant un build de production. Le prototype utilise `http://localhost:3000` pour les canonicals. Voir [le guide éditorial](docs/editorial.md) pour ajouter et publier un article.

Le sitemap et robots.txt sont générés par l’App Router. Métadonnées Open Graph / Twitter, image sociale locale, favicon et icône Apple sont inclus. Voir [l’audit SEO technique](docs/seo.md) pour les décisions et les vérifications.

Les quatre outils possèdent des tests unitaires : transposition, rythmes et scheduler, données des accords, conversions musicales et détection YIN avec buffers synthétiques. `pnpm test` lance toute la suite sans dépendance de test externe. Vérifier également le lint, les types et le build, puis les interactions et l’absence de débordement sur mobile/tablette/desktop.
