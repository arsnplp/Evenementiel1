# SOUS-SOL : site événementiel rap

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

## À brancher

- Formulaire : renseigner `ENDPOINT` dans `js/main.js` (section "Formulaire d'inscription").
- Liens Instagram / TikTok / YouTube dans le pied de page (`href="#"` pour l'instant).
