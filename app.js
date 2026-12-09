const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbzKUS-EZ74EjNN_zSUGU95MzteQWWbt4m2g6n7R0oMLyF6z-C5teYQr2CUo7KY9Ku7J/exec";
const STORAGE_KEY = "alena_rania_gas_url";

// Fallback raw GitHub URL jika kolom ref_image_url di sheet belum diisi
const DEFAULT_ASSETS = {
  CHAR_ALENA: "./assets/characters/alena_master.png",
  CHAR_RANIA: "./assets/characters/rania_master.png"
};

const els = {
  gasUrl: document.getElementById("gasUrl"),
  episodeSelect: document.getElementById("episodeSelect"),
  btnLoad: document.getElementById("btnLoad"),
  btnGenerate: document.getElementById("btnGenerate"),
  btnPreviewMotion: document.getElementById("btnPreviewMotion"),
  btnRenderVideo: document.getElementById("btnRenderVideo"),
  btnStopStage: document.getElementById("btnStopStage"),
  btnCopyRemotion: document.getElementById("btnCopyRemotion"),
  btnCopyFfmpeg: document.getElementById("btnCopyFfmpeg"),
  chkVoice: document.getElementById("chkVoice"),
  statusText: document.getElementById("statusText"),
  stageClock: document.getElementById("stageClock"),
  charactersBox: document.getElementById("charactersBox"),
  storyboardBox: document.getElementById("storyboardBox"),
  durationSummary: document.getElementById("durationSummary"),
  downloadArea: document.getElementById("downloadArea"),
  canvas: document.getElementById("motionCanvas")
};

const ctx = els.canvas.getContext("2d");

let cachedCharacters = [];
let cachedStoryboard = [];
let loadedImages = {};
let isPlaying = false;
let stopRequested = false;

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

