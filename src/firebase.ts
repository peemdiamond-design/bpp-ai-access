import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// Firebase web config is public by design; access is enforced by firestore.rules.
const firebaseConfig = {
  apiKey: 'AIzaSyCZ6Em32VJdVdyeEi3vyY_FnP7GQpZGNlU',
  authDomain: 'bpp-ai-access.firebaseapp.com',
  projectId: 'bpp-ai-access',
  storageBucket: 'bpp-ai-access.firebasestorage.app',
  messagingSenderId: '858227932600',
  appId: '1:858227932600:web:6d1b1bc6d539bdd44b234d',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'th';
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
