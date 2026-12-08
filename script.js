"use strict";

/* 1. DONNÉES ET VARIABLES */

const STORAGE_KEY = "uneHistoireMilleSouvenirs";
const DB_NAME = "SouvenirsDatabase";
const DB_STORE = "stories";

let stories = [];
let currentStoryId = null;
let editingStoryId = null;
let editingMemoryId = null;
let currentView = "grid";
let cinemaIndex = 0;
let cinemaTimer = null;
let countdownTimer = null;
let selectedPhoto = null;
let database = null;

/* 2. RACCOURCIS HTML */

const $ = (selector) => document.querySelector(selector);

const homeSection = $("#homeSection");
const createSection = $("#createSection");
const readerSection = $("#readerSection");

const storyForm = $("#storyForm");
const memoryForm = $("#memoryForm");

const storiesGrid = $("#storiesGrid");
const memoriesContainer = $("#memoriesContainer");

/* 3. BASE DE DONNÉES INDEXEDDB */

function openDatabase() {
  return new Promise((resolve) => {
    if (!("indexedDB" in window)) {
      resolve(null);
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function databaseAction(mode, action, value) {
  return new Promise((resolve, reject) => {
    if (!database) {
      reject(new Error("Base de données indisponible"));
      return;
    }

    const transaction = database.transaction(DB_STORE, mode);
    const store = transaction.objectStore(DB_STORE);

    let request;

    if (action === "get") {
      request = store.get(STORAGE_KEY);
    } else if (action === "put") {
      request = store.put(value, STORAGE_KEY);
    }

    if (request) {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    } else {
      reject(new Error("Action inconnue"));
    }
  });
}

/* 4. SAUVEGARDE */

async function saveStories() {
  try {
    if (database) {
      await databaseAction("readwrite", "put", stories);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stories));
    }

    return true;
  } catch (error) {
    console.error("Erreur de sauvegarde :", error);
    showToast(
      "La sauvegarde a échoué. Vérifie l'espace disponible.",
      true
    );
    return false;
  }
}

async function loadStories() {
  try {
    if (database) {
      const saved = await databaseAction("readonly", "get");

      if (Array.isArray(saved)) {
        stories = saved;
      }
    } else {
      const saved = localStorage.getItem(STORAGE_KEY);
      stories = saved ? JSON.parse(saved) : [];
    }
  } catch (error) {
    console.error("Erreur de lecture :", error);
    stories = [];
  }

  if (!Array.isArray(stories)) {
    stories = [];
  }
}

/* 5. OUTILS */

function createId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return Date.now().toString(36) +
    Math.random().toString(36).slice(2);
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return replacements[character];
  });
}

function formatDate(date) {
  if (!date) return "";

  const parsed = new Date(date + "T12:00:00");

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(parsed);
}

