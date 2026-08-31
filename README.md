# Registro de Mayón — Instrucciones para publicarla

Esta carpeta es una app web completa (React + Vite) para registrar las partidas
de mayón de la familia. Usa **Firebase Firestore** como base de datos
compartida (así todos ven el mismo historial desde su teléfono) y se publica
gratis con **GitHub Pages**.

No necesitas saber programar para montarla — sigue los pasos en orden. Toma
unos 20-30 minutos la primera vez.

---

## 0. Lo que vas a necesitar

- Una cuenta de GitHub (gratis): https://github.com/signup
- Una cuenta de Google, para crear el proyecto de Firebase (gratis): https://console.firebase.google.com

---

## 1. Crear la base de datos en Firebase

1. Entra a https://console.firebase.google.com y da clic en **"Agregar proyecto"**.
2. Ponle un nombre, por ejemplo `mayon-familia`. Puedes desactivar Google
   Analytics (no lo necesitas).
3. Ya dentro del proyecto, en el menú izquierdo ve a **Compilación (Build) >
   Firestore Database** y da clic en **"Crear base de datos"**.
   - Elige una ubicación cercana (por ejemplo `us-central` o `southamerica-east1`).
   - Empieza en **modo de producción** (le cambiaremos las reglas en el paso 3).
4. Ahora registra la app web: en la página principal del proyecto (ícono ⚙️ >
   **Configuración del proyecto**), baja hasta "Tus apps" y da clic en el
   ícono `</>` (Web). Ponle un apodo, por ejemplo `web`, y da clic en
   **"Registrar app"**. **No** actives Firebase Hosting, no lo usaremos.
5. Te va a mostrar un bloque de código con un objeto `firebaseConfig` — cópialo,
   lo vas a necesitar en el siguiente paso.

## 2. Pegar la configuración en el proyecto

1. Abre el archivo `src/firebase.js` de esta carpeta.
2. Reemplaza el objeto `firebaseConfig` de ejemplo con el que copiaste de
   Firebase (los valores de `apiKey`, `authDomain`, `projectId`, etc.).
3. Guarda el archivo.

## 3. Configurar las reglas de seguridad de Firestore

Por default, Firestore en "modo de producción" bloquea todo. Necesitas
permitir que la app lea y escriba:

1. En Firebase Console, ve a **Firestore Database > Reglas**.
2. Borra lo que haya y pega el contenido del archivo `firestore.rules` que
   está en esta carpeta:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /mayon/{document} {
         allow read, write: if true;
       }
     }
   }
   ```

3. Da clic en **"Publicar"**.

   > **Nota de seguridad:** estas reglas permiten que cualquiera con el link
   > de la app pueda leer y escribir los datos — no hay usuarios ni
   > contraseña. Para un registro familiar interno es un trato razonable
   > (nadie va a adivinar la URL de tu app ni tiene motivo para tocarla),
   > pero no lo uses para información sensible. Si más adelante quieres
   > agregar un candado (por ejemplo una contraseña compartida con Firebase
   > Authentication), es un paso aparte que se puede hacer después.

## 4. Subir el proyecto a GitHub

**Opción A — sin usar la terminal (más fácil):**

1. Entra a https://github.com/new y crea un repositorio nuevo, por ejemplo
   `registro-mayon`. Puede ser público o privado.
2. Dentro del repo recién creado, da clic en **"uploading an existing file"**
   (o "Add file > Upload files").
3. Arrastra **todos los archivos y carpetas de esta carpeta** (incluyendo la
   carpeta oculta `.github`, `src/`, y los archivos sueltos como
   `package.json`, `index.html`, `.gitignore`, etc.) y da clic en
   **"Commit changes"**.
   - Si tu explorador de archivos no muestra `.github` por ser oculta, en
     Windows actívala desde el explorador (Ver > Elementos ocultos) o en Mac
     con `Cmd+Shift+.` en el diálogo de Finder.

**Opción B — con git instalado:**

```bash
cd mayon-familia
git init
git add .
git commit -m "Primera versión del registro de mayón"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/registro-mayon.git
git push -u origin main
```

## 5. Activar la publicación automática (GitHub Pages)

Este proyecto ya trae un archivo `.github/workflows/deploy.yml` que publica
la app automáticamente cada vez que se sube un cambio a la rama `main`. Solo
falta activar el interruptor:

1. En tu repositorio de GitHub, ve a **Settings > Pages**.
2. En "Build and deployment > Source", elige **"GitHub Actions"**.
3. Ve a la pestaña **Actions** de tu repo — deberías ver que el workflow
   "Deploy a GitHub Pages" ya corrió (o si no, dale clic a "Run workflow").
4. Espera 1-2 minutos. Cuando termine en verde, entra otra vez a
   **Settings > Pages**: ahí va a aparecer el link de tu app, algo como
   `https://tu_usuario.github.io/registro-mayon/`.

Ese es el link que compartes con toda la familia. Cada vez que alguien suba
un cambio de código a `main`, la app se vuelve a publicar sola.

## 6. Compartir el link y permitir que la familia edite el código

- **Para usar la app:** solo comparte la URL de GitHub Pages — no requiere
  instalar nada, funciona desde el navegador de cualquier teléfono.
- **Para que puedan editar el código del proyecto:** ve a **Settings >
  Collaborators**, da clic en **"Add people"** e invita su usuario o correo
  de GitHub con permiso de escritura. Ellos podrán editar archivos
  directamente desde la web de GitHub (con el editor integrado, tecla `.`
  dentro del repo) o clonando el repo si usan git.

## 7. Probar cambios en tu computadora antes de subirlos (opcional)

Si quieres ver los cambios en tu propia máquina antes de subirlos:

1. Instala Node.js (https://nodejs.org, versión LTS) si no lo tienes.
2. En una terminal, dentro de la carpeta del proyecto:
   ```bash
   npm install
   npm run dev
   ```
3. Abre la dirección que te muestre (normalmente `http://localhost:5173`).

## Sobre costos

El plan gratuito de Firestore (plan "Spark") incluye 50,000 lecturas y 20,000
escrituras al día, y 1 GiB de almacenamiento — muchísimo más de lo que un
registro familiar de mayón va a usar. GitHub Pages también es gratis para
repositorios públicos (y para privados en cuentas personales estándar).

## Estructura del proyecto

```
mayon-familia/
├── index.html            # Página HTML raíz
├── package.json          # Dependencias del proyecto
├── vite.config.js        # Configuración de build
├── firestore.rules       # Reglas de seguridad (referencia, se pegan en Firebase)
├── .github/workflows/    # Publicación automática a GitHub Pages
└── src/
    ├── main.jsx           # Punto de entrada
    ├── App.jsx            # Toda la app (registrar, historial, estadísticas)
    └── firebase.js        # Configuración de conexión a Firestore
```
