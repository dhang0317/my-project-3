import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyAndP7kSA9zCSid94xWq4xnvOlcLDOlm3w',
  authDomain: 'vocufr.firebaseapp.com',
  projectId: 'vocufr',
  storageBucket: 'vocufr.firebasestorage.app',
  messagingSenderId: '861774692791',
  appId: '1:861774692791:web:24c164c33e320487aea832',
  measurementId: 'G-8DCQ50SDYE',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export default app;