function showToast(message, isError = false) {
  const container = $("#toastContainer");

  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast" + (isError ? " error" : "");
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function getCurrentStory() {
  return stories.find(
    story => story.id === currentStoryId
  );
}

/* 6. NAVIGATION */

function showSection(section) {
  [homeSection, createSection, readerSection].forEach((item) => {
    item.classList.add("hidden");
    item.classList.remove("active");
  });

  section.classList.remove("hidden");
  section.classList.add("active");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  $("#navStories").classList.toggle(
    "active",
    section === homeSection
  );

  $("#navCreate").classList.toggle(
    "active",
    section === createSection
  );
}

function goHome() {
  stopCinema();
  showSection(homeSection);
  renderStories();
}

/* 7. AFFICHAGE DES HISTOIRES */

function renderStories() {
  storiesGrid.innerHTML = "";

  $("#storyCount").textContent =
    stories.length + (stories.length > 1 ? " histoires" : " histoire");

  if (stories.length === 0) {
    storiesGrid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <i class="fa-regular fa-images"></i>
        </div>
        <h3>Ton premier souvenir commence ici</h3>
        <p>Crée une histoire et rassemble les moments qui comptent vraiment.</p>
        <button class="secondary-button" id="emptyCreateButton">
          Créer ma première histoire
        </button>
      </div>
    `;

    $("#emptyCreateButton").addEventListener(
      "click",
      () => openStoryForm()
    );

    return;
  }

  stories.forEach((story) => {
    const card = document.createElement("article");
    card.className = "story-card";
    card.tabIndex = 0;

    const memoryCount = story.memories?.length || 0;

    card.innerHTML = `
      <div>
        <div class="story-card-icon">
          <i class="fa-regular fa-heart"></i>
        </div>
        <p>${escapeHTML(story.occasion || "Souvenir")}</p>
        <h3>${escapeHTML(story.title)}</h3>
        <p>${escapeHTML(story.recipient || "")}</p>
      </div>
      <div>
        <p>${memoryCount} souvenir${memoryCount > 1 ? "s" : ""}</p>
        <p>${formatDate(story.date)}</p>
      </div>
    `;

    card.addEventListener("click", () => openStory(story.id));

    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openStory(story.id);
      }
    });

    storiesGrid.appendChild(card);
  });
}

/* 8. CRÉATION ET MODIFICATION D'UNE HISTOIRE */

function openStoryForm(story = null) {
  storyForm.reset();
  editingStoryId = story ? story.id : null;

  if (story) {
    $("#storyTitle").value = story.title || "";
    $("#recipientName").value = story.recipient || "";
    $("#storyDate").value = story.date || "";
    $("#storyOccasion").value = story.occasion || "Anniversaire";
    $("#storyIntro").value = story.intro || "";
    $("#letterText").value = story.letter || "";
    $("#letterSignature").value = story.signature || "";
    $("#finalMessage").value = story.finalMessage || "";
    $("#secretCode").value = story.secretCode || "";
    $("#secretMessage").value = story.secretMessage || "";
    $("#birthdayDate").value = story.birthdayDate || "";
  }

  $("#createSection h1").innerHTML = story
    ? "Modifier une <em>histoire.</em>"
    : "Créons une <em>histoire.</em>";

  showSection(createSection);
}

storyForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = $("#storyTitle").value.trim();

  if (!title) {
    showToast("Ajoute un titre à ton histoire.", true);
    return;
  }

  const storyData = {
    title,
    recipient: $("#recipientName").value.trim(),
    date: $("#storyDate").value,
    occasion: $("#storyOccasion").value,
    intro: $("#storyIntro").value.trim(),
    letter: $("#letterText").value.trim(),
    signature: $("#letterSignature").value.trim(),
    finalMessage: $("#finalMessage").value.trim(),
    secretCode: $("#secretCode").value,
    secretMessage: $("#secretMessage").value.trim(),
    birthdayDate: $("#birthdayDate").value
  };

  if (editingStoryId) {
    const story = stories.find(
      item => item.id === editingStoryId
    );

    if (story) {
      Object.assign(story, storyData);
    }

    currentStoryId = editingStoryId;
  } else {
    const newStory = {
      id: createId(),
      ...storyData,
      memories: [],
      createdAt: new Date().toISOString()
    };

    stories.push(newStory);
    currentStoryId = newStory.id;
  }

  const saved = await saveStories();

  if (saved) {
    showToast("Ton histoire a bien été enregistrée !");
    renderStories();
    openStory(currentStoryId);
  }
});

/* 9. LECTURE D'UNE HISTOIRE */

function openStory(id) {
  const story = stories.find(item => item.id === id);

  if (!story) {
    showToast("Cette histoire est introuvable.", true);
    return;
  }

  stopCinema();

  currentStoryId = id;
  currentView = "grid";

  $("#readerTitle").textContent = story.title;
  $("#readerOccasion").textContent = story.occasion || "";
  $("#readerRecipient").textContent =
    story.recipient ? "Pour " + story.recipient : "";

  $("#readerIntroText").textContent = story.intro || "";
  $("#readerLetter").textContent = story.letter || "";
  $("#readerSignature").textContent = story.signature || "";
  $("#readerFinalMessage").textContent = story.finalMessage || "";

  $("#envelope").classList.remove("open");
  $("#letterSection").classList.add("hidden");
  $("#finalReveal").classList.add("hidden");
  $("#creditsSection").classList.add("hidden");
  $("#secretReveal").classList.add("hidden");
  $("#secretError").classList.add("hidden");
  $("#secretInput").value = "";

  $("#readerLetter").classList.remove("typing");

  $("#readerCountdown").classList.toggle(
    "hidden",
    !story.birthdayDate
  );

  renderMemories();
  updateCountdown();
  renderStories();

  showSection(readerSection);
}

/* 10. ENVELOPPE ET LETTRE */

function openEnvelope() {
  const envelope = $("#envelope");

  if (envelope.classList.contains("open")) return;

  envelope.classList.add("open");

  setTimeout(() => {
    $("#letterSection").classList.remove("hidden");
    animateLetter();
    launchConfetti();
  }, 850);
}

function animateLetter() {
  const element = $("#readerLetter");
  const story = getCurrentStory();

  if (!story) return;

  const text = story.letter || "Une jolie histoire commence ici.";

  element.textContent = "";
  let index = 0;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (reducedMotion) {
    element.textContent = text;
    return;
  }

  const interval = setInterval(() => {
    element.textContent += text[index];
    index++;

    if (index >= text.length) {
      clearInterval(interval);
    }
  }, 22);
}

/* 11. GESTION DES SOUVENIRS */

function openMemoryModal(memory = null) {
  memoryForm.reset();

  editingMemoryId = memory ? memory.id : null;
  selectedPhoto = memory ? memory.photo || null : null;

  $("#memoryModalTitle").textContent = memory
    ? "Modifier ce souvenir"
    : "Ajouter un souvenir";

  if (memory) {
    $("#memoryTitle").value = memory.title || "";
    $("#memoryDate").value = memory.date || "";
    $("#memoryDescription").value = memory.description || "";
  }

  updatePhotoPreview();
  $("#memoryModal").classList.remove("hidden");
}

function closeMemoryModal() {
  $("#memoryModal").classList.add("hidden");
  memoryForm.reset();
  editingMemoryId = null;
  selectedPhoto = null;
}

function updatePhotoPreview() {
  const preview = $("#photoPreview");

  if (!selectedPhoto) {
    preview.classList.add("hidden");
    $("#photoPreviewImage").removeAttribute("src");
    return;
  }

  $("#photoPreviewImage").src = selectedPhoto;
  preview.classList.remove("hidden");
}

/* Compression des images */

function compressImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Ce fichier n'est pas une image."));
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      reject(new Error("La photo dépasse 25 Mo."));
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();

      image.onload = () => {
        const canvas = document.createElement("canvas");
        const maxSize = 1800;

        let width = image.width;
        let height = image.height;

        const ratio = Math.min(
          1,
          maxSize / Math.max(width, height)
        );

        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        context.drawImage(image, 0, 0, width, height);

        resolve(
          canvas.toDataURL("image/jpeg", 0.82)
        );
      };

      image.onerror = () => reject(
        new Error("Impossible de lire cette image.")
      );

      image.src = reader.result;
    };

    reader.onerror = () => reject(
      new Error("Erreur pendant la lecture de la photo.")
    );

    reader.readAsDataURL(file);
  });
}

$("#memoryPhoto").addEventListener("change", async (event) => {
  const file = event.target.files[0];

  if (!file) return;

  try {
    selectedPhoto = await compressImage(file);
    updatePhotoPreview();
    showToast("Photo ajoutée !");
  } catch (error) {
    selectedPhoto = null;
    updatePhotoPreview();
    showToast(error.message, true);
    event.target.value = "";
  }
});

memoryForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const story = getCurrentStory();

  if (!story) return;

  const title = $("#memoryTitle").value.trim();

  if (!title) {
    showToast("Ajoute un titre à ce souvenir.", true);
    return;
  }

  if (!Array.isArray(story.memories)) {
    story.memories = [];
  }

  const memoryData = {
    title,
    date: $("#memoryDate").value,
    description: $("#memoryDescription").value.trim(),
    photo: selectedPhoto
  };

  if (editingMemoryId) {
    const memory = story.memories.find(
      item => item.id === editingMemoryId
    );

    if (memory) {
      Object.assign(memory, memoryData);
    }
  } else {
    story.memories.push({
      id: createId(),
      ...memoryData
    });
  }

  const saved = await saveStories();

  if (saved) {
    closeMemoryModal();
    renderMemories();
    renderStories();
    showToast("Souvenir enregistré !");
  }
});

/* 12. AFFICHAGE DES SOUVENIRS */

function renderMemories() {
  const story = getCurrentStory();

  if (!story) return;

  const memories = story.memories || [];

  memoriesContainer.className = "memories-grid " + currentView;
  memoriesContainer.innerHTML = "";

  $("#cinemaControls").classList.toggle(
    "hidden",
    currentView !== "cinema" || memories.length === 0
  );

  if (memories.length === 0) {
    memoriesContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <i class="fa-regular fa-image"></i>
        </div>
        <h3>Ton album attend son premier souvenir</h3>
        <p>Ajoute une photo et raconte ce moment.</p>
      </div>
    `;

    return;
  }

  let displayedMemories = memories;

  if (currentView === "cinema") {
    cinemaIndex = Math.min(
      cinemaIndex,
      memories.length - 1
    );

    displayedMemories = [memories[cinemaIndex]];
    $("#cinemaCounter").textContent =
      (cinemaIndex + 1) + " / " + memories.length;
  }

  if (currentView === "timeline") {
    displayedMemories = [...memories].sort((a, b) => {
      return (a.date || "").localeCompare(b.date || "");
    });
  }

  displayedMemories.forEach((memory) => {
    const card = document.createElement("article");
    card.className = "memory-card";

    const imageHTML = memory.photo
      ? `<img src="${memory.photo}" alt="${escapeHTML(memory.title)}" loading="lazy">`
      : `<div class="memory-placeholder">
          <i class="fa-regular fa-image"></i>
        </div>`;

    card.innerHTML = `
      ${imageHTML}
      <div class="memory-card-content">
        <h3>${escapeHTML(memory.title)}</h3>
        <time>${formatDate(memory.date)}</time>
        <p>${escapeHTML(memory.description || "")}</p>
        <div class="memory-card-actions">
          <button data-action="edit">Modifier</button>
          <button data-action="delete">Supprimer</button>
        </div>
      </div>
    `;

    card.querySelector('[data-action="edit"]').addEventListener(
      "click",
      () => openMemoryModal(memory)
    );

    card.querySelector('[data-action="delete"]').addEventListener(
      "click",
      () => deleteMemory(memory.id)
    );

    memoriesContainer.appendChild(card);
  });

  updateViewButtons();
}

function updateViewButtons() {
  document.querySelectorAll(".view-button").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.view === currentView
    );
  });
}

