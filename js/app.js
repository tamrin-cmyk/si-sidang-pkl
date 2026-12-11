import {
  getFirebaseInstances,
  loginUser,
  registerUser,
  fetchUserProfile,
  updateUserProfile,
  resetUserPassword,
  logoutUser,
  subscribeAuthState
} from "./auth.js";
import {
  getAllPeserta,
  savePeserta,
  deletePeserta,
  seedInitialPeserta,
  getAllPenilaian,
  savePenilaian,
  getSchoolSettings,
  saveSchoolSettings
} from "./database.js";
import { DEFAULT_SCHOOL_SETTINGS } from "./seed-data.js";

// ==================== STATE APLIKASI ====================
const state = {
  isDemoMode: false,
  user: null,
  profile: {
    nama: "Tamrin, S.Pd.",
    nip: "199305082025211019",
    email: "tamrin@smkn6tebo.sch.id",
    role: "admin"
  },
  pesertaList: [],
  penilaianMap: {},
  settings: { ...DEFAULT_SCHOOL_SETTINGS },
  activeView: "dashboard"
};

// ==================== HELPER UI ====================
const $ = (id) => document.getElementById(id);

function showLoading(text = "Memproses data...") {
  $("loading-text").textContent = text;
  $("loading-overlay").classList.remove("hidden");
}