function loadImageSafe(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function preloadCharacterAssets(characters) {
  const alenaChar = characters.find((c) => c.char_id === "CHAR_ALENA");
  const raniaChar = characters.find((c) => c.char_id === "CHAR_RANIA");

  const alenaSrc = (alenaChar && alenaChar.ref_image_url) || DEFAULT_ASSETS.CHAR_ALENA;
  const raniaSrc = (raniaChar && raniaChar.ref_image_url) || DEFAULT_ASSETS.CHAR_RANIA;

  const [alenaImg, raniaImg] = await Promise.all([
    loadImageSafe(alenaSrc),
    loadImageSafe(raniaSrc)
  ]);

  loadedImages = {
    CHAR_ALENA: alenaImg,
    CHAR_RANIA: raniaImg
  };
}

async function fetchBundle() {
  const baseUrl = getApiUrl();
  const epId = els.episodeSelect.value;
  setStatus("Mengambil data episode " + epId + "...");

  const res = await fetch(`${baseUrl}?action=getBundle&episode_id=${encodeURIComponent(epId)}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Gagal memuat data");

  cachedCharacters = data.characters || [];
  cachedStoryboard = (data.storyboard || []).sort((a, b) => Number(a.scene_order || 0) - Number(b.scene_order || 0));

  await preloadCharacterAssets(cachedCharacters);
  renderEpisodesDropdown(data.episodes || [], epId);
  renderCharacters(cachedCharacters);
  renderStoryboard(cachedStoryboard);

  const totalSec = cachedStoryboard.reduce((acc, item) => acc + Number(item.est_duration_sec || 0), 0);
  els.durationSummary.textContent = `Total Durasi: ${totalSec} detik`;
  drawIdleStage();
  setStatus(`Berhasil memuat ${cachedStoryboard.length} scene untuk ${epId} (${totalSec} detik).`);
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

function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const words = String(text || "").split(" ");
  let line = "";
  let currentY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + " ";
    const metrics = context.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      context.fillText(line.trim(), x, currentY);
      line = words[n] + " ";
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  context.fillText(line.trim(), x, currentY);
}

function drawCharacterCard(charId, label, x, y, w, h, t, isActive) {
  ctx.save();
  const bob = Math.sin(t * (isActive ? 5.2 : 2.6)) * (isActive ? 10 : 5);
  const tilt = Math.sin(t * 2.1) * (isActive ? 0.03 : 0.015);
  const scale = isActive ? 1.04 + Math.sin(t * 4) * 0.015 : 0.96;

  ctx.translate(x + w / 2, y + h / 2 + bob);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);

  // Glow aura di belakang karakter aktif
  if (isActive) {
    const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, w * 0.65);
    grad.addColorStop(0, "rgba(239, 68, 68, 0.35)");
    grad.addColorStop(1, "rgba(239, 68, 68, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  const img = loadedImages[charId];
  if (img) {
    // Frame rounded card + motion zoom
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 24);
    ctx.clip();

    const zoom = 1.06 + Math.sin(t * 1.4) * 0.03;
    ctx.drawImage(img, (-w * zoom) / 2, (-h * zoom) / 2, w * zoom, h * zoom);
  } else {
    ctx.fillStyle = charId === "CHAR_ALENA" ? "#991b1b" : "#1e3a8a";
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 24);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, 0, 10);
  }

  ctx.restore();

  // Name tag
  ctx.save();
  ctx.fillStyle = isActive ? "#dc2626" : "#1e293b";
  ctx.beginPath();
  ctx.roundRect(x + 14, y + h - 46, w - 28, 34, 10);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h - 23);
  ctx.restore();
}

function drawSceneFrame(scene, sceneElapsedSec, globalElapsedSec) {
  const W = els.canvas.width;
  const H = els.canvas.height;
  const dur = Math.max(1, Number(scene?.est_duration_sec || 10));
  const progress = Math.min(1, sceneElapsedSec / dur);

  // 1. Dynamic 3D-inspired stadium gradient & moving light beams
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, "#0b132b");
  bgGrad.addColorStop(0.55, "#1c2541");
  bgGrad.addColorStop(1, "#3a0ca3");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Animated stadium light sweep
  const sweepX = ((globalElapsedSec * 140) % (W + 400)) - 200;
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.beginPath();
  ctx.moveTo(sweepX, 0);
  ctx.lineTo(sweepX + 180, 0);
  ctx.lineTo(sweepX + 40, H);
  ctx.lineTo(sweepX - 140, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. Top Info Overlay Card (animated slide-in)
  const slideY = Math.min(0, -40 + progress * 220);
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
  ctx.beginPath();
  ctx.roundRect(40, 28 + Math.min(0, slideY * 0.25), W - 80, 62, 14);
  ctx.fill();
  ctx.strokeStyle = "#ef4444";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`⚽ ${scene?.visual_overlay || "Update Sepak Bola"}`, 62, 67 + Math.min(0, slideY * 0.25));

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`${scene?.scene_id || ""} • ${scene?.camera_shot || ""}`, W - 62, 66 + Math.min(0, slideY * 0.25));
  ctx.restore();

  // 3. Characters (Alena & Rania) with camera push/pan motion
  const activeChars = String(scene?.active_chars || "");
  const alenaActive = activeChars.includes("CHAR_ALENA");
  const raniaActive = activeChars.includes("CHAR_RANIA");

  const camOffset = Math.sin(globalElapsedSec * 1.2) * 14;
  drawCharacterCard("CHAR_ALENA", "ALENA (Host Bola)", 120 + camOffset, 120, 340, 380, globalElapsedSec, alenaActive);
  drawCharacterCard("CHAR_RANIA", "RANIA (Adik)", W - 460 + camOffset, 160, 310, 340, globalElapsedSec + 0.8, raniaActive);

  // 4. Bottom Subtitle & VO Box
  ctx.save();
  ctx.fillStyle = "rgba(2, 6, 23, 0.9)";
  ctx.beginPath();
  ctx.roundRect(40, H - 185, W - 80, 145, 16);
  ctx.fill();
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Progress bar inside subtitle box
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(40, H - 46, (W - 80) * progress, 6);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 24px system-ui, sans-serif";
  ctx.textAlign = "left";
  wrapText(ctx, scene?.vo_text || "", 64, H - 140, W - 128, 34);
  ctx.restore();
}

function drawIdleStage() {
  const firstScene = cachedStoryboard[0] || {
    scene_id: "PREVIEW",
    camera_shot: "Medium Two-Shot",
    active_chars: "CHAR_ALENA,CHAR_RANIA",
    visual_overlay: "Alena & Rania 3D Football Show",
    vo_text: "Klik Preview Motion + VO atau Generate & Unduh Video untuk menjalankan adegan.",
    est_duration_sec: 10
  };
  drawSceneFrame(firstScene, 2, 0.5);
  els.stageClock.textContent = `Scene: ${firstScene.scene_id} | Ready`;
}

function speakVoAsync(text, isChildHost) {
  return new Promise((resolve) => {
    if (!els.chkVoice.checked || !("speechSynthesis" in window) || !text) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "id-ID";
      utter.pitch = isChildHost ? 1.35 : 1.15;
      utter.rate = 1.05;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
      // Fallback timeout agar tidak menggantung jika browser memblokir TTS
      setTimeout(resolve, Math.max(3000, text.length * 75));
    } catch {
      resolve();
    }
  });
}

function runSceneDuration(scene, globalStartSec) {
  return new Promise((resolve) => {
    const durSec = Math.max(4, Number(scene.est_duration_sec || 10));
    const startMs = performance.now();

    function step(nowMs) {
      if (stopRequested) {
        resolve();
        return;
      }
      const elapsedSec = (nowMs - startMs) / 1000;
      const globalSec = globalStartSec + elapsedSec;
      drawSceneFrame(scene, elapsedSec, globalSec);
      els.stageClock.textContent = `Scene: ${scene.scene_id} | ${elapsedSec.toFixed(1)}s / ${durSec}s`;

      if (elapsedSec >= durSec) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  });
}

async function playTimeline({ recordVideo = false } = {}) {
  if (!cachedStoryboard.length) {
    alert("Muat atau generate storyboard dulu sebelum menjalankan video.");
    return;
  }
  if (isPlaying) return;

  isPlaying = true;
  stopRequested = false;
  els.btnPreviewMotion.disabled = true;
  els.btnRenderVideo.disabled = true;
  els.downloadArea.innerHTML = "";

  let recorder = null;
  const chunks = [];

  try {
    if (recordVideo && typeof els.canvas.captureStream === "function" && typeof MediaRecorder !== "undefined") {
      const stream = els.canvas.captureStream(30);
      const mimeTypes = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8", "video/webm"];
      const chosenMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || "";
      recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.start();
      setStatus("Sedang merekam video motion... biarkan halaman tetap terbuka sampai selesai.");
    } else {
      setStatus("Menjalankan preview motion & VO...");
    }

    let globalElapsed = 0;
    for (const sc of cachedStoryboard) {
      if (stopRequested) break;
      const isAlenaLead = String(sc.active_chars || "").startsWith("CHAR_ALENA");
      speakVoAsync(sc.vo_text, isAlenaLead);
      await runSceneDuration(sc, globalElapsed);
      globalElapsed += Number(sc.est_duration_sec || 10);
    }

    if (recorder && recorder.state !== "inactive") {
      await new Promise((resolve) => {
        recorder.onstop = resolve;
        recorder.stop();
      });

      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const epId = els.episodeSelect.value || "EP_001";
        els.downloadArea.innerHTML = `Video siap diunduh: <a class="dl-link" href="${url}" download="${epId}_alena_rania_motion.webm">Unduh ${epId}_alena_rania_motion.webm</a>`;
        setStatus("Video berhasil direkam! Klik tautan unduhan di bawah player.");
      } else {
        setStatus("Rekaman selesai, namun tidak ada chunk video yang tertangkap.");
      }
    } else {
      setStatus("Preview selesai.");
    }
  } catch (err) {
    setStatus("Error saat menjalankan stage: " + err.message);
  } finally {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    isPlaying = false;
    els.btnPreviewMotion.disabled = false;
    els.btnRenderVideo.disabled = false;
  }
}

function stopStage() {
  stopRequested = true;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  setStatus("Stage dihentikan.");
}

function copyTextWithFeedback(text, label) {
  navigator.clipboard.writeText(text)
    .then(() => setStatus(`${label} berhasil disalin ke clipboard.`))
    .catch(() => setStatus(`Gagal menyalin otomatis. Cek console/browser.`));
}

function copyRemotionJson() {
  const payload = {
    episode_id: els.episodeSelect.value,
    fps: 30,
    width: 1280,
    height: 720,
    characters: cachedCharacters,
    scenes: cachedStoryboard.map((sc, idx) => ({
      index: idx + 1,
      scene_id: sc.scene_id,
      durationInFrames: Math.round(Number(sc.est_duration_sec || 10) * 30),
      durationSec: Number(sc.est_duration_sec || 10),
      activeChars: String(sc.active_chars || "").split(",").map((s) => s.trim()).filter(Boolean),
      cameraShot: sc.camera_shot,
      poseExpression: sc.pose_expression,
      overlayText: sc.visual_overlay,
      voText: sc.vo_text,
      voAudioUrl: sc.vo_audio_url || ""
    }))
  };
  copyTextWithFeedback(JSON.stringify(payload, null, 2), "JSON Timeline Remotion");
}

function copyFfmpegScript() {
  const epId = els.episodeSelect.value || "EP_001";
  const cmd = [
    `# 1. Buat daftar klip per scene (file list.txt): scene_01.mp4 ... scene_06.mp4`,
    `# 2. Gabung seluruh klip scene menjadi satu video mentah:`,
    `ffmpeg -f concat -safe 0 -i list.txt -c:v libx264 -pix_fmt yuv420p -r 30 ${epId}_raw.mp4`,
    ``,
    `# 3. Mix dengan background music (bgm.mp3 pelan di volume 0.12) & normalisasi audio:`,
    `ffmpeg -i ${epId}_raw.mp4 -stream_loop -1 -i bgm.mp3 -filter_complex "[1:a]volume=0.12[bgm];[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2,loudnorm" -c:v copy -c:a aac -b:a 192k ${epId}_alena_rania_final.mp4`
  ].join("\n");
  copyTextWithFeedback(cmd, "Perintah FFmpeg");
}

els.btnLoad.addEventListener("click", () => fetchBundle().catch((e) => setStatus("Error: " + e.message)));
els.btnGenerate.addEventListener("click", () => generateStoryboard().catch((e) => setStatus("Error: " + e.message)));
els.btnPreviewMotion.addEventListener("click", () => playTimeline({ recordVideo: false }));
els.btnRenderVideo.addEventListener("click", () => playTimeline({ recordVideo: true }));
els.btnStopStage.addEventListener("click", stopStage);
els.btnCopyRemotion.addEventListener("click", copyRemotionJson);
els.btnCopyFfmpeg.addEventListener("click", copyFfmpegScript);

drawIdleStage();
fetchBundle().catch((e) => setStatus("Belum termuat otomatis (" + e.message + "). Cek deployment GAS."));