async function deleteMemory(id) {
  const story = getCurrentStory();

  if (!story) return;

  if (!confirm("Supprimer définitivement ce souvenir ?")) {
    return;
  }

  story.memories = story.memories.filter(
    memory => memory.id !== id
  );

  await saveStories();
  renderMemories();
  renderStories();

  showToast("Souvenir supprimé.");
}

/* 13. MODES D'AFFICHAGE */

document.querySelectorAll(".view-button").forEach((button) => {
  button.addEventListener("click", () => {
    stopCinema();
    currentView = button.dataset.view;
    cinemaIndex = 0;
    renderMemories();
  });
});

/* 14. MODE CINÉMA */

function moveCinema(direction) {
  const story = getCurrentStory();

  if (!story || !story.memories.length) return;

  const total = story.memories.length;

  cinemaIndex = (cinemaIndex + direction + total) % total;

  renderMemories();
}

function startCinema() {
  const story = getCurrentStory();

  if (!story || !story.memories.length) {
    showToast("Ajoute d'abord des souvenirs.", true);
    return;
  }

  currentView = "cinema";
  cinemaIndex = 0;
  renderMemories();

  stopCinema();

  cinemaTimer = setInterval(() => {
    moveCinema(1);
  }, 3500);

  $("#cinemaPlayButton").innerHTML =
    '<i class="fa-solid fa-pause"></i> Arrêter le film';
}

