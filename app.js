const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbzKUS-EZ74EjNN_zSUGU95MzteQWWbt4m2g6n7R0oMLyF6z-C5teYQr2CUo7KY9Ku7J/exec";
const STORAGE_KEY = "alena_rania_gas_url";

const els = {
  gasUrl: document.getElementById("gasUrl"),
  episodeSelect: document.getElementById("episodeSelect"),
  btnLoad: document.getElementById("btnLoad"),
  btnGenerate: document.getElementById("btnGenerate"),
  statusText: document.getElementById("statusText"),
  charactersBox: document.getElementById("charactersBox"),
  storyboardBox: document.getElementById("storyboardBox"),
  durationSummary: document.getElementById("durationSummary")
};

let cachedCharacters = [];

els.gasUrl.value = localStorage.getItem(STORAGE_KEY) || DEFAULT_GAS_URL;

function setStatus(msg) {
  els.statusText.textContent = "Status: " + msg;
}

function getApiUrl() {
  const url = els.gasUrl.value.trim() || DEFAULT_GAS_URL;
  els.gasUrl.value = url;
  localStorage.setItem(STORAGE_KEY, url);
  return url;
}

async function fetchBundle() {
  const baseUrl = getApiUrl();
  const epId = els.episodeSelect.value;
  setStatus("Mengambil data episode " + epId + "...");

  const res = await fetch(`${baseUrl}?action=getBundle&episode_id=${encodeURIComponent(epId)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Gagal memuat data");

  cachedCharacters = data.characters || [];
  renderEpisodesDropdown(data.episodes || [], epId);
  renderCharacters(cachedCharacters);
  renderStoryboard(data.storyboard || []);

  const totalSec = (data.storyboard || []).reduce((acc, item) => acc + Number(item.est_duration_sec || 0), 0);
  els.durationSummary.textContent = `Total Durasi: ${totalSec} detik`;
  setStatus(`Berhasil memuat ${(data.storyboard || []).length} scene untuk ${epId}.`);
}

async function generateStoryboard() {
  const baseUrl = getApiUrl();
  const epId = els.episodeSelect.value;
  setStatus("Membuat draf storyboard untuk " + epId + "...");

  const res = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "generateStoryboard",
      episode_id: epId
    })
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Gagal generate storyboard");

  setStatus(`Storyboard ${epId} dibuat (${data.scenes_created} scene, ~${data.total_est_duration_sec} detik).`);
  await fetchBundle();
}

function renderEpisodesDropdown(episodes, currentId) {
  if (!episodes.length) return;
  els.episodeSelect.innerHTML = episodes
    .map((ep) => `<option value="${ep.episode_id}">${ep.episode_id} — ${ep.topic_title}</option>`)
    .join("");
  if (episodes.some((e) => e.episode_id === currentId)) {
    els.episodeSelect.value = currentId;
  }
}

function renderCharacters(characters) {
  if (!characters.length) {
    els.charactersBox.innerHTML = `<p class="sub">Data karakter belum dimuat.</p>`;
    return;
  }
  els.charactersBox.innerHTML = characters
    .map(
      (c) => `
      <div class="char-card">
        <div><strong>${c.char_name}</strong> <span class="badge">${c.char_id}</span></div>
        <div class="meta" style="margin-top:4px;">${c.role} • ${c.age_tier}</div>
        <div style="font-size:0.85rem;">Kostum: ${c.outfit_default || "-"}</div>
        <div style="font-size:0.82rem; color:#94a3b8; margin-top:4px;">VO: ${c.vo_style_notes || "-"}</div>
      </div>
    `
    )
    .join("");
}

function buildScenePrompt(scene, characters) {
  const activeIds = String(scene.active_chars || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const anchors = activeIds
    .map((id) => characters.find((c) => c.char_id === id)?.anchor_prompt)
    .filter(Boolean)
    .join(" ");

  return [
    anchors,
    `Camera: ${scene.camera_shot}.`,
    `Action & expression: ${scene.pose_expression}.`,
    `On-screen graphic context: ${scene.visual_overlay}.`
  ]
    .filter(Boolean)
    .join(" ");
}

function renderStoryboard(scenes) {
  if (!scenes.length) {
    els.storyboardBox.innerHTML = `<p class="sub">Belum ada scene untuk episode ini. Klik "Generate Storyboard".</p>`;
    return;
  }

  els.storyboardBox.innerHTML = scenes
    .map((sc) => {
      const promptText = buildScenePrompt(sc, cachedCharacters);
      return `
        <div class="scene-card">
          <div class="meta">
            <span class="badge">${sc.scene_id}</span>
            <span class="badge">${sc.est_duration_sec || 0}s</span>
            <span>${sc.camera_shot || ""}</span> • <span>${sc.active_chars || ""}</span>
          </div>
          <div style="font-size:0.88rem; color:#cbd5e1;"><strong>Overlay:</strong> ${sc.visual_overlay || "-"}</div>
          <p class="vo"><strong>VO:</strong> "${sc.vo_text || ""}"</p>
          <pre>${promptText}</pre>
        </div>
      `;
    })
    .join("");
}

els.btnLoad.addEventListener("click", () => fetchBundle().catch((e) => setStatus("Error: " + e.message)));
els.btnGenerate.addEventListener("click", () => generateStoryboard().catch((e) => setStatus("Error: " + e.message)));

// Coba muat otomatis saat halaman dibuka
fetchBundle().catch((e) => setStatus("Belum termuat otomatis (" + e.message + "). Cek deployment GAS."));

