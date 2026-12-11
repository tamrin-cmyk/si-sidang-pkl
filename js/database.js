import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { getFirebaseInstances } from "./auth.js";
import { INITIAL_PESERTA_LIST, DEFAULT_SCHOOL_SETTINGS } from "./seed-data.js";

const LOCAL_KEYS = {
  PESERTA: "si_sidang_pkl_peserta_v1",
  PENILAIAN: "si_sidang_pkl_penilaian_v1",
  SETTINGS: "si_sidang_pkl_settings_v1"
};

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ==================== PESERTA SIDANG ====================
export async function getAllPeserta(isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    const list = readLocal(LOCAL_KEYS.PESERTA, null);
    if (!list) {
      const seeded = INITIAL_PESERTA_LIST.map((item, idx) => ({
        id: `demo_${idx + 1}`,
        ...item
      }));
      writeLocal(LOCAL_KEYS.PESERTA, seeded);
      return seeded;
    }
    return list;
  }

  const q = query(collection(db, "peserta_sidang"), orderBy("namaSiswa", "asc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function savePeserta(data, existingId = "", isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    const list = await getAllPeserta(true);
    if (existingId) {
      const idx = list.findIndex((p) => p.id === existingId);
      if (idx !== -1) list[idx] = { ...list[idx], ...data };
    } else {
      list.push({
        id: `demo_${Date.now()}`,
        statusPenilaian: "belum_dinilai",
        ...data
      });
    }
    writeLocal(LOCAL_KEYS.PESERTA, list);
    return;
  }

  if (existingId) {
    await updateDoc(doc(db, "peserta_sidang", existingId), {
      ...data,
      updatedAt: serverTimestamp()
    });
  } else {
    await addDoc(collection(db, "peserta_sidang"), {
      ...data,
      statusPenilaian: "belum_dinilai",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }
}

export async function deletePeserta(pesertaId, isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    const list = await getAllPeserta(true);
    writeLocal(
      LOCAL_KEYS.PESERTA,
      list.filter((p) => p.id !== pesertaId)
    );
    const nilaiMap = readLocal(LOCAL_KEYS.PENILAIAN, {});
    delete nilaiMap[pesertaId];
    writeLocal(LOCAL_KEYS.PENILAIAN, nilaiMap);
    return;
  }

  await deleteDoc(doc(db, "peserta_sidang", pesertaId));
  await deleteDoc(doc(db, "penilaian_sidang", pesertaId));
}

export async function seedInitialPeserta(isDemoMode = false) {
  const existing = await getAllPeserta(isDemoMode);
  const existingNames = new Set(
    existing.map((p) => (p.namaSiswa || "").trim().toUpperCase())
  );

  let addedCount = 0;
  for (const item of INITIAL_PESERTA_LIST) {
    if (!existingNames.has(item.namaSiswa.trim().toUpperCase())) {
      await savePeserta(item, "", isDemoMode);
      addedCount++;
    }
  }
  return addedCount;
}

// ==================== PENILAIAN SIDANG ====================
export async function getAllPenilaian(isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    return readLocal(LOCAL_KEYS.PENILAIAN, {});
  }

  const snap = await getDocs(collection(db, "penilaian_sidang"));
  const result = {};
  snap.docs.forEach((d) => {
    result[d.id] = { id: d.id, ...d.data() };
  });
  return result;
}

export async function savePenilaian(pesertaId, payload, pesertaUpdates, isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    const nilaiMap = readLocal(LOCAL_KEYS.PENILAIAN, {});
    nilaiMap[pesertaId] = {
      id: pesertaId,
      ...payload,
      updatedAt: new Date().toISOString()
    };
    writeLocal(LOCAL_KEYS.PENILAIAN, nilaiMap);

    const list = await getAllPeserta(true);
    const idx = list.findIndex((p) => p.id === pesertaId);
    if (idx !== -1) {
      list[idx] = {
        ...list[idx],
        ...pesertaUpdates,
        statusPenilaian: "sudah_dinilai"
      };
      writeLocal(LOCAL_KEYS.PESERTA, list);
    }
    return;
  }

  await setDoc(doc(db, "penilaian_sidang", pesertaId), {
    ...payload,
    updatedAt: serverTimestamp()
  });

  await updateDoc(doc(db, "peserta_sidang", pesertaId), {
    ...pesertaUpdates,
    statusPenilaian: "sudah_dinilai",
    updatedAt: serverTimestamp()
  });
}

// ==================== PENGATURAN SEKOLAH ====================
export async function getSchoolSettings(isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    return readLocal(LOCAL_KEYS.SETTINGS, DEFAULT_SCHOOL_SETTINGS);
  }

  const snap = await getDoc(doc(db, "pengaturan", "kop_sekolah"));
  if (snap.exists()) {
    return { ...DEFAULT_SCHOOL_SETTINGS, ...snap.data() };
  }
  return DEFAULT_SCHOOL_SETTINGS;
}

export async function saveSchoolSettings(settings, isDemoMode = false) {
  const { db } = getFirebaseInstances();
  if (isDemoMode || !db) {
    writeLocal(LOCAL_KEYS.SETTINGS, settings);
    return;
  }

  await setDoc(
    doc(db, "pengaturan", "kop_sekolah"),
    {
      ...settings,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}
