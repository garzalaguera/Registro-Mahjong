import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// -----------------------------------------------------------------
// Reemplaza estos valores con la configuración de TU proyecto de
// Firebase. La encuentras en:
// Firebase Console > (tu proyecto) > ⚙️ Configuración del proyecto
// > Tus apps > SDK setup and configuration
//
// Este objeto NO es secreto (es normal que sea público en el
// código del frontend); la seguridad real la dan las reglas de
// Firestore que configuras en la consola. Ver README.md.
// -----------------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyCgwasqjkZCtX02v4ZH4vbXiQrlOp3mnSk",
  authDomain: "mahjong-familia.firebaseapp.com",
  projectId: "mahjong-familia",
  storageBucket: "mahjong-familia.firebasestorage.app",
  messagingSenderId: "165682127620",
  appId: "1:165682127620:web:40596cee3c39ad80e02651"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);