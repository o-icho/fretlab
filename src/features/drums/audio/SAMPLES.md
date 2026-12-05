# Acoustic Studio

La boîte à rythmes et les boucles du métronome partagent les enregistrements
de [Virtuosity Drums](https://versilian-studios.com/virtuosity-drums/),
par Versilian Studios et Karoryfer Samples, joués par Austin McMahon et diffusés
sous [CC0 1.0](https://github.com/sfzinstruments/virtuosity_drums/blob/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/LICENSE).

Les neuf WAV de `public/audio/acoustic-studio/` contiennent 68 frappes en
PCM stéréo 16 bits à 44,1 kHz. Chaque fichier regroupe les prises d’un instrument
dans des emplacements de durée fixe avec une fin silencieuse. Les positions
sont exprimées en secondes pour rester valides après décodage à une autre fréquence.

| Instrument | Doux | Normal | Accent | Position |
| --- | ---: | ---: | ---: | --- |
| Grosse caisse | 2 | 2 | 2 | Centre |
| Caisse claire | 4 | 4 | 4 | Centre |
| Charleston fermé | 4 | 4 | 4 | Gauche |
| Charleston ouvert | 2 | 3 | 3 | Gauche |
| Chaque tom | 2 | 2 | 2 | Aigu à gauche, médium au centre, grave à droite |
| Ride | 2 | 4 | 2 | Droite |
| Crash | Partagé avec normal | 2 | 2 | Gauche |

La vélocité écrite pilote le gain et le choix de nuance. Jusqu’à 0,50 inclus,
la frappe est douce. À partir de 0,86, elle est accentuée. Les prises alternent
dans chaque nuance et repartent de la première à chaque démarrage. Aucun tirage
aléatoire ne modifie le placement, le volume ou la hauteur des frappes.

Les micros directs et les micros de salle sont mélangés avant livraison, en
conservant leur décalage acoustique. La banque d’origine comporte deux toms.
Le tom médium provient de prises distinctes du tom aigu abaissées de quatre
demi-tons à la préparation. La fermeture du charleston coupe la résonance ouverte.

### Régénération facultative

Les fichiers sont livrés avec les exports Web et Android. Pour les reconstruire,
exécuter `python scripts/build-acoustic-studio.py` depuis la racine avec Python 3,
NumPy, SciPy et SoundFile. Le script fixe la révision des sources et la sélection
des micros et des prises. Il réutilise les FLAC du cache local et régénère
les neuf WAV ainsi que `studioBanks.ts`. La compilation de FretLab ne requiert
aucun de ces outils Python.

### Ancien kit de secours

Les neuf sons de `public/audio/metronome-kit/` proviennent de [Virtuosity Drums, Versilian Studios](https://versilian-studios.com/virtuosity-drums/), publié sous [CC0 1.0](https://github.com/sfzinstruments/virtuosity_drums/blob/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/LICENSE).

| WAV | Enregistrement dans le [répertoire Samples](https://github.com/sfzinstruments/virtuosity_drums/tree/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/Samples) |
| --- | --- |
| kick | `kickmic/kick/kickmic_kick_snon_vl3_rr1.flac` |
| snare | `mid/snare/mid_snare_center_vl15.flac` |
| closed-hat | `mid/hh/mid_hh_closed_vl3_rr1.flac` |
| open-hat | `mid/hh/mid_hh_open_vl3_rr1.flac` |
| tom-high | `mid/htom/mid_htom_center_vl12.flac` |
| tom-mid | `mid/htom/mid_htom_offcenter_vl12.flac` |
| tom-low | `mid/ltom/mid_ltom_center_vl12.flac` |
| crash | `mid/crash/mid_crash_crash_vl3_rr1.flac` |
| ride | `mid/ride/mid_ride_ride_vl3_rr1.flac` |

Le tom médium utilise une frappe décentrée du tom aigu, transposée trois demi-tons plus bas.
Les échantillons ont été convertis en PCM mono 16 bits à 44,1 kHz, recalés sur l’attaque,
normalisés à −1 dBFS et raccourcis avec un fondu de fin. La grosse caisse, la caisse
claire et les deux charlestons sont partagés avec les boucles du métronome.