function stopCinema() {
  if (cinemaTimer) {
    clearInterval(cinemaTimer);
    cinemaTimer = null;
  }

  const button = $("#cinemaPlayButton");

  if (button) {
    button.innerHTML =
      '<i class="fa-solid fa-play"></i> Lancer le film';
  }
}

$("#cinemaPlayButton").addEventListener("click", () => {
  if (cinemaTimer) {
    stopCinema();
  } else {
    startCinema();
  }
});

/* 15. MESSAGE SECRET */

$("#secretForm").addEventListener("submit", (event) => {
  event.preventDefault();

  const story = getCurrentStory();

  if (!story || !story.secretMessage) {
    showToast("Aucun message secret n'a été configuré.");
    return;
  }

  const enteredCode = $("#secretInput").value;

  if (enteredCode === story.secretCode && story.secretCode) {
    $("#secretError").classList.add("hidden");

    $("#secretReveal").textContent = story.secretMessage;
    $("#secretReveal").classList.remove("hidden");

    launchConfetti();
  } else {
    $("#secretError").textContent = "Ce code n'est pas correct. Réessaie !";
    $("#secretError").classList.remove("hidden");
  }
});

/* 16. SURPRISE FINALE */

$("#showFinalButton").addEventListener("click", () => {
  $("#finalReveal").classList.remove("hidden");
  $("#creditsSection").classList.remove("hidden");

  launchConfetti();

  setTimeout(() => {
    $("#finalReveal").scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }, 100);
});

