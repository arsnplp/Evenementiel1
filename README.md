# RILIZ : site événementiel rap

Site statique (HTML / CSS / JS), sans build. Ouvre-le avec un petit serveur local :

    cd Evenementiel1 && python3 -m http.server 8000
    # puis http://localhost:8000

## Structure

- `index.html` : tout le contenu (dates, artistes, histoire, galerie, formulaire)
- `css/style.css` : design (couleurs et tailles en variables en haut du fichier)
- `js/main.js` : animations (GSAP ScrollTrigger + Lenis)
- `assets/frames/d` et `assets/frames/m` : les 169 images du hero (desktop 1920px, mobile 1280px)
- `assets/img` : photos des sections
- `vendor/`, `fonts/` : librairies et polices hébergées en local

## Refaire la séquence du hero à partir d'une nouvelle vidéo

    ffmpeg -i video.mp4 -vf "scale=1920:-2:flags=lanczos" -c:v libwebp -quality 66 assets/frames/d/%04d.webp
    ffmpeg -i video.mp4 -vf "scale=1280:-2:flags=lanczos" -c:v libwebp -quality 58 assets/frames/m/%04d.webp

Si le nombre d'images change, mets à jour `N = 169` dans `js/main.js` et le texte `001 / 169` dans `index.html`.

## Son

- Bruit de foule : `assets/audio/acclamations.m4a`, de vraies acclamations jouées en boucle (le public d'une grande salle qui crie et applaudit à l'arrivée de l'artiste ; mélange de deux enregistrements du domaine public CC0 trouvés sur Freesound : « Concert Crowd Cheering » de FriendComIndustries et « concert crowd cheering » de fxcv). Étouffé en haut de l'escalier, il s'ouvre et monte jusqu'à « T'es arrivé ». Il ne démarre qu'après accord du visiteur (porte d'entrée ou bouton « Son » de l'en-tête).
- Pour en changer : dépose un autre fichier dans `assets/audio/` et indique son chemin dans `CROWD_SRC` (`js/main.js`). `VOL` règle le volume maximum, `LP_MIN` l'étouffement de départ.
- Les vidéos de la galerie restent toujours muettes.

## Arrêts du scroll

Le défilement marque une pause sur « T'es arrivé » (fin du hero) et sur « Ce soir » (fin de la frise). Durée de la pause : `HOLD_MS` dans `js/main.js`. Sur écran tactile il n'y a pas de blocage, seulement une distance de maintien.

## Artistes

Pour chaque artiste, dans `index.html` (section « ARTISTES ») :

- photo : remplacer les deux `<img>` de l'artiste (liste + panneau), par ex. `assets/artistes/kayro.jpg` ;
- morceau : renseigner `data-track`, par ex. `data-track="assets/audio/kayro.mp3"`. Un clic sur le nom lance le titre, un second le met en pause. Tant que `data-track` est vide, le clic ne lance rien.

## Notre histoire

Section storytelling dans `index.html` (« NOTRE HISTOIRE ») : le texte est provisoire, à remplacer par celui du client. Une image, puis trois chapitres en dessous.

## À brancher

- Formulaire : renseigner `ENDPOINT` dans `js/main.js` (section "Formulaire d'inscription").
- Liens Instagram / TikTok / YouTube dans le pied de page (`href="#"` pour l'instant).
