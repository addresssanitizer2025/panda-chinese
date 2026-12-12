# 🐼 Panda Chinese 小熊猫学中文

A simple Chinese vocabulary game for young children. It runs in the browser on a phone, tablet or computer and needs no installation.

## Game modes
- **📖 Learn**: flash cards with a picture, the characters, pinyin and English. The word is spoken aloud.
- **🖼️ Find the Picture**: see (and hear) a Chinese word, then tap the matching picture. Good for younger children.
- **🔤 Find the Word**: see a picture, then tap the matching Chinese characters.
- **👂 Listen & Find**: hear a word, then tap the characters. This is the hardest mode.
- **🧠 Memory Match**: flip cards to pair each picture with its characters.
- **📒 Sticker Book**: answer a word correctly 3 times to collect its sticker.

Each child gets their own player profile with stars, stickers and settings (number of choices, pinyin on/off, speaking speed). Words a child gets wrong come up more often. Progress is saved on the device.

## Put it on GitHub Pages
1. Create a new **public** repository on GitHub, for example `chinese-game`.
2. Upload all the files in this folder (`index.html`, `style.css`, `app.js`, `words.js`, `manifest.json`, `icon.svg`, `sw.js`), either with **Add file → Upload files** on the website or with git:
   ```
   git init
   git add .
   git commit -m "Panda Chinese game"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/chinese-game.git
   git push -u origin main
   ```
3. In the repository go to **Settings → Pages**, set **Source: Deploy from a branch**, pick **main** and **/ (root)**, then click **Save**.
4. After a minute or so the game is live at `https://YOUR-USERNAME.github.io/chinese-game/`.
5. On the tablet or phone, open that link and choose **Add to Home Screen** (Safari share menu, or the Chrome ⋮ menu). It then opens full screen like an app and also works offline.

## Voice
The game uses the device's built-in text-to-speech.
- **iPhone/iPad**: a Chinese voice is usually already installed. For a better one, go to Settings → Accessibility → Spoken Content → Voices → Chinese.
- **Android**: Settings → Text-to-speech output → Google engine → install voice data → Chinese (Mandarin).
- Use **⚙️ Grown-up settings → Test voice** to check that it works.

## Adding words
Open `words.js` and add a line to any category:
```js
['熊', 'xióng', 'bear', '🐻'],
```
Save, upload the file to GitHub again, and the new word appears in the game.

## Try it on your computer
Double-click `index.html` to open it in Chrome or Edge.
