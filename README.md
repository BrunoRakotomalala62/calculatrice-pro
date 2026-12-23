# Calculatrice Pro

Calculatrice **programmable** pour Android. Interface web (HTML/JS, sans dépendance) encapsulée dans une application native avec [Capacitor](https://capacitorjs.com/).

## Fonctionnalités

- Calculs scientifiques : `sin`, `cos`, `tan`, `ln`, `log`, `sqrt`, `^`, `!`, `%`...
- **Multiplication implicite** : `2x`, `3(4+1)`, `(x+1)(x-1)`
- **Variables** : `x = 5` puis `2x`
- **Fonctions personnalisées** : `f(x) = x^2 + 2x - 1` puis `f(3)`, plusieurs paramètres `g(x, y) = sqrt(x^2 + y^2)`
- Fonctions **récursives** possibles : `fib(n) = fib(n-1) + fib(n-2)`
- Historique (200 calculs), réutilisation via `ans`
- Persistance locale (variables, fonctions, historique)
- 100 % hors ligne, aucune permission Android

## Tester sans compiler

Ouvrir `www/index.html` dans un navigateur, ou :

```bash
npx serve www
```

## Compiler l'APK

### Prérequis (une seule fois)

1. **Node.js 18+** : https://nodejs.org
2. **Android Studio** (inclut le SDK Android et Gradle) : https://developer.android.com/studio
3. Ouvrir Android Studio → SDK Manager → installer **Android SDK Platform 34** et accepter les licences.

### Étapes

```bash
# 1. Installer les dépendances
npm install

# 2. Générer le projet Android natif
npx cap add android

# 3. Copier les fichiers web dans le projet natif
npx cap sync android
```

### Générer l'APK

**Option A — ligne de commande :**

```bash
cd android
./gradlew assembleDebug          # APK de test → android/app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease        # APK de production (voir signature ci-dessous)
```

Sous Windows, remplacer `./gradlew` par `gradlew.bat`.

**Option B — Android Studio :**

```bash
npx cap open android
```
Puis menu **Build → Build Bundle(s)/APK(s) → Build APK(s)**.

### Signer l'APK de production (recommandé)

```bash
# Générer une clé (une seule fois)
keytool -genkey -v -keystore calculatrice.keystore -alias calculatrice \
  -keyalg RSA -keysize 2048 -validity 10000

# Signer
cd android
./gradlew assembleRelease
jarsigner -keystore ../calculatrice.keystore app/build/outputs/apk/release/app-release-unsigned.apk calculatrice
```

### Installer sur un téléphone

Activer « Sources inconnues / Installer des applications inconnues » dans les paramètres Android, puis ouvrir l'APK. En mode debug via USB : `adb install app-debug.apk`.

## Structure

```
calculatrice-pro/
├── www/                    # Application web (autonome)
│   ├── index.html
│   ├── style.css
│   └── app.js
├── android/                # Généré par `npx cap add android`
├── capacitor.config.json   # Configuration Capacitor
└── package.json
```