/* 17. CONFETTIS */

function launchConfetti() {
  const canvas = $("#confettiCanvas");
  const context = canvas.getContext("2d");

  if (!context) return;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (reducedMotion) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const particles = Array.from({ length: 110 }, () => ({
    x: Math.random() * canvas.width,
    y: -Math.random() * canvas.height,
    size: Math.random() * 6 + 3,
    speed: Math.random() * 4 + 2,
    rotation: Math.random() * 360,
    rotationSpeed: Math.random() * 8 - 4,
    color: ["#c9a46b", "#ead9c5", "#8b435d", "#ffffff"][
      Math.floor(Math.random() * 4)
    ]
  }));

  let frame = 0;
  const maxFrames = 180;

  function animate() {
    context.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach((particle) => {
      particle.y += particle.speed;
      particle.rotation += particle.rotationSpeed;

      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.rotation * Math.PI / 180);
      context.fillStyle = particle.color;
      context.fillRect(
        -particle.size / 2,
        -particle.size / 2,
        particle.size,
        particle.size * 1.6
      );
      context.restore();
    });

    frame++;

    if (frame < maxFrames) {
      requestAnimationFrame(animate);
    } else {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  requestAnimationFrame(animate);
}

/* 18. COMPTE À REBOURS */

function updateCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
  }

  const story = getCurrentStory();

  if (!story || !story.birthdayDate) {
    $("#countdownPreview").classList.add("hidden");
    $("#readerCountdown").classList.add("hidden");
    return;
  }

  $("#countdownPreview").classList.remove("hidden");
  $("#readerCountdown").classList.remove("hidden");

  $("#countdownTitle").textContent =
    "Pour " + (story.recipient || story.title);

  $("#readerCountdownTitle").textContent =
    "Pour " + (story.recipient || story.title);

  function tick() {
    const target = new Date(story.birthdayDate).getTime();
    const difference = target - Date.now();

    if (Number.isNaN(target)) return;

    if (difference <= 0) {
      $("#countdownTitle").textContent = "Le grand jour est arrivé !";
      $("#readerCountdownTitle").textContent = "Le grand jour est arrivé !";

      updateCountdownValues("00", "00", "00", "00");
      return;
    }

    const days = Math.floor(difference / 86400000);
    const hours = Math.floor((difference % 86400000) / 3600000);
    const minutes = Math.floor((difference % 3600000) / 60000);
    const seconds = Math.floor((difference % 60000) / 1000);

    const values = [
      String(days).padStart(2, "0"),
      String(hours).padStart(2, "0"),
      String(minutes).padStart(2, "0"),
      String(seconds).padStart(2, "0")
    ];

    updateCountdownValues(...values);
  }

  tick();
  countdownTimer = setInterval(tick, 1000);
}

function updateCountdownValues(days, hours, minutes, seconds) {
  const ids = [
    ["countDays", "readerDays"],
    ["countHours", "readerHours"],
    ["countMinutes", "readerMinutes"],
    ["countSeconds", "readerSeconds"]
  ];

  const values = [days, hours, minutes, seconds];

  ids.forEach((pair, index) => {
    pair.forEach((id) => {
      const element = $("#" + id);

      if (element) {
        element.textContent = values[index];
      }
    });
  });
}

/* 19. LIEN DE PARTAGE */

