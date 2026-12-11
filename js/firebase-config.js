// Konfigurasi Firebase Web App
// Ganti nilai di bawah ini dengan konfigurasi dari Firebase Console:
// Project Settings -> General -> Your Apps -> SDK setup and configuration (Config)

const firebaseConfig = {
  apiKey: "AIzaSyB_xCA9zfA3LYVpgyXXZ9sUJHd9RLSNJk0",
  authDomain: "gen-lang-client-0557752255.firebaseapp.com",
  projectId: "gen-lang-client-0557752255",
  storageBucket: "gen-lang-client-0557752255.firebasestorage.app",
  messagingSenderId: "427228996457",
  appId: "1:427228996457:web:6d8604657100e0537393f8",
  measurementId: "G-83SFB15PD1"
};

export function isFirebaseConfigured() {
  return (
    typeof firebaseConfig.apiKey === "string" &&
    firebaseConfig.apiKey.trim() !== "" &&
    !firebaseConfig.apiKey.includes("MASUKKAN_API_KEY")
  );
}
