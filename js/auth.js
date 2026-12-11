import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export function getFirebaseInstances() {
  return { app, auth, db, isConfigured: isFirebaseConfigured() };
}

export async function loginUser(email, password) {
  if (!auth) throw new Error("Firebase belum dikonfigurasi.");
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function registerUser({ nama, nip, email, password, role }) {
  if (!auth || !db) throw new Error("Firebase belum dikonfigurasi.");
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const userProfile = {
    uid: cred.user.uid,
    nama: nama.trim(),
    nip: (nip || "").trim(),
    email: email.trim(),
    role: role === "admin" ? "admin" : "penguji",
    createdAt: serverTimestamp()
  };
  await setDoc(doc(db, "users", cred.user.uid), userProfile);
  return userProfile;
}

export async function fetchUserProfile(firebaseUser) {
  if (!db) return null;
  const ref = doc(db, "users", firebaseUser.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data();
  }
  const fallbackProfile = {
    uid: firebaseUser.uid,
    nama: firebaseUser.displayName || firebaseUser.email.split("@")[0],
    nip: "",
    email: firebaseUser.email,
    role: "penguji",
    createdAt: serverTimestamp()
  };
  await setDoc(ref, fallbackProfile);
  return fallbackProfile;
}

export async function updateUserProfile(uid, { nama, nip }) {
  if (!db) return;
  await setDoc(
    doc(db, "users", uid),
    {
      nama: nama.trim(),
      nip: (nip || "").trim(),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function resetUserPassword(email) {
  if (!auth) throw new Error("Firebase belum dikonfigurasi.");
  await sendPasswordResetEmail(auth, email);
}

export async function logoutUser() {
  if (auth) {
    await signOut(auth);
  }
}

export function subscribeAuthState(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
