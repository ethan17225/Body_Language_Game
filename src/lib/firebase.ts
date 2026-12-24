import { getAnalytics, isSupported } from 'firebase/analytics'
import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBsAhl9CRSbPj_I8eOyietC_p28G_hIqY0',
  authDomain: 'fungame-42a1b.firebaseapp.com',
  projectId: 'fungame-42a1b',
  storageBucket: 'fungame-42a1b.firebasestorage.app',
  messagingSenderId: '671890565419',
  appId: '1:671890565419:web:5e1ecb601621db2dc17d6e',
  measurementId: 'G-9KZ23RH2KD',
}

export const app = initializeApp(firebaseConfig)
export const db = getFirestore(app)

if (typeof window !== 'undefined') {
  void isSupported()
    .then((ok) => {
      if (ok) getAnalytics(app)
    })
    .catch(() => {})
}