function createShareLink() {
  const story = getCurrentStory();
  if (!story) {
    showToast("Ouvre d'abord une histoire.", true);
    return;
  }

  if (!/^https?:$/.test(window.location.protocol)) {
    showToast("Publie d'abord le site sur GitHub Pages pour créer un vrai lien.", true);
    return;
  }

  try {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(story))))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    const shareUrl = window.location.origin + window.location.pathname + "#histoire=" + encoded;
    if (shareUrl.length > 1800000) {
      showToast("Cette histoire contient trop de données pour un lien. Réduis la taille des photos.", true);
      return;
    }

    const fallbackCopy = () => window.prompt("Copie ce lien et envoie-le à ton ami :", shareUrl);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(shareUrl)
        .then(() => showToast("Lien copié ! Tu peux l'envoyer à ton ami ♥"))
        .catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  } catch (error) {
    console.error(error);
    showToast("Impossible de créer le lien de partage.", true);
  }
}

/* 19. EXPORT HTML AUTONOME */

function createStandaloneHTML(story) {
  const safeStory = JSON.stringify(story)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");

  const memories = (story.memories || []).map((memory) => `
    <article class="memory">
      ${memory.photo
        ? `<img src="${memory.photo}" alt="${escapeHTML(memory.title)}">`
        : ""}
      <div class="memory-text">
        <h3>${escapeHTML(memory.title)}</h3>
        <small>${escapeHTML(formatDate(memory.date))}</small>
        <p>${escapeHTML(memory.description || "")}</p>
      </div>
    </article>
  `).join("");

  const letter = escapeHTML(story.letter || "").replace(/\n/g, "<br>");
  const finalMessage = escapeHTML(story.finalMessage || "").replace(/\n/g, "<br>");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#481b30">
<title>${escapeHTML(story.title)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#fbf7f1;color:#39232c;font-family:Georgia,serif;line-height:1.7}
.hero{padding:75px 20px;text-align:center;background:linear-gradient(135deg,#481b30,#29101f);color:#fff}
.eyebrow{color:#c9a46b;text-transform:uppercase;letter-spacing:3px;font:11px Arial,sans-serif}
h1,h2,h3{font-weight:400}
h1{font-size:clamp(35px,7vw,65px);margin:15px 0}
h1 em{color:#e8cf9f}
.hero p{color:#ead9c5}
main{width:min(850px,92%);margin:40px auto}
section{margin:55px 0}
.letter{padding:35px;background:#fffaf1;border:1px solid #e9d8bd;border-radius:12px}
.letter-content{line-height:2;color:#5a4044}
.signature{text-align:right;font-size:26px;font-style:italic;color:#481b30}
.memories{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:20px}
.memory{background:white;border-radius:15px;overflow:hidden;box-shadow:0 8px 25px #481b3010}
.memory img{width:100%;height:220px;object-fit:cover}
.memory-text{padding:18px}
.memory h3{color:#481b30;font-size:22px;margin:0}
.memory small{color:#c9a46b}
.memory p{white-space:pre-wrap}
button{border:0;border-radius:30px;padding:12px 22px;background:#c9a46b;color:#2b101e;font-weight:bold;cursor:pointer}
.envelope{text-align:center;padding:35px}
.envelope button{margin-top:15px}
.letter-hidden{display:none}
.letter-content{white-space:pre-wrap;min-height:2em}
.letter-content.typing::after{content:"▋";display:inline-block;margin-left:3px;color:#c9a46b;animation:blink .8s steps(2,start) infinite}
@keyframes blink{to{visibility:hidden}}
.signature{opacity:0;transform:translateY(8px);transition:opacity .7s ease,transform .7s ease}
.signature.visible{opacity:1;transform:translateY(0)}
.secret,.ending{text-align:center;padding:35px;background:#f2e7e2;border-radius:18px}
.secret input{padding:12px;border:1px solid #d9c5b7;border-radius:10px;max-width:180px}
#secretReveal{white-space:pre-wrap;margin-top:20px}
.ending{background:#481b30;color:white}
.ending em{color:#e8cf9f}
footer{text-align:center;color:#927d80;padding:30px;font:12px Arial,sans-serif}
#confetti{position:fixed;inset:0;pointer-events:none}
@media(max-width:500px){.hero{padding:55px 15px}.letter{padding:22px}}
</style>
</head>
<body>
<canvas id="confetti"></canvas>

<header class="hero">
  <p class="eyebrow">${escapeHTML(story.occasion || "Une histoire spéciale")}</p>
  <h1>${escapeHTML(story.title)}</h1>
  <p>${story.recipient ? "Pour " + escapeHTML(story.recipient) : ""}</p>
  <p>${escapeHTML(story.intro || "")}</p>
</header>

<main>
  <section class="envelope">
    <p class="eyebrow">QUELQUES MOTS POUR TOI</p>
    <h2>Une lettre t'attend...</h2>
    <button id="openLetter">Ouvrir mon enveloppe ♥</button>
  </section>

  <section id="letter" class="letter letter-hidden">
    <p class="eyebrow">MA LETTRE POUR TOI</p>
    <div id="letterContent" class="letter-content"></div>
    <p id="letterSignature" class="signature">${escapeHTML(story.signature || "")}</p>
  </section>

  <section>
    <p class="eyebrow">NOS PETITS INSTANTS</p>
    <h2>Nos souvenirs</h2>
    <div class="memories">${memories || "<p>Une histoire qui commence...</p>"}</div>
  </section>

  ${story.secretMessage ? `
  <section class="secret">
    <p class="eyebrow">UN PETIT SECRET</p>
    <h2>Quelque chose pour toi...</h2>
    <input id="secretCode" type="password" placeholder="Ton code secret">
    <button id="revealSecret">Découvrir</button>
    <p id="secretReveal"></p>
  </section>` : ""}

  <section class="ending">
    <p class="eyebrow">ET CE N'EST PAS TOUT...</p>
    <h2>Les plus beaux souvenirs<br><em>restent dans le cœur.</em></h2>
    <p>${finalMessage}</p>
    <button id="finalButton">Une dernière surprise ♥</button>
    <p id="finalReveal" hidden>Merci pour tous ces moments. Et pour tous ceux qui restent à écrire...</p>
  </section>
</main>

<footer>Créé avec amour · Une histoire, mille souvenirs</footer>

<script>
const story = ${safeStory};

let letterTimer = null;
function writeLetter(){
  const target = document.getElementById("letterContent");
  const signature = document.getElementById("letterSignature");
  const fullText = ${JSON.stringify(story.letter || "Une jolie histoire commence ici.")};
  const button = document.getElementById("openLetter");
  if(letterTimer) clearInterval(letterTimer);
  target.textContent = "";
  target.classList.add("typing");
  signature.classList.remove("visible");
  button.disabled = true;
  button.textContent = "La lettre s'ouvre…";
  let index = 0;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduced){
    target.textContent = fullText;
    target.classList.remove("typing");
    signature.classList.add("visible");
    button.disabled = false;
    button.textContent = "Relire la lettre ♥";
    return;
  }
  letterTimer = setInterval(()=>{
    target.textContent += fullText.charAt(index);
    index++;
    if(index >= fullText.length){
      clearInterval(letterTimer);
      letterTimer = null;
      target.classList.remove("typing");
      setTimeout(()=>signature.classList.add("visible"),350);
      button.disabled = false;
      button.textContent = "Relire la lettre ♥";
    }
  }, 28);
}
document.getElementById("openLetter").addEventListener("click",()=>{
  const letter = document.getElementById("letter");
  letter.classList.remove("letter-hidden");
  letter.scrollIntoView({behavior:"smooth",block:"start"});
  writeLetter();
  confetti();
});

${story.secretMessage ? `
document.getElementById("revealSecret").addEventListener("click",()=>{
  const code=document.getElementById("secretCode").value;
  document.getElementById("secretReveal").textContent =
    code===story.secretCode && story.secretCode
      ? story.secretMessage
      : "Ce code n'est pas correct. Réessaie !";
});` : ""}

document.getElementById("finalButton").addEventListener("click",()=>{
  document.getElementById("finalReveal").hidden=false;
  confetti();
});

function confetti(){
  const canvas=document.getElementById("confetti");
  const ctx=canvas.getContext("2d");
  canvas.width=innerWidth;
  canvas.height=innerHeight;
  const pieces=Array.from({length:90},()=>({
    x:Math.random()*canvas.width,
    y:-Math.random()*canvas.height,
    speed:2+Math.random()*4,
    size:3+Math.random()*5,
    color:["#c9a46b","#ead9c5","#8b435d","#fff"][Math.floor(Math.random()*4)]
  }));
  let frame=0;
  function draw(){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    pieces.forEach(p=>{
      p.y+=p.speed;
      ctx.fillStyle=p.color;
      ctx.fillRect(p.x,p.y,p.size,p.size*1.5);
    });
    frame++;
    if(frame<160) requestAnimationFrame(draw);
    else ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  draw();
}
<\/script>
</body>
</html>`;
}

function exportHTML() {
  const story = getCurrentStory();

  if (!story) {
    showToast("Ouvre d'abord une histoire.", true);
    return;
  }

  try {
    const html = createStandaloneHTML(story);
    const blob = new Blob([html], {
      type: "text/html;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const filename = (story.title || "mon-histoire")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9-_]/g, "-")
      .toLowerCase();

    link.href = url;
    link.download = filename + ".html";

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 3000);

    showToast("Ton fichier HTML est prêt à être partagé !");
  } catch (error) {
    console.error(error);
    showToast("Impossible de préparer le fichier HTML.", true);
  }
}

/* 20. EXPORT JSON */

function exportJSON() {
  const blob = new Blob(
    [JSON.stringify(stories, null, 2)],
    { type: "application/json;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "sauvegarde-mes-histoires.json";

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 3000);

  showToast("Sauvegarde JSON téléchargée !");
}

/* 21. SUPPRESSION D'UNE HISTOIRE */

async function deleteCurrentStory() {
  const story = getCurrentStory();

  if (!story) return;

  if (!confirm(
    "Veux-tu vraiment supprimer cette histoire et tous ses souvenirs ?"
  )) {
    return;
  }

  stories = stories.filter(
    item => item.id !== currentStoryId
  );

  currentStoryId = null;

  await saveStories();

  showToast("Histoire supprimée.");
  goHome();
}

/* 22. ÉVÉNEMENTS DES BOUTONS */

$("#homeButton").addEventListener("click", (event) => {
  event.preventDefault();
  goHome();
});

$("#navStories").addEventListener("click", goHome);
$("#navCreate").addEventListener("click", () => openStoryForm());

$("#createStoryButton").addEventListener(
  "click",
  () => openStoryForm()
);

$("#emptyCreateButton")?.addEventListener(
  "click",
  () => openStoryForm()
);

$("#backHomeButton").addEventListener("click", goHome);
$("#cancelStoryButton").addEventListener("click", goHome);
$("#readerBackButton").addEventListener("click", goHome);

$("#addMemoryButton").addEventListener(
  "click",
  () => openMemoryModal()
);

$("#closeMemoryModal").addEventListener(
  "click",
  closeMemoryModal
);

$("#cancelMemoryButton").addEventListener(
  "click",
  closeMemoryModal
);

$("#envelope").addEventListener("click", openEnvelope);
$("#openEnvelopeButton").addEventListener("click", openEnvelope);

$("#editStoryButton").addEventListener("click", () => {
  const story = getCurrentStory();
  if (story) openStoryForm(story);
});

$("#deleteStoryButton").addEventListener(
  "click",
  deleteCurrentStory
);

$("#exportHtmlButton").addEventListener(
  "click",
  createShareLink
);

$("#exportJsonButton").addEventListener(
  "click",
  exportJSON
);

$("#cinemaPrevious").addEventListener(
  "click",
  () => moveCinema(-1)
);

$("#cinemaNext").addEventListener(
  "click",
  () => moveCinema(1)
);

/* Fermer la fenêtre en cliquant à l'extérieur */

$("#memoryModal").addEventListener("click", (event) => {
  if (event.target.dataset.close === "memory") {
    closeMemoryModal();
  }
});

/* 23. INITIALISATION */

async function initializeApp() {
  const sharedMatch = window.location.hash.match(/^#histoire=([A-Za-z0-9_-]+)$/);
  if (sharedMatch) {
    try {
      const base64 = sharedMatch[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
      const sharedStory = JSON.parse(decodeURIComponent(escape(atob(padded))));
      if (!sharedStory || !sharedStory.id || !sharedStory.title) throw new Error("Histoire invalide");
      stories = [sharedStory];
      currentStoryId = sharedStory.id;
      document.body.classList.add("shared-view");
      renderStories();
      openStory(sharedStory.id);
      return;
    } catch (error) {
      console.error("Lien de partage invalide :", error);
      showToast("Ce lien d'histoire est invalide ou incomplet.", true);
    }
  }

  database = await openDatabase();

  await loadStories();

  renderStories();

  showSection(homeSection);

  console.log(
    "Une histoire, mille souvenirs est prêt !"
  );
}

initializeApp();