function hideLoading() {
  $("loading-overlay").classList.add("hidden");
}

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  $("toast-container").appendChild(toast);
  setTimeout(() => toast.remove(), 3800);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTanggalIndo(isoDate) {
  if (!isoDate) return "...................................... 2026";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const bulan = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  const idx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${bulan[idx] || parts[1]} ${parts[0]}`;
}

// ==================== KALKULASI BOBOT & PREDIKAT ====================
function computeScoreSummary(s1, s2, s3, s4, s5) {
  const n1 = Math.min(100, Math.max(0, Number(s1) || 0));
  const n2 = Math.min(100, Math.max(0, Number(s2) || 0));
  const n3 = Math.min(100, Math.max(0, Number(s3) || 0));
  const n4 = Math.min(100, Math.max(0, Number(s4) || 0));
  const n5 = Math.min(100, Math.max(0, Number(s5) || 0));

  const t1 = +(n1 * 0.2).toFixed(2);
  const t2 = +(n2 * 0.25).toFixed(2);
  const t3 = +(n3 * 0.2).toFixed(2);
  const t4 = +(n4 * 0.25).toFixed(2);
  const t5 = +(n5 * 0.1).toFixed(2);
  const nilaiAkhir = +(t1 + t2 + t3 + t4 + t5).toFixed(2);

  let predikat = "D";
  let keterangan = "Belum Memenuhi Kriteria (Wajib mengulang sidang)";
  let rekomendasiStatus = "Mengulang Sidang";

  if (nilaiAkhir >= 90) {
    predikat = "A";
    keterangan = "Sangat Baik (Lulus tanpa revisi / revisi minor)";
    rekomendasiStatus = "Lulus Tanpa Revisi";
  } else if (nilaiAkhir >= 80) {
    predikat = "B";
    keterangan = "Baik (Lulus dengan revisi)";
    rekomendasiStatus = "Lulus dengan Revisi";
  } else if (nilaiAkhir >= 75) {
    predikat = "C";
    keterangan = "Cukup (Lulus dengan revisi wajib)";
    rekomendasiStatus = "Lulus dengan Revisi";
  }

  return { n1, n2, n3, n4, n5, t1, t2, t3, t4, t5, nilaiAkhir, predikat, keterangan, rekomendasiStatus };
}

function updateLiveRubricUI(autoSetStatus = true) {
  const summary = computeScoreSummary(
    $("skor-1").value,
    $("skor-2").value,
    $("skor-3").value,
    $("skor-4").value,
    $("skor-5").value
  );

  $("terbobot-1").textContent = summary.t1.toFixed(2);
  $("terbobot-2").textContent = summary.t2.toFixed(2);
  $("terbobot-3").textContent = summary.t3.toFixed(2);
  $("terbobot-4").textContent = summary.t4.toFixed(2);
  $("terbobot-5").textContent = summary.t5.toFixed(2);

  $("total-nilai-akhir").textContent = summary.nilaiAkhir.toFixed(2);
  $("live-nilai-akhir").textContent = summary.nilaiAkhir.toFixed(2);
  $("live-predikat").textContent = `${summary.predikat}`;
  $("live-keterangan").textContent = summary.keterangan;

  const hasAnyScore = ["skor-1", "skor-2", "skor-3", "skor-4", "skor-5"].some(
    (id) => $(id).value !== ""
  );
  if (autoSetStatus && hasAnyScore) {
    $("status-kelulusan").value = summary.rekomendasiStatus;
  }
}

// ==================== NAVIGASI HALAMAN ====================
const VIEW_META = {
  dashboard: {
    title: "Dashboard Sidang PKL",
    subtitle: "Ringkasan statistik dan antrean penilaian sidang laporan PKL"
  },
  peserta: {
    title: "Data Peserta Sidang",
    subtitle: "Kelola daftar peserta didik, tempat PKL (DU/DI), dan judul laporan"
  },
  penilaian: {
    title: "Form Penilaian Sidang",
    subtitle: "Input skor komponen penilaian (0–100) dengan kalkulasi bobot otomatis"
  },
  rekap: {
    title: "Rekapitulasi & Cetak Lembar Resmi",
    subtitle: "Unduh leger nilai Excel (.CSV) atau cetak lembar penilaian berkop sekolah"
  },
  pengaturan: {
    title: "Pengaturan Sekolah & Profil Penguji",
    subtitle: "Sesuaikan kop surat resmi sekolah dan identitas guru penguji"
  }
};

function switchView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll(".view-section").forEach((sec) => sec.classList.add("hidden"));
  const target = $(`view-${viewName}`);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  if (VIEW_META[viewName]) {
    $("page-title").textContent = VIEW_META[viewName].title;
    $("page-subtitle").textContent = `${VIEW_META[viewName].subtitle} • TP ${state.settings.tahunPelajaran}`;
  }

  // Tutup sidebar di mobile
  $("sidebar").classList.remove("open");
  $("sidebar-backdrop").classList.add("hidden");
}

// ==================== RENDER DATA ====================
function applySchoolSettingsToUI() {
  const s = state.settings;
  $("auth-school-name").textContent = s.namaSekolah;
  $("sidebar-school-label").textContent = s.namaSekolah;

  $("set-pemerintah").value = s.pemerintah;
  $("set-dinas").value = s.dinas;
  $("set-sekolah").value = s.namaSekolah;
  $("set-alamat").value = s.alamatSekolah;
  $("set-tahun").value = s.tahunPelajaran;
  $("set-kota").value = s.kotaPengesahan;

  $("print-pemerintah").textContent = s.pemerintah;
  $("print-dinas").textContent = s.dinas;
  $("print-sekolah").textContent = s.namaSekolah;
  $("print-alamat").textContent = s.alamatSekolah;
  $("print-tahun").textContent = `TAHUN PELAJARAN ${s.tahunPelajaran}`;
  $("p-kota").textContent = s.kotaPengesahan;
}

function applyProfileToUI() {
  const p = state.profile;
  $("sidebar-user-name").textContent = p.nama || "Guru Penguji";
  $("sidebar-user-role").textContent = p.role === "admin" ? "Admin / Panitia PKL" : "Guru Penguji";
  $("user-avatar-initial").textContent = (p.nama || "P").charAt(0).toUpperCase();

  $("prof-nama").value = p.nama || "";
  $("prof-nip").value = p.nip || "";
  $("prof-email").value = p.email || "";
  $("prof-role").value = p.role === "admin" ? "Admin / Panitia PKL" : "Guru Penguji";

  if (!$("nilai-nama-penguji").value) {
    $("nilai-nama-penguji").value = p.nama || "";
  }
  if (!$("nilai-nip-penguji").value) {
    $("nilai-nip-penguji").value = p.nip || "";
  }
}

function renderAllViews() {
  const total = state.pesertaList.length;
  const dinilaiList = state.pesertaList.filter((p) => p.statusPenilaian === "sudah_dinilai");
  const belumList = state.pesertaList.filter((p) => p.statusPenilaian !== "sudah_dinilai");
  const sudahCount = dinilaiList.length;
  const belumCount = belumList.length;
  const persen = total > 0 ? Math.round((sudahCount / total) * 100) : 0;

  let sumNilai = 0;
  let lulusCount = 0;
  dinilaiList.forEach((p) => {
    const n = state.penilaianMap[p.id];
    if (n) {
      sumNilai += Number(n.nilaiAkhir) || 0;
      if (n.statusKelulusan !== "Mengulang Sidang") lulusCount++;
    }
  });
  const rataRata = sudahCount > 0 ? (sumNilai / sudahCount).toFixed(2) : "0.00";

  // Update Dashboard Stats
  $("stat-total").textContent = total;
  $("stat-dinilai").textContent = sudahCount;
  $("stat-persen-selesai").textContent = `${persen}% selesai`;
  $("stat-belum").textContent = belumCount;
  $("stat-rata").textContent = rataRata;
  $("stat-lulus").textContent = `${lulusCount} peserta lulus`;
  $("progress-label").textContent = `${sudahCount} / ${total} Peserta (${persen}%)`;
  $("progress-bar-fill").style.width = `${persen}%`;

  // Render Dashboard Queue
  const queueBody = $("dashboard-queue-body");
  if (belumList.length === 0) {
    queueBody.innerHTML = `<tr><td colspan="6" class="empty-cell">Semua peserta sidang telah dinilai atau belum ada peserta terdaftar.</td></tr>`;
  } else {
    queueBody.innerHTML = belumList
      .map(
        (p, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td><code>${escapeHtml(p.nisn || "-")}</code></td>
          <td><strong>${escapeHtml(p.namaSiswa)}</strong></td>
          <td>${escapeHtml(p.kelas || "XII DKV")}</td>
          <td>${escapeHtml(p.tempatPkl || "Belum diisi")}</td>
          <td>
            <button type="button" class="btn btn-primary btn-sm" data-action="assess" data-id="${p.id}">
              Nilai Sekarang
            </button>
          </td>
        </tr>`
      )
      .join("");
  }

  // Render Data Peserta Table
  const keyword = ($("search-peserta").value || "").toLowerCase().trim();
  const statusFilter = $("filter-status-peserta").value;
  const filteredPeserta = state.pesertaList.filter((p) => {
    const matchText =
      (p.namaSiswa || "").toLowerCase().includes(keyword) ||
      (p.nisn || "").toLowerCase().includes(keyword) ||
      (p.tempatPkl || "").toLowerCase().includes(keyword);
    const matchStatus = statusFilter === "all" || p.statusPenilaian === statusFilter;
    return matchText && matchStatus;
  });

  const pesertaBody = $("peserta-table-body");
  if (filteredPeserta.length === 0) {
    pesertaBody.innerHTML = `<tr><td colspan="8" class="empty-cell">Tidak ada data peserta yang sesuai filter.</td></tr>`;
  } else {
    pesertaBody.innerHTML = filteredPeserta
      .map((p, idx) => {
        const isDone = p.statusPenilaian === "sudah_dinilai";
        const badge = isDone
          ? `<span class="badge badge-success">Sudah Dinilai</span>`
          : `<span class="badge badge-warning">Belum Dinilai</span>`;
        return `
        <tr>
          <td>${idx + 1}</td>
          <td><code>${escapeHtml(p.nisn || "-")}</code></td>
          <td><strong>${escapeHtml(p.namaSiswa)}</strong></td>
          <td>${escapeHtml(p.kelas || "XII DKV")}</td>
          <td>${escapeHtml(p.tempatPkl || "-")}</td>
          <td>${escapeHtml(p.judulLaporan || "-")}</td>
          <td>${badge}</td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-primary btn-sm" data-action="assess" data-id="${p.id}">Nilai</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="edit" data-id="${p.id}">Edit</button>
              <button type="button" class="btn btn-danger-soft btn-sm" data-action="delete" data-id="${p.id}">Hapus</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }

  // Populate Dropdown Peserta di Form Penilaian
  const selectEl = $("select-peserta-nilai");
  const currentSelected = selectEl.value;
  selectEl.innerHTML =
    `<option value="">-- Pilih Nama Peserta Sidang --</option>` +
    state.pesertaList
      .map((p) => {
        const tag = p.statusPenilaian === "sudah_dinilai" ? "✓" : "•";
        return `<option value="${p.id}">${tag} ${escapeHtml(p.namaSiswa)} (${escapeHtml(p.nisn || "Tanpa NISN")})</option>`;
      })
      .join("");
  if (currentSelected) selectEl.value = currentSelected;

  // Render Rekap & Cetak Table
  const rekapBody = $("rekap-table-body");
  if (state.pesertaList.length === 0) {
    rekapBody.innerHTML = `<tr><td colspan="12" class="empty-cell">Belum ada data peserta.</td></tr>`;
  } else {
    rekapBody.innerHTML = state.pesertaList
      .map((p, idx) => {
        const n = state.penilaianMap[p.id];
        if (!n) {
          return `
          <tr>
            <td>${idx + 1}</td>
            <td><code>${escapeHtml(p.nisn || "-")}</code></td>
            <td><strong>${escapeHtml(p.namaSiswa)}</strong></td>
            <td colspan="7" class="text-center muted-text">Belum dinilai</td>
            <td><span class="badge badge-warning">Menunggu Sidang</span></td>
            <td>
              <button type="button" class="btn btn-primary btn-sm" data-action="assess" data-id="${p.id}">Input Nilai</button>
            </td>
          </tr>`;
        }

        const predBadge =
          n.predikat === "A"
            ? "badge-success"
            : n.predikat === "B"
            ? "badge-info"
            : n.predikat === "C"
            ? "badge-warning"
            : "badge-danger";

        return `
        <tr>
          <td>${idx + 1}</td>
          <td><code>${escapeHtml(p.nisn || "-")}</code></td>
          <td><strong>${escapeHtml(p.namaSiswa)}</strong></td>
          <td class="text-center">${n.skorSistematika}</td>
          <td class="text-center">${n.skorIsiKompetensi}</td>
          <td class="text-center">${n.skorPresentasi}</td>
          <td class="text-center">${n.skorTanyaJawab}</td>
          <td class="text-center">${n.skorSikap}</td>
          <td class="text-center"><strong>${Number(n.nilaiAkhir).toFixed(2)}</strong></td>
          <td class="text-center"><span class="badge ${predBadge}">${n.predikat}</span></td>
          <td>${escapeHtml(n.statusKelulusan)}</td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-success btn-sm" data-action="print" data-id="${p.id}">🖨️ Cetak</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="assess" data-id="${p.id}">Ubah</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }
}

async function refreshWorkspaceData() {
  showLoading("Memuat data sidang...");
  try {
    const [peserta, penilaian, settings] = await Promise.all([
      getAllPeserta(state.isDemoMode),
      getAllPenilaian(state.isDemoMode),
      getSchoolSettings(state.isDemoMode)
    ]);
    state.pesertaList = peserta;
    state.penilaianMap = penilaian;
    state.settings = settings;
    applySchoolSettingsToUI();
    applyProfileToUI();
    renderAllViews();
  } catch (err) {
    console.error(err);
    showToast(`Gagal memuat data: ${err.message}`, "error");
  } finally {
    hideLoading();
  }
}

// ==================== PILIH PESERTA & ISI FORM PENILAIAN ====================
function openAssessmentForPeserta(pesertaId) {
  switchView("penilaian");
  const peserta = state.pesertaList.find((p) => p.id === pesertaId);
  if (!peserta) return;

  $("select-peserta-nilai").value = peserta.id;
  $("nilai-nisn").value = peserta.nisn || "";
  $("nilai-kelas").value = peserta.kelas || "XII Desain Komunikasi Visual (DKV)";
  $("nilai-tanggal").value = peserta.tanggalSidang || new Date().toISOString().slice(0, 10);
  $("nilai-tempat-pkl").value = peserta.tempatPkl || "";
  $("nilai-judul-laporan").value = peserta.judulLaporan || "";

  const existingNilai = state.penilaianMap[peserta.id];
  if (existingNilai) {
    $("nilai-nama-penguji").value = existingNilai.namaPenguji || state.profile.nama || "";
    $("nilai-nip-penguji").value = existingNilai.nipPenguji || state.profile.nip || "";
    $("skor-1").value = existingNilai.skorSistematika ?? "";
    $("skor-2").value = existingNilai.skorIsiKompetensi ?? "";
    $("skor-3").value = existingNilai.skorPresentasi ?? "";
    $("skor-4").value = existingNilai.skorTanyaJawab ?? "";
    $("skor-5").value = existingNilai.skorSikap ?? "";
    $("status-kelulusan").value = existingNilai.statusKelulusan || "Lulus dengan Revisi";
    $("batas-revisi").value = existingNilai.batasRevisi || "";
    $("catatan-1").value = existingNilai.catatanRevisi1 || "";
    $("catatan-2").value = existingNilai.catatanRevisi2 || "";
    $("catatan-3").value = existingNilai.catatanRevisi3 || "";
    updateLiveRubricUI(false);
  } else {
    $("nilai-nama-penguji").value = state.profile.nama || "";
    $("nilai-nip-penguji").value = state.profile.nip || "";
    ["skor-1", "skor-2", "skor-3", "skor-4", "skor-5"].forEach((id) => ($(id).value = ""));
    $("status-kelulusan").value = "Lulus dengan Revisi";
    $("batas-revisi").value = "";
    $("catatan-1").value = "";
    $("catatan-2").value = "";
    $("catatan-3").value = "";
    updateLiveRubricUI(false);
  }
}

async function handleSaveAssessment(shouldPrintAfter = false) {
  const pesertaId = $("select-peserta-nilai").value;
  if (!pesertaId) {
    showToast("Pilih nama peserta sidang terlebih dahulu.", "warning");
    return;
  }

  const peserta = state.pesertaList.find((p) => p.id === pesertaId);
  const summary = computeScoreSummary(
    $("skor-1").value,
    $("skor-2").value,
    $("skor-3").value,
    $("skor-4").value,
    $("skor-5").value
  );

  const namaPenguji = $("nilai-nama-penguji").value.trim();
  const nipPenguji = $("nilai-nip-penguji").value.trim();
  if (!namaPenguji) {
    showToast("Nama Guru Penguji wajib diisi.", "warning");
    return;
  }

  const pesertaUpdates = {
    nisn: $("nilai-nisn").value.trim(),
    kelas: $("nilai-kelas").value.trim(),
    tempatPkl: $("nilai-tempat-pkl").value.trim(),
    judulLaporan: $("nilai-judul-laporan").value.trim(),
    tanggalSidang: $("nilai-tanggal").value
  };

  const payload = {
    pesertaId,
    namaSiswa: peserta ? peserta.namaSiswa : "",
    nisn: pesertaUpdates.nisn,
    pengujiUid: state.user ? state.user.uid : "demo_user",
    namaPenguji,
    nipPenguji,
    skorSistematika: summary.n1,
    skorIsiKompetensi: summary.n2,
    skorPresentasi: summary.n3,
    skorTanyaJawab: summary.n4,
    skorSikap: summary.n5,
    nilaiAkhir: summary.nilaiAkhir,
    predikat: summary.predikat,
    statusKelulusan: $("status-kelulusan").value,
    batasRevisi: $("batas-revisi").value,
    catatanRevisi1: $("catatan-1").value.trim(),
    catatanRevisi2: $("catatan-2").value.trim(),
    catatanRevisi3: $("catatan-3").value.trim()
  };

  showLoading("Menyimpan nilai sidang...");
  try {
    await savePenilaian(pesertaId, payload, pesertaUpdates, state.isDemoMode);
    await refreshWorkspaceData();
    showToast(`Nilai sidang ${payload.namaSiswa} berhasil disimpan (${summary.nilaiAkhir.toFixed(2)} / ${summary.predikat}).`, "success");
    if (shouldPrintAfter) {
      printOfficialSheet(pesertaId);
    }
  } catch (err) {
    console.error(err);
    showToast(`Gagal menyimpan nilai: ${err.message}`, "error");
  } finally {
    hideLoading();
  }
}

// ==================== CETAK LEMBAR PENILAIAN RESMI ====================
function printOfficialSheet(pesertaId) {
  const peserta = state.pesertaList.find((p) => p.id === pesertaId);
  const nilai = state.penilaianMap[pesertaId];
  if (!peserta || !nilai) {
    showToast("Data penilaian peserta belum tersedia untuk dicetak.", "warning");
    return;
  }

  applySchoolSettingsToUI();
  const summary = computeScoreSummary(
    nilai.skorSistematika,
    nilai.skorIsiKompetensi,
    nilai.skorPresentasi,
    nilai.skorTanyaJawab,
    nilai.skorSikap
  );

  $("p-nama").textContent = peserta.namaSiswa || "-";
  $("p-nisn").textContent = peserta.nisn || "-";
  $("p-kelas").textContent = peserta.kelas || "XII Desain Komunikasi Visual (DKV)";
  $("p-tempat").textContent = peserta.tempatPkl || "........................................................................";
  $("p-judul").textContent = peserta.judulLaporan || "........................................................................";
  $("p-tanggal").textContent = formatTanggalIndo(peserta.tanggalSidang);
  $("p-penguji").textContent = nilai.namaPenguji || "-";

  $("p-s1").textContent = summary.n1;
  $("p-t1").textContent = summary.t1.toFixed(2);
  $("p-s2").textContent = summary.n2;
  $("p-t2").textContent = summary.t2.toFixed(2);
  $("p-s3").textContent = summary.n3;
  $("p-t3").textContent = summary.t3.toFixed(2);
  $("p-s4").textContent = summary.n4;
  $("p-t4").textContent = summary.t4.toFixed(2);
  $("p-s5").textContent = summary.n5;
  $("p-t5").textContent = summary.t5.toFixed(2);
  $("p-total").textContent = summary.nilaiAkhir.toFixed(2);
  $("p-predikat").textContent = `${summary.predikat} (${summary.keterangan})`;

  const st = nilai.statusKelulusan || "";
  $("p-check-1").textContent = `${st === "Lulus Tanpa Revisi" ? "☑" : "☐"} Lulus Tanpa Revisi`;
  $("p-check-2").textContent = `${st === "Lulus dengan Revisi" ? "☑" : "☐"} Lulus dengan Revisi`;
  $("p-check-3").textContent = `${st === "Mengulang Sidang" ? "☑" : "☐"} Mengulang Sidang`;

  $("p-batas-revisi").textContent = nilai.batasRevisi
    ? formatTanggalIndo(nilai.batasRevisi)
    : "............................................................";

  $("p-catatan-1").textContent = nilai.catatanRevisi1 || "................................................................................................................................................";
  $("p-catatan-2").textContent = nilai.catatanRevisi2 || "................................................................................................................................................";
  $("p-catatan-3").textContent = nilai.catatanRevisi3 || "................................................................................................................................................";

  $("p-tgl-ttd").textContent = formatTanggalIndo(peserta.tanggalSidang);
  $("p-ttd-nama").textContent = nilai.namaPenguji || "........................................................";
  $("p-ttd-nip").textContent = nilai.nipPenguji || "..................................................";

  window.print();
}

// ==================== EXPORT CSV EXCEL ====================
function exportRekapToCSV() {
  if (state.pesertaList.length === 0) {
    showToast("Belum ada data peserta untuk diekspor.", "warning");
    return;
  }

  const headers = [
    "No",
    "NISN",
    "Nama Peserta Didik",
    "Kelas",
    "Tempat PKL (DU/DI)",
    "Judul Laporan PKL",
    "Tanggal Sidang",
    "Sistematika (20%)",
    "Isi & Kompetensi (25%)",
    "Presentasi (20%)",
    "Tanya Jawab (25%)",
    "Sikap & Etika (10%)",
    "Nilai Akhir",
    "Predikat",
    "Status Kelulusan",
    "Batas Revisi",
    "Catatan Revisi",
    "Nama Penguji"
  ];

  const rows = state.pesertaList.map((p, idx) => {
    const n = state.penilaianMap[p.id];
    const catatanGabung = n
      ? [n.catatanRevisi1, n.catatanRevisi2, n.catatanRevisi3].filter(Boolean).join(" | ")
      : "";
    return [
      idx + 1,
      p.nisn || "",
      p.namaSiswa || "",
      p.kelas || "",
      p.tempatPkl || "",
      p.judulLaporan || "",
      p.tanggalSidang || "",
      n ? n.skorSistematika : "",
      n ? n.skorIsiKompetensi : "",
      n ? n.skorPresentasi : "",
      n ? n.skorTanyaJawab : "",
      n ? n.skorSikap : "",
      n ? Number(n.nilaiAkhir).toFixed(2) : "",
      n ? n.predikat : "",
      n ? n.statusKelulusan : "Belum Dinilai",
      n ? n.batasRevisi || "" : "",
      catatanGabung,
      n ? n.namaPenguji || "" : ""
    ];
  });

  const csvLines = [headers, ...rows].map((row) =>
    row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
  );
  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Rekap_Nilai_Sidang_PKL_${state.settings.namaSekolah.replace(/\s+/g, "_")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("File rekap nilai (.CSV) berhasil diunduh.", "success");
}

// ==================== MODAL PESERTA ====================
function openPesertaModal(peserta = null) {
  $("modal-peserta-title").textContent = peserta ? "Edit Data Peserta Sidang" : "Tambah Peserta Sidang";
  $("edit-peserta-id").value = peserta ? peserta.id : "";
  $("input-nama-siswa").value = peserta ? peserta.namaSiswa : "";
  $("input-nisn").value = peserta ? peserta.nisn || "" : "";
  $("input-kelas").value = peserta ? peserta.kelas || "XII Desain Komunikasi Visual (DKV)" : "XII Desain Komunikasi Visual (DKV)";
  $("input-jurusan").value = peserta ? peserta.programKeahlian || "Desain Komunikasi Visual" : "Desain Komunikasi Visual";
  $("input-tanggal-sidang").value = peserta ? peserta.tanggalSidang || "2026-12-14" : "2026-12-14";
  $("input-tempat-pkl").value = peserta ? peserta.tempatPkl || "" : "";
  $("input-judul-laporan").value = peserta ? peserta.judulLaporan || "" : "";
  $("modal-peserta").classList.remove("hidden");
}

function closePesertaModal() {
  $("modal-peserta").classList.add("hidden");
}

// ==================== EVENT LISTENERS ====================
function initEventListeners() {
  // Auth Tabs
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const mode = tab.dataset.authTab;
      $("login-form").classList.toggle("hidden", mode !== "login");
      $("register-form").classList.toggle("hidden", mode !== "register");
    });
  });

  // Login Form
  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    showLoading("Memverifikasi akun...");
    try {
      await loginUser($("login-email").value.trim(), $("login-password").value);
    } catch (err) {
      showToast(`Login gagal: ${err.message}`, "error");
    } finally {
      hideLoading();
    }
  });

  // Register Form
  $("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    showLoading("Mendaftarkan akun penguji...");
    try {
      await registerUser({
        nama: $("reg-nama").value,
        nip: $("reg-nip").value,
        email: $("reg-email").value,
        password: $("reg-password").value,
        role: $("reg-role").value
      });
      showToast("Akun berhasil dibuat!", "success");
    } catch (err) {
      showToast(`Pendaftaran gagal: ${err.message}`, "error");
    } finally {
      hideLoading();
    }
  });

  // Forgot Password
  $("btn-forgot-password").addEventListener("click", async () => {
    const email = $("login-email").value.trim();
    if (!email) {
      showToast("Masukkan alamat email Anda di kolom Email terlebih dahulu.", "warning");
      return;
    }
    try {
      await resetUserPassword(email);
      showToast("Tautan reset kata sandi telah dikirim ke email Anda.", "success");
    } catch (err) {
      showToast(`Gagal mengirim reset password: ${err.message}`, "error");
    }
  });

  // Demo Mode Button
  $("btn-demo-mode").addEventListener("click", async () => {
    state.isDemoMode = true;
    state.user = { uid: "demo_admin" };
    state.profile = {
      nama: "Tamrin, S.Pd.",
      nip: "199305082025211019",
      email: "demo@smkn6tebo.sch.id",
      role: "admin"
    };
    $("auth-screen").classList.add("hidden");
    $("app-shell").classList.remove("hidden");
    $("mode-indicator").textContent = "Mode Demo Lokal";
    $("mode-indicator").className = "status-chip chip-demo";
    await refreshWorkspaceData();
    showToast("Masuk ke Mode Demo Lokal dengan 12 peserta siap uji.", "success");
  });

  // Logout
  $("btn-logout").addEventListener("click", async () => {
    if (!state.isDemoMode) {
      await logoutUser();
    }
    state.isDemoMode = false;
    state.user = null;
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
  });

  // Sidebar Navigation
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  $("btn-toggle-sidebar").addEventListener("click", () => {
    $("sidebar").classList.toggle("open");
    $("sidebar-backdrop").classList.toggle("hidden");
  });

  $("sidebar-backdrop").addEventListener("click", () => {
    $("sidebar").classList.remove("open");
    $("sidebar-backdrop").classList.add("hidden");
  });

  $("btn-quick-assess").addEventListener("click", () => {
    const nextUnassessed = state.pesertaList.find((p) => p.statusPenilaian !== "sudah_dinilai");
    if (nextUnassessed) {
      openAssessmentForPeserta(nextUnassessed.id);
    } else {
      switchView("penilaian");
    }
  });

  // Seed 12 Peserta Awal
  const handleSeedClick = async () => {
    showLoading("Memuat 12 data peserta awal...");
    try {
      const added = await seedInitialPeserta(state.isDemoMode);
      await refreshWorkspaceData();
      if (added > 0) {
        showToast(`Berhasil menambahkan ${added} peserta sidang awal.`, "success");
      } else {
        showToast("Seluruh 12 peserta awal sudah ada di daftar.", "info");
      }
    } catch (err) {
      showToast(`Gagal memuat peserta awal: ${err.message}`, "error");
    } finally {
      hideLoading();
    }
  };
  $("btn-seed-dashboard").addEventListener("click", handleSeedClick);
  $("btn-seed-peserta").addEventListener("click", handleSeedClick);

  // Modal Peserta
  $("btn-add-peserta").addEventListener("click", () => openPesertaModal(null));
  $("btn-close-modal-peserta").addEventListener("click", closePesertaModal);
  $("btn-cancel-modal-peserta").addEventListener("click", closePesertaModal);

  $("form-peserta").addEventListener("submit", async (e) => {
    e.preventDefault();
    const existingId = $("edit-peserta-id").value;
    const data = {
      namaSiswa: $("input-nama-siswa").value.trim(),
      nisn: $("input-nisn").value.trim(),
      kelas: $("input-kelas").value.trim(),
      programKeahlian: $("input-jurusan").value.trim(),
      tanggalSidang: $("input-tanggal-sidang").value,
      tempatPkl: $("input-tempat-pkl").value.trim(),
      judulLaporan: $("input-judul-laporan").value.trim()
    };
    showLoading("Menyimpan data peserta...");
    try {
      await savePeserta(data, existingId, state.isDemoMode);
      closePesertaModal();
      await refreshWorkspaceData();
      showToast("Data peserta berhasil disimpan.", "success");
    } catch (err) {
      showToast(`Gagal menyimpan peserta: ${err.message}`, "error");
    } finally {
      hideLoading();
    }
  });

  // Search & Filter Peserta
  $("search-peserta").addEventListener("input", renderAllViews);
  $("filter-status-peserta").addEventListener("change", renderAllViews);

  // Delegated Table Actions (Assess, Edit, Delete, Print)
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;

    if (action === "assess") {
      openAssessmentForPeserta(id);
    } else if (action === "edit") {
      const p = state.pesertaList.find((item) => item.id === id);
      if (p) openPesertaModal(p);
    } else if (action === "delete") {
      const p = state.pesertaList.find((item) => item.id === id);
      if (!p) return;
      if (confirm(`Hapus data peserta "${p.namaSiswa}" beserta nilai sidangnya?`)) {
        showLoading("Menghapus data...");
        try {
          await deletePeserta(id, state.isDemoMode);
          await refreshWorkspaceData();
          showToast("Data peserta berhasil dihapus.", "success");
        } catch (err) {
          showToast(`Gagal menghapus (pastikan akun memiliki hak Admin): ${err.message}`, "error");
        } finally {
          hideLoading();
        }
      }
    } else if (action === "print") {
      printOfficialSheet(id);
    }
  });

  // Dropdown Peserta di Form Penilaian
  $("select-peserta-nilai").addEventListener("change", (e) => {
    if (e.target.value) openAssessmentForPeserta(e.target.value);
  });

  // Real-time Score Calculation
  ["skor-1", "skor-2", "skor-3", "skor-4", "skor-5"].forEach((id) => {
    $(id).addEventListener("input", () => updateLiveRubricUI(true));
  });

  // Save Assessment
  $("assessment-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await handleSaveAssessment(false);
  });

  $("btn-save-and-print").addEventListener("click", async () => {
    if (!$("assessment-form").reportValidity()) return;
    await handleSaveAssessment(true);
  });

  // Export CSV
  $("btn-export-csv").addEventListener("click", exportRekapToCSV);

  // Save School Settings
  $("settings-school-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const updated = {
      pemerintah: $("set-pemerintah").value.trim(),
      dinas: $("set-dinas").value.trim(),
      namaSekolah: $("set-sekolah").value.trim(),
      alamatSekolah: $("set-alamat").value.trim(),
      tahunPelajaran: $("set-tahun").value.trim(),
      kotaPengesahan: $("set-kota").value.trim()
    };
    showLoading("Menyimpan pengaturan sekolah...");
    try {
      await saveSchoolSettings(updated, state.isDemoMode);
      state.settings = updated;
      applySchoolSettingsToUI();
      showToast("Pengaturan kop sekolah berhasil diperbarui.", "success");
    } catch (err) {
      showToast(`Gagal menyimpan pengaturan: ${err.message}`, "error");
    } finally {
      hideLoading();
    }
  });

  // Save Penguji Profile
  $("settings-profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nama = $("prof-nama").value.trim();
    const nip = $("prof-nip").value.trim();
    state.profile.nama = nama;
    state.profile.nip = nip;
    if (!state.isDemoMode && state.user) {
      showLoading("Memperbarui profil...");
      try {
        await updateUserProfile(state.user.uid, { nama, nip });
      } catch (err) {
        showToast(`Gagal memperbarui profil: ${err.message}`, "error");
      } finally {
        hideLoading();
      }
    }
    applyProfileToUI();
    showToast("Profil penguji berhasil diperbarui.", "success");
  });
}

// ==================== INITIALIZATION ====================
document.addEventListener("DOMContentLoaded", () => {
  initEventListeners();
  const { isConfigured } = getFirebaseInstances();

  if (!isConfigured) {
    $("firebase-config-banner").classList.remove("hidden");
  }

  subscribeAuthState(async (firebaseUser) => {
    if (state.isDemoMode) return;
    if (firebaseUser) {
      state.user = firebaseUser;
      $("auth-screen").classList.add("hidden");
      $("app-shell").classList.remove("hidden");
      $("mode-indicator").textContent = "Cloud Firebase";
      $("mode-indicator").className = "status-chip chip-cloud";
      try {
        state.profile = await fetchUserProfile(firebaseUser);
      } catch (err) {
        console.warn("Profil fallback:", err);
      }
      await refreshWorkspaceData();
    } else {
      state.user = null;
      $("app-shell").classList.add("hidden");
      $("auth-screen").classList.remove("hidden");
    }
  });
});
