/**
 * Configuración de la app web de Firebase.
 * Se copia de: consola de Firebase > Configuración del proyecto > Tus apps > App web.
 * No es secreta: viaja en el frontend. La seguridad la dan las reglas de firestore.rules.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyDeNmvQBzXrmO78-l5LSi1kimWtYvY7mnM',
  authDomain: 'revoltijo-19777.firebaseapp.com',
  projectId: 'revoltijo-19777',
  storageBucket: 'revoltijo-19777.firebasestorage.app',
  messagingSenderId: '751640315435',
  appId: '1:751640315435:web:83e6b653e55572e9f90c6e'
};

export const isFirebaseConfigured = (): boolean =>
  !!firebaseConfig.apiKey && !!firebaseConfig.projectId;
