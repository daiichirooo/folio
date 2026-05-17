const majorColors = {
  "Architectural Design": { color: "#c8a96e", bg: "#1e1710" },
  "Communication Design": { color: "#ff6a2a", bg: "#251108" },
  "Design and Technology": { color: "#5ef2ff", bg: "#071b1d" },
  "Design History & Practice": { color: "#d9cf8a", bg: "#1b190e" },
  "Fashion Design": { color: "#ff56d6", bg: "#24081d" },
  "Fine Arts": { color: "#9cff57", bg: "#101f0a" },
  "Illustration": { color: "#fff000", bg: "#242005" },
  "Integrated Design": { color: "#76d9ff", bg: "#071826" },
  "Interior Design": { color: "#ff8b45", bg: "#241006" },
  "Management, Leadership, and Entrepreneurship": { color: "#f7f4ec", bg: "#171717" },
  "Photography": { color: "#f7f4ec", bg: "#151515" },
  "Product Design": { color: "#b9ff6b", bg: "#14210c" },
  "Strategic Design & Management": { color: "#b678ff", bg: "#160b23" },
  "Associate's Degrees in Design and Fashion": { color: "#ffb24a", bg: "#241608" },
};

const majors = Object.keys(majorColors);

function getMajorColor(major) {
  return majorColors[major] || { color: "#f7f4ec", bg: "#151515" };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function jsString(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, " ");
}

function svgData(svg) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function getInitialTheme() {
  try {
    return localStorage.getItem("folio-theme") === "light" ? "light" : "dark";
  } catch (_) {
    return "dark";
  }
}

function getStoredToken() {
  try {
    return localStorage.getItem("folio-session-token") || "";
  } catch (_) {
    return "";
  }
}

function storeToken(token) {
  try {
    if (token) localStorage.setItem("folio-session-token", token);
    else localStorage.removeItem("folio-session-token");
  } catch (_) {}
}

const ROUTE_STORAGE_KEY = "folio-route-state";

function storedRoute() {
  try {
    return JSON.parse(localStorage.getItem(ROUTE_STORAGE_KEY) || "null");
  } catch (_) {
    return null;
  }
}

function persistRoute() {
  try {
    localStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify({
      page: state.currentPage,
      selectedMajor: state.selectedMajor,
      selectedArtist: state.selectedArtist,
      selectedArtworkId: state.selectedArtwork?.id || null,
      editingArtworkId: state.editingArtworkId || null,
    }));
  } catch (_) {}
}

function apiBaseCandidates() {
  if (state.apiBase) return [state.apiBase];
  const sqliteServer = "http://127.0.0.1:4175";
  if (window.location.protocol === "file:") return [sqliteServer];
  const currentOrigin = window.location.origin;
  return currentOrigin === sqliteServer ? [""] : [sqliteServer, ""];
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  if (state.authToken) headers.Authorization = `Bearer ${state.authToken}`;
  let lastError = null;
  for (const base of apiBaseCandidates()) {
    try {
      const response = await fetch(`${base}${path}`, { ...options, headers });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 404 && !state.apiBase) {
          lastError = new Error(payload.error || "API route not found.");
          continue;
        }
        throw new Error(payload.error || "Request failed.");
      }
      state.apiBase = base;
      return payload;
    } catch (err) {
      lastError = err;
      if (state.apiBase) break;
    }
  }
  throw lastError || new Error("SQLite server is not connected.");
}

function applyServerState(payload) {
  if (!payload) return;
  if (Array.isArray(payload.users)) state.users = payload.users;
  if (Array.isArray(payload.artworks)) state.artworks = payload.artworks;
  if ("currentUser" in payload) state.currentUser = payload.currentUser;
  if (Array.isArray(payload.likedArtworks)) state.likedArtworks = new Set(payload.likedArtworks.map(String));
  if (payload.token) {
    state.authToken = payload.token;
    storeToken(payload.token);
  }
  if (state.selectedArtwork) {
    const freshArtwork = state.artworks.find((artwork) => artwork.id === state.selectedArtwork.id);
    if (freshArtwork) state.selectedArtwork = freshArtwork;
    else state.selectedArtwork = null;
  }
}

async function hydrateFromApi() {
  try {
    let payload = await apiRequest("/api/state");
    state.apiReady = true;
    if (!payload.artworks?.length) {
      payload = await apiRequest("/api/bootstrap", {
        method: "POST",
        body: JSON.stringify({ users: state.users, artworks: state.artworks }),
      });
    }
    applyServerState(payload);
  } catch (err) {
    state.apiReady = false;
    console.warn("FOLIO is running without SQLite persistence:", err.message);
  }
}

async function requireApi(errorTarget = null) {
  if (!state.apiReady) await hydrateFromApi();
  if (state.apiReady) return true;
  const message = "SQLite server is not connected. Start server.mjs and open http://127.0.0.1:4175/ for saved accounts and projects.";
  if (errorTarget) errorTarget.textContent = message;
  else alert(message);
  return false;
}

function posterArt({ title, artist, major, bg, fg, accent, mode }) {
  const safeTitle = escapeHtml(title).toUpperCase();
  const safeArtist = escapeHtml(artist).toUpperCase();
  const safeMajor = escapeHtml(major).toUpperCase();
  const patterns = {
    cylinder: `
      <g transform="translate(50 36)">
        ${Array.from({ length: 16 }, (_, i) => `<ellipse cx="${155 + i * 3}" cy="${110 + i * 1.2}" rx="118" ry="54" fill="none" stroke="${fg}" stroke-width="2" opacity="${0.95 - i * 0.035}"/>`).join("")}
        <text x="38" y="116" fill="${accent}" font-size="34" font-weight="800">${safeTitle.slice(0, 12)}</text>
        <text x="34" y="164" fill="${accent}" font-size="34" font-weight="800">${safeTitle.slice(12, 24) || "FOLIO"}</text>
      </g>`,
    rays: `
      <g stroke="${fg}" stroke-width="2" opacity="0.55">
        ${Array.from({ length: 42 }, (_, i) => {
          const a = (i / 42) * Math.PI * 2;
          const x1 = 240 + Math.cos(a) * 24;
          const y1 = 160 + Math.sin(a) * 18;
          const x2 = 240 + Math.cos(a) * (180 + (i % 5) * 24);
          const y2 = 160 + Math.sin(a) * (134 + (i % 4) * 18);
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
        }).join("")}
      </g>
      <text x="45" y="108" fill="${fg}" font-size="31" font-weight="800">${safeTitle.slice(0, 19)}</text>`,
    flower: `
      <g transform="translate(240 142)">
        ${Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return `<ellipse cx="${Math.cos(a) * 74}" cy="${Math.sin(a) * 42}" rx="86" ry="58" fill="${accent}" stroke="${fg}" stroke-width="3" transform="rotate(${i * 60})"/>`;
        }).join("")}
        <circle r="52" fill="${fg}" stroke="${accent}" stroke-width="4"/>
      </g>
      <g transform="translate(72 216)">
        <rect width="328" height="136" rx="0" fill="${accent}" stroke="${fg}" stroke-width="4"/>
        <text x="20" y="48" fill="${fg}" font-size="25" font-weight="800">${safeTitle.slice(0, 22)}</text>
        <text x="20" y="86" fill="${fg}" font-size="25" font-weight="800">${safeMajor.slice(0, 21)}</text>
      </g>`,
    blocks: `
      <g transform="translate(72 50)" fill="none" stroke="${fg}" stroke-width="4">
        ${Array.from({ length: 9 }, (_, i) => `<rect x="${(i % 3) * 108}" y="${Math.floor(i / 3) * 76}" width="92" height="60" fill="${i % 2 ? accent : "none"}"/>`).join("")}
      </g>
      <text x="52" y="330" fill="${fg}" font-size="34" font-weight="800">${safeTitle.slice(0, 18)}</text>`,
  };

  return svgData(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
      <rect width="480" height="360" fill="${bg}"/>
      <rect x="18" y="18" width="444" height="324" fill="none" stroke="${fg}" stroke-width="2" opacity="0.55"/>
      ${patterns[mode] || patterns.cylinder}
      <g font-family="Arial, Helvetica, sans-serif" font-weight="800">
        <text x="28" y="332" fill="${fg}" font-size="14" letter-spacing="2">${safeArtist}</text>
        <text x="342" y="332" fill="${fg}" font-size="14" letter-spacing="2">${safeMajor.slice(0, 10)}</text>
      </g>
    </svg>
  `);
}

const sampleArtworks = [
  { id: "1", userId: "1", artistName: "Alex Chen", title: "Urban Fragments", price: 250, description: "An exploration of urban architecture through abstract photography. The work turns overlooked city infrastructure into a set of graphic signals, shadows, and spatial echoes.", classYear: "2025", major: "Photography", email: "achen@newschool.edu", instagram: "@alexchen.photo", likes: 14, comments: [{ author: "demouser", text: "The shadow rhythm feels like a score." }], tags: ["FORM", "STRUCTURE", "LIGHT", "SHADOW"], mode: "cylinder" },
  { id: "2", userId: "2", artistName: "Maria Santos", title: "Digital Dreams", price: 180, description: "A digital art series about the intersection of technology and human emotion, built from layered glitches, soft interfaces, and anxious color.", classYear: "2024", major: "Design and Technology", email: "msantos@newschool.edu", instagram: "@mariasantos.art", likes: 8, comments: [], tags: ["DIGITAL", "EMOTION", "FUTURE"], mode: "rays" },
  { id: "3", userId: "3", artistName: "James Wilson", title: "Textile Memories", price: 450, description: "Handwoven textiles inspired by family heritage and cultural traditions. The piece treats fabric as an archive of touch, migration, and repetition.", classYear: "2025", major: "Fashion Design", email: "jwilson@newschool.edu", instagram: "@jameswilson.textile", likes: 22, comments: [], tags: ["HERITAGE", "TEXTURE", "MEMORY", "CRAFT"], mode: "flower" },
  { id: "4", userId: "4", artistName: "Sofia Kim", title: "Space Between", price: 320, description: "Interior design concepts that use negative space as a primary material. The installation treats room edges as active visual surfaces.", classYear: "2024", major: "Interior Design", email: "skim@newschool.edu", instagram: "@sofiakim.interiors", likes: 11, comments: [], tags: ["MINIMAL", "SPACE", "LIGHT"], mode: "blocks" },
  { id: "5", userId: "5", artistName: "David Park", title: "Communication Breakdown", price: 150, description: "A graphic series about how digital communication shapes modern relationships, with fragments of interface language pulled into poster form.", classYear: "2026", major: "Communication Design", email: "dpark@newschool.edu", instagram: "@davidpark.design", likes: 19, comments: [], tags: ["CONNECT", "DISCONNECT", "SIGNAL"], mode: "rays" },
  { id: "6", userId: "6", artistName: "Emma Liu", title: "Sustainable Futures", price: 280, description: "Product design concepts focused on sustainability and circular economy principles. Objects are treated as systems rather than endpoints.", classYear: "2025", major: "Product Design", email: "eliu@newschool.edu", instagram: "@emmaliu.product", likes: 7, comments: [], tags: ["SUSTAIN", "FUTURE", "DESIGN"], mode: "cylinder" },
  { id: "7", userId: "7", artistName: "Michael Torres", title: "Architectural Visions", price: 500, description: "Conceptual architectural designs reimagining urban living as a shared visual field of thresholds, screens, and collective interiors.", classYear: "2024", major: "Architectural Design", email: "mtorres@newschool.edu", instagram: "@michaeltorres.arch", likes: 33, comments: [], tags: ["BUILD", "VISION", "SPACE", "URBAN"], mode: "blocks" },
  { id: "8", userId: "8", artistName: "Sarah Johnson", title: "Abstract Emotions", price: 380, description: "Oil paintings exploring the visual language of human emotions through unstable color fields and repeated marks.", classYear: "2025", major: "Fine Arts", email: "sjohnson@newschool.edu", instagram: "@sarahjohnson.art", likes: 25, comments: [], tags: ["FEEL", "EXPRESS", "COLOR"], mode: "flower" },
  { id: "9", userId: "9", artistName: "Nina Patel", title: "Woven Stories", price: 420, description: "Cultural narratives translated through contemporary illustration techniques, with figures, pattern, and text folded into one surface.", classYear: "2026", major: "Illustration", email: "npatel@newschool.edu", instagram: "@ninapatel.illust", likes: 17, comments: [], tags: ["STORY", "WEAVE", "CULTURE"], mode: "flower" },
  { id: "10", userId: "10", artistName: "Jordan Lee", title: "Integrated Systems", price: 290, description: "A multidisciplinary project combining physical and digital design elements into a responsive modular installation.", classYear: "2025", major: "Integrated Design", email: "jlee@newschool.edu", instagram: "@jordanlee.design", likes: 9, comments: [], tags: ["INTEGRATE", "SYSTEM", "FLOW"], mode: "cylinder" },
].map((artwork, index) => {
  const c = getMajorColor(artwork.major);
  const accents = ["#fff000", "#ff56d6", "#5ef2ff", "#ff6a2a", "#9cff57", "#b678ff"];
  const cardShapes = ["landscape", "poster", "portrait", "square", "wide", "portrait", "landscape", "poster", "square", "wide"];
  const mainVisual = posterArt({
    title: artwork.title,
    artist: artwork.artistName,
    major: artwork.major,
    bg: c.color,
    fg: index % 3 === 0 ? "#050505" : "#f7f4ec",
    accent: accents[index % accents.length],
    mode: artwork.mode,
  });
  const subVisuals = [0, 1, 2].map((n) => ({
    image: posterArt({
      title: `${artwork.tags[n % artwork.tags.length]} Study`,
      artist: artwork.artistName,
      major: artwork.major,
      bg: n % 2 ? "#f7f4ec" : c.bg,
      fg: n % 2 ? "#050505" : c.color,
      accent: accents[(index + n + 2) % accents.length],
      mode: ["rays", "blocks", "cylinder"][n],
    }),
    description: `${artwork.tags[n % artwork.tags.length]} process study`,
  }));
  return { ...artwork, mainVisual, subVisuals, someTexts: artwork.tags, cardShape: cardShapes[index % cardShapes.length] };
});

const state = {
  currentPage: "landing",
  previousPage: null,
  theme: getInitialTheme(),
  apiReady: false,
  apiBase: "",
  authToken: getStoredToken(),
  currentUser: null,
  users: [
    { id: "1", fullName: "Alex Chen", email: "achen@newschool.edu", password: "password123", classYear: "2025", major: "Photography", instagram: "@alexchen.photo" },
  ],
  artworks: [...sampleArtworks],
  selectedMajor: null,
  selectedArtist: null,
  selectedArtwork: null,
  likedArtworks: new Set(),
  commentsOpen: false,
  orbitRotation: 0,
  profileRotation: 0,
  postMainVisual: "",
  postMainShape: "",
  postSubVisuals: [],
  postTags: [],
  postNoPrice: false,
  editingArtworkId: null,
};

let cleanupScene = null;
let orbitFrame = null;
let profileFrame = null;

function stopLoops() {
  if (cleanupScene) cleanupScene();
  cleanupScene = null;
  if (orbitFrame) cancelAnimationFrame(orbitFrame);
  if (profileFrame) cancelAnimationFrame(profileFrame);
  orbitFrame = null;
  profileFrame = null;
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("folio-theme", state.theme);
  } catch (_) {}
  applyTheme();
  render();
}

applyTheme();

function navigateTo(page, data = {}) {
  state.previousPage = state.currentPage;
  state.currentPage = page;
  if (data.major !== undefined) state.selectedMajor = data.major;
  if (data.artist !== undefined) state.selectedArtist = data.artist;
  if (data.artwork !== undefined) state.selectedArtwork = data.artwork;
  if (page === "post" && data.editingArtworkId !== undefined) state.editingArtworkId = data.editingArtworkId;
  if (page !== "post") state.editingArtworkId = null;
  state.commentsOpen = false;
  render();
  persistRoute();
}

function restoreRouteAfterHydrate() {
  const route = storedRoute();
  if (!route?.page) return;

  state.currentPage = route.page;
  state.selectedMajor = route.selectedMajor || null;
  state.selectedArtist = route.selectedArtist || null;
  state.editingArtworkId = route.editingArtworkId || null;
  state.selectedArtwork = route.selectedArtworkId
    ? state.artworks.find((artwork) => artwork.id === route.selectedArtworkId) || null
    : null;

  if (state.currentPage === "artpiece" && !state.selectedArtwork) state.currentPage = "main";
  if (state.currentPage === "major" && !state.selectedMajor) state.currentPage = "main";
  if (state.currentPage === "artist" && !state.selectedArtist) state.currentPage = "main";
  if (["mypage", "post"].includes(state.currentPage) && !state.currentUser) state.currentPage = "login";
  if (state.currentPage === "post" && state.editingArtworkId && !state.artworks.some((artwork) => artwork.id === state.editingArtworkId)) {
    state.currentPage = "mypage";
    state.editingArtworkId = null;
  }
}

function goBack(defaultPage = "main") {
  navigateTo(state.previousPage || defaultPage);
}

function openArtwork(id) {
  const artwork = state.artworks.find((item) => item.id === id);
  if (artwork) navigateTo("artpiece", { artwork });
}

function openMajor(name) {
  navigateTo("major", { major: name });
}

function openArtist(name) {
  navigateTo("artist", { artist: name });
}

function openMyPage() {
  if (state.currentUser) navigateTo("mypage");
  else navigateTo("login");
}

function userOwnsArtwork(artwork) {
  return Boolean(state.currentUser && artwork && String(state.currentUser.id) === String(artwork.userId));
}

function resetPostState() {
  state.postMainVisual = "";
  state.postMainShape = "";
  state.postSubVisuals = [];
  state.postTags = [];
  state.postNoPrice = false;
}

function beginNewPost() {
  resetPostState();
  state.editingArtworkId = null;
  navigateTo("post");
}

function beginEditArtwork(id) {
  const artwork = state.artworks.find((item) => item.id === id);
  if (!userOwnsArtwork(artwork)) return;
  state.postMainVisual = artwork.mainVisual;
  state.postMainShape = artwork.cardShape || cardShapeFor(artwork);
  state.postSubVisuals = (artwork.subVisuals || []).map((item) => ({ ...item }));
  state.postTags = [...(artwork.someTexts?.length ? artwork.someTexts : ["FIELD NOTES", "MATERIAL MEMORY", "OPEN PROCESS"])];
  state.postNoPrice = artwork.price === null || artwork.price === undefined || artwork.price === "";
  navigateTo("post", { editingArtworkId: id });
}

function cancelPostForm() {
  const editing = state.editingArtworkId ? state.artworks.find((item) => item.id === state.editingArtworkId) : null;
  resetPostState();
  if (editing) navigateTo("artpiece", { artwork: editing });
  else navigateTo("mypage");
}

function logo() {
  return `
    <button class="brand-lockup" onclick="navigateTo('main')" aria-label="FOLIO home">
      <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
      <span class="brand-text">FOLIO</span>
    </button>`;
}

function topbar({ title = "", showAuth = true, back = null } = {}) {
  const auth = state.currentUser
    ? `<button class="btn" onclick="openMyPage()">${escapeHtml(state.currentUser.fullName)}</button>`
    : `<button class="btn" onclick="navigateTo('login')">Login</button><button class="btn primary" onclick="navigateTo('signup')">Sign Up</button>`;
  const nextTheme = state.theme === "dark" ? "Light" : "Dark";
  return `
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
        ${logo()}
        ${title ? `<span class="eyebrow">${escapeHtml(title)}</span>` : ""}
      </div>
      <nav class="nav-actions">
        ${back ? `<button class="btn" onclick="${back}">Back</button>` : ""}
        <button class="btn" onclick="navigateTo('main')">Explore</button>
        <button class="btn theme-toggle" onclick="toggleTheme()" aria-label="Switch to ${nextTheme} mode">${nextTheme}</button>
        ${showAuth ? auth : ""}
      </nav>
    </header>`;
}

function renderTypeCylinder(words, className = "", color = "var(--yellow)") {
  const repeated = Array.from({ length: className.includes("small") ? 12 : 15 }, (_, i) => words[i % words.length]);
  return `<div class="type-cylinder ${className}" style="--cyl-color:${color};">${repeated.map((word, i) => `<span style="--i:${i};">${escapeHtml(word)}</span>`).join("")}</div>`;
}

function ticker() {
  const items = ["Parsons", "Student Works", "3D Posters", "Open Studio", "Design Marketplace", "Critique Ready", "FOLIO"];
  const row = [...items, ...items, ...items, ...items].map((item) => `<span>${item}</span>`).join("");
  return `<div class="ticker"><div class="ticker-track">${row}</div></div>`;
}

function sceneCanvas() {
  return `<canvas class="space-canvas" data-scene="true"></canvas><div class="noise-layer"></div>`;
}

function renderLandingCore({ className = "", interactive = true } = {}) {
  const featured = state.artworks.slice(0, 3);
  const coreClass = ["landing-core", className].filter(Boolean).join(" ");
  return `
        <div class="${coreClass}">
          ${renderTypeCylinder(["comment", "listen", "assemble", "studio", "archive"], "", "var(--paper)")}
          ${renderTypeCylinder(["folio", "works", "design"], "small", "var(--pink)")}
          ${featured.map((artwork, i) => `
            <figure class="poster-plate ${["one", "two", "three"][i]}" ${interactive ? `onclick="openArtwork('${artwork.id}')"` : ""}>
              <img src="${artwork.mainVisual}" alt="${escapeHtml(artwork.title)}">
              <figcaption>${escapeHtml(artwork.artistName)} / ${escapeHtml(artwork.title)}</figcaption>
            </figure>`).join("")}
          <div class="hero-copy">
            <div class="eyebrow">Parsons School of Design | New York</div>
            <h1 class="hero-title">FOLIO <span class="serif">student works</span></h1>
            <div class="hero-actions">
              <button class="btn primary" ${interactive ? `onclick="navigateTo('login')"` : `type="button" tabindex="-1"`}>Enter Platform</button>
              <button class="btn" ${interactive ? `onclick="navigateTo('signup')"` : `type="button" tabindex="-1"`}>Create Account</button>
            </div>
          </div>
        </div>
  `;
}

function renderLandingPage() {
  return `
    <main class="view" data-view="landing">
      ${sceneCanvas()}
      ${topbar({ showAuth: true })}
      <section class="landing-center">
        ${renderLandingCore()}
      </section>
      ${ticker()}
    </main>`;
}

function renderAuthPage(type) {
  const isLogin = type === "login";
  return `
    <main class="view" data-view="${type}">
      ${sceneCanvas()}
      ${topbar({ showAuth: false, back: "navigateTo('landing')" })}
      <section class="auth-layout">
        <form class="auth-panel" onsubmit="${isLogin ? "handleLogin(event)" : "handleSignup(event)"}">
          <div class="eyebrow">Parsons Student Platform</div>
          <h1>${isLogin ? "Welcome Back" : "Join FOLIO"}</h1>
          ${isLogin ? `
            <div class="field">
              <label class="label" for="login-email">Email or Full Name</label>
              <input class="input" id="login-email" autocomplete="off" required placeholder="achen@newschool.edu">
            </div>
            <div class="field">
              <label class="label" for="login-password">Password</label>
              <input class="input" id="login-password" type="password" required placeholder="password123">
            </div>
            <p class="error-text" id="login-error"></p>
            <div class="form-actions">
              <button class="btn primary" type="submit">Login</button>
              <button class="btn text" type="button" onclick="navigateTo('signup')">Need an account?</button>
            </div>` : `
            <div class="field">
              <label class="label" for="signup-full-name">Full Name</label>
              <input class="input" id="signup-full-name" autocomplete="name" required placeholder="Your Name">
            </div>
            <div class="field">
              <label class="label" for="signup-email">Parsons Email</label>
              <input class="input" id="signup-email" type="email" required placeholder="you@newschool.edu">
            </div>
            <div class="field">
              <label class="label" for="signup-major">Major</label>
              <select class="select" id="signup-major" required>
                <option value="">Select Major</option>
                ${majors.map((major) => `<option value="${escapeHtml(major)}">${escapeHtml(major)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label class="label" for="signup-class-year">Class Year</label>
              <input class="input" id="signup-class-year" type="number" min="2020" max="2040" step="1" required placeholder="2026">
            </div>
            <div class="field">
              <label class="label" for="signup-password">Password</label>
              <input class="input" id="signup-password" type="password" required placeholder="8+ characters">
            </div>
            <p class="error-text" id="signup-error"></p>
            <div class="form-actions">
              <button class="btn primary" type="submit">Create Account</button>
              <button class="btn text" type="button" onclick="navigateTo('login')">Already joined?</button>
            </div>`}
        </form>
      </section>
    </main>`;
}

function renderMajorRail(active = "") {
  return `
    <div class="major-rail" aria-label="Majors">
      ${majors.map((major) => {
        const c = getMajorColor(major);
        const label = active === major ? `${major} / active` : major;
        return `<button class="major-pill" style="--major-color:${c.color};" onclick="openMajor('${jsString(major)}')">${escapeHtml(label)}</button>`;
      }).join("")}
    </div>`;
}

function filteredArtworks() {
  if (state.currentPage === "major" && state.selectedMajor) {
    return state.artworks.filter((artwork) => artwork.major === state.selectedMajor);
  }
  if (state.currentPage === "artist" && state.selectedArtist) {
    return state.artworks.filter((artwork) => artwork.artistName === state.selectedArtist);
  }
  return state.artworks;
}

function hashString(value) {
  return String(value).split("").reduce((hash, char) => {
    return ((hash << 5) - hash + char.charCodeAt(0)) >>> 0;
  }, 2166136261);
}

function seededShuffle(items, seedText) {
  let seed = hashString(seedText);
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const MAIN_ORBIT_WORK_SLOTS = 24;
const MAIN_ORBIT_MAJOR_SLOTS = 8;

function orbitItemsFor(artworks) {
  const seed = `${state.currentPage}-${state.selectedMajor || ""}-${state.selectedArtist || ""}-${artworks.map((artwork) => artwork.id).join("-")}`;
  const visibleArtworks = state.currentPage === "main"
    ? seededShuffle(artworks, `${seed}-works`).slice(0, Math.min(artworks.length, MAIN_ORBIT_WORK_SLOTS))
    : artworks;
  const visibleMajors = state.currentPage === "main"
    ? seededShuffle(majors, `${seed}-majors`).slice(0, MAIN_ORBIT_MAJOR_SLOTS)
    : majors;
  const artworkItems = visibleArtworks.map((artwork) => ({ type: "artwork", artwork }));
  const majorItems = visibleMajors.map((major) => ({ type: "major", major }));
  return seededShuffle([...artworkItems, ...majorItems], seed);
}

function cardShapeFor(artwork) {
  return ["portrait", "landscape", "square", "poster", "wide"].includes(artwork.cardShape)
    ? artwork.cardShape
    : "landscape";
}

function artworkHasPrice(artwork) {
  return artwork?.price !== null && artwork?.price !== undefined && artwork?.price !== "";
}

function artworkPriceLabel(artwork) {
  return artworkHasPrice(artwork) ? `$${escapeHtml(artwork.price)}` : "Portfolio";
}

function renderOrbitCore() {
  if (state.currentPage === "main") {
    return `
    <div class="orbit-core orbit-core-landing" aria-hidden="true">
      <div class="orbit-core-camera">
        <div class="landing-core orbit-landing-core orbit-rings-core">
          ${renderTypeCylinder(["comment", "listen", "assemble", "studio", "archive"], "", "var(--paper)")}
          ${renderTypeCylinder(["folio", "works", "design"], "small", "var(--pink)")}
        </div>
      </div>
    </div>`;
  }

  const words = ["folio", "studio", "major", "works", "parsons", "archive", "crit"];
  const rays = Array.from({ length: 56 }, (_, i) => `<span style="--i:${i};"></span>`).join("");
  const type = Array.from({ length: 18 }, (_, i) => `<span style="--i:${i};">${escapeHtml(words[i % words.length])}</span>`).join("");
  return `
    <div class="orbit-core" aria-hidden="true">
      <div class="orbit-core-plane">
        <div class="orbit-core-rays">${rays}</div>
        <div class="orbit-core-type">${type}</div>
      </div>
    </div>`;
}

function renderWorkCardContent(artwork) {
  return `
    <div class="work-card-visual">
      <img class="work-card-img" src="${artwork.mainVisual}" alt="${escapeHtml(artwork.title)}">
    </div>
    <div class="work-card-body">
      <div class="work-card-kicker">
        <span>${escapeHtml(artwork.major)}</span>
        <span>${escapeHtml(artwork.classYear)}</span>
      </div>
      <h3>${escapeHtml(artwork.title)}</h3>
      <p>${escapeHtml(artwork.artistName)}</p>
      <span class="work-card-price">${artworkPriceLabel(artwork)} / ${escapeHtml(artwork.likes)} likes</span>
    </div>`;
}

function renderOrbit(artworks) {
  const items = orbitItemsFor(artworks);
  const count = Math.max(items.length, 1);
  const columns = Math.ceil(count / 3);
  const compactRadius = count > 18 ? "620px" : "520px";
  const workRadius = ["main", "major"].includes(state.currentPage) ? "940px" : compactRadius;
  const majorRadius = state.currentPage === "main" ? "940px" : compactRadius;
  const layerOffsets = state.currentPage === "main" ? [-90, 14, 118] : [-128, 26, 180];
  const layerAngleSpread = state.currentPage === "main" ? 16 : 10;
  return `
    <section class="orbit-stage" id="orbit-stage" aria-label="Artwork orbit">
      <div class="orbit-inner" id="orbit-inner" style="--orbit-rotation:${state.orbitRotation}deg;">
        ${renderOrbitCore()}
        ${items.map((item, index) => {
          const layer = index % 3;
          const column = Math.floor(index / 3);
          const angle = (360 / columns) * column + layer * layerAngleSpread;
          const faceAngle = -(angle + state.orbitRotation);
          const y = layerOffsets[layer];

          if (item.type === "major") {
            const c = getMajorColor(item.major);
            return `
              <article class="orbit-card major-card" role="button" tabindex="0" data-angle="${angle}" data-major-name="${escapeHtml(item.major)}" style="--angle:${angle}deg;--face-angle:${faceAngle}deg;--radius:${majorRadius};--orbit-y:${y}px;--major-color:${c.color};--major-bg:${c.bg};" onclick="openMajor('${jsString(item.major)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openMajor('${jsString(item.major)}')}">
                <h3>${escapeHtml(item.major)}</h3>
                <span>Major Portal</span>
              </article>`;
          }

          const artwork = item.artwork;
          const c = getMajorColor(artwork.major);
          const shape = cardShapeFor(artwork);
          return `
            <article class="orbit-card work-card shape-${shape}" role="button" tabindex="0" data-angle="${angle}" data-artwork-id="${artwork.id}" style="--angle:${angle}deg;--face-angle:${faceAngle}deg;--radius:${workRadius};--orbit-y:${y}px;border-color:${c.color};" onclick="openArtwork(this.dataset.artworkId)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openArtwork(this.dataset.artworkId)}">
              ${renderWorkCardContent(artwork)}
            </article>`;
        }).join("")}
      </div>
    </section>`;
}

function renderExplorePage() {
  const artworks = filteredArtworks();
  const isMajor = state.currentPage === "major";
  const isArtist = state.currentPage === "artist";
  const title = isMajor ? state.selectedMajor : isArtist ? state.selectedArtist : "Explore Works";
  const subtitle = isMajor ? "major orbit" : isArtist ? "artist archive" : "drag the space";
  return `
    <main class="view" data-view="${state.currentPage}">
      ${sceneCanvas()}
      ${topbar({ title, showAuth: true, back: state.currentPage === "main" ? null : "navigateTo('main')" })}
      ${renderOrbit(artworks)}
      <div class="page-title-block">
        <div class="eyebrow">${escapeHtml(subtitle)}</div>
        <h1 class="page-title explore-title">${escapeHtml(title)}</h1>
      </div>
      <aside class="side-readout">
        <div class="readout-label">Current Selection</div>
        <div class="readout-number">${String(artworks.length).padStart(2, "0")}</div>
        <p class="readout-copy">A spatial index of student work. Drag the orbit, select a poster, or filter by major.</p>
      </aside>
    </main>`;
}

function renderDetailPage() {
  const artwork = state.selectedArtwork;
  if (!artwork) return renderExplorePage();
  const c = getMajorColor(artwork.major);
  const isLiked = state.likedArtworks.has(artwork.id);
  const likeCount = artwork.likes + (isLiked ? 1 : 0);
  const isOwner = userOwnsArtwork(artwork);
  const comments = artwork.comments.length
    ? artwork.comments.map((comment) => `<div class="comment"><strong>${escapeHtml(comment.author)}</strong><p>${escapeHtml(comment.text)}</p></div>`).join("")
    : `<div class="comment"><strong>FOLIO</strong><p>No comments yet. Start the critique.</p></div>`;
  const phrases = artwork.someTexts?.length ? artwork.someTexts : ["WORK", "ART", "DESIGN"];
  const phraseRows = [...phrases, ...phrases, ...phrases, ...phrases];
  const subVisuals = artwork.subVisuals || [];
  const priceLine = artworkHasPrice(artwork)
    ? `<div class="price-line"><strong>${artworkPriceLabel(artwork)}</strong><span>available by inquiry</span></div>`
    : `<div class="price-line no-price"><strong>Portfolio View</strong><span>no price set</span></div>`;

  return `
    <main class="view detail-page" data-view="detail">
      ${sceneCanvas()}
      ${topbar({ title: `${artwork.artistName} / ${artwork.title}`, showAuth: true, back: "navigateTo('main')" })}
      <section class="detail-scroll" id="detail-scroll" onscroll="updateDetailProgress()">
        <article class="detail-section detail-main">
          <div class="detail-info">
            <span class="detail-major" style="--major-color:${c.color};">${escapeHtml(artwork.major)}</span>
            <h1 class="detail-title">${escapeHtml(artwork.title)}</h1>
            <button class="artist-link" onclick="openArtist('${jsString(artwork.artistName)}')">${escapeHtml(artwork.artistName)}</button>
            <div class="detail-meta">
              <div class="meta-box"><span>Class Year</span><strong>${escapeHtml(artwork.classYear)}</strong></div>
              <div class="meta-box"><span>Major</span><strong>${escapeHtml(artwork.major)}</strong></div>
              <div class="meta-box"><span>Email</span><strong><a class="contact-link" href="mailto:${escapeHtml(artwork.email)}">${escapeHtml(artwork.email)}</a></strong></div>
              <div class="meta-box"><span>Instagram</span><strong>${escapeHtml(artwork.instagram)}</strong></div>
            </div>
            ${priceLine}
            <div class="detail-actions">
              <button class="btn ${isLiked ? "hot" : ""}" onclick="toggleLike('${artwork.id}')">${isLiked ? "Liked" : "Like"} / ${likeCount}</button>
              <button class="btn" onclick="toggleComments()">Comments / ${artwork.comments.length}</button>
              <a class="btn" href="mailto:${escapeHtml(artwork.email)}?subject=FOLIO inquiry: ${encodeURIComponent(artwork.title)}">Inquire</a>
              ${isOwner ? `
                <button class="btn" onclick="beginEditArtwork('${artwork.id}')">Edit Project</button>
                <button class="btn danger" onclick="deleteArtwork('${artwork.id}')">Delete</button>
              ` : ""}
            </div>
          </div>
          <div class="visual-stage">
            ${renderTypeCylinder(artwork.someTexts, "small", c.color)}
            <div class="detail-image-slab"><img class="detail-main-img" src="${artwork.mainVisual}" alt="${escapeHtml(artwork.title)}"></div>
          </div>
        </article>
        <article class="detail-section statement-section">
          <div>
            <div class="eyebrow">02 / Artist Statement</div>
            <h2 class="page-title">Concept <span class="serif">and context</span></h2>
          </div>
          <p class="statement-text">${escapeHtml(artwork.description)}</p>
        </article>
        <article class="detail-section process-section" style="--process-count:${Math.max(subVisuals.length, 1)};">
          <div style="position:absolute;left:28px;top:24px;" class="eyebrow">03 / Process Studies</div>
          ${subVisuals.length ? subVisuals.map((item) => `
            <figure class="process-card">
              <img class="process-card-img" src="${item.image}" alt="${escapeHtml(item.description)}">
              <p>${escapeHtml(item.description)}</p>
            </figure>`).join("") : `
            <div class="empty-state process-empty">No process images yet.</div>
          `}
        </article>
        <article class="detail-section phrase-section">
          <div class="phrase-stage">
            <div class="eyebrow phrase-label">04 / Project Phrases</div>
            <div class="phrase-column phrase-column-a">
              <div class="phrase-stream">
                ${phraseRows.map((word, i) => `<span style="--phrase-color:${["var(--yellow)", "var(--pink)", "var(--cyan)", "var(--orange)", "var(--green)", "var(--paper)"][i % 6]};">${escapeHtml(word)}</span>`).join("")}
              </div>
            </div>
            <div class="phrase-column phrase-column-b">
              <div class="phrase-stream reverse">
                ${phraseRows.map((word, i) => `<span style="--phrase-color:${["var(--cyan)", "var(--paper)", "var(--yellow)", "var(--green)", "var(--pink)", "var(--orange)"][i % 6]};">${escapeHtml(word)}</span>`).join("")}
              </div>
            </div>
          </div>
        </article>
      </section>
      <div class="progress-bar"><div class="progress-fill" id="detail-progress"></div></div>
      <aside class="comments-panel ${state.commentsOpen ? "open" : ""}" id="comments-panel">
        <div class="comments-header">
          <span class="eyebrow">Comments</span>
          <button class="btn icon" onclick="toggleComments()" aria-label="Close comments">x</button>
        </div>
        <div class="comments-list" id="comments-list">${comments}</div>
        <div class="comments-input">
          <textarea class="textarea" id="comment-input" rows="2" placeholder="Add a comment..."></textarea>
          <button class="btn primary" onclick="submitComment('${artwork.id}')">Post</button>
        </div>
      </aside>
    </main>`;
}

function renderProfilePage() {
  if (!state.currentUser) {
    state.currentPage = "login";
    return renderAuthPage("login");
  }
  const user = state.currentUser;
  const userArtworks = state.artworks.filter((artwork) => artwork.userId === user.id);
  const c = getMajorColor(user.major);
  const count = Math.max(userArtworks.length, 1);
  return `
    <main class="view" data-view="mypage">
      ${sceneCanvas()}
      ${topbar({ title: "My Studio", showAuth: false, back: "navigateTo('main')" })}
      <section class="profile-layout">
        <aside class="profile-panel">
          <div class="eyebrow">Student Profile</div>
          <h1 class="profile-name">${escapeHtml(user.fullName)}</h1>
          <div class="profile-sub">${escapeHtml(user.major || "Parsons School of Design")}</div>
          <div class="tag-stack">
            ${user.classYear ? `<span class="tag">Class of ${escapeHtml(user.classYear)}</span>` : ""}
            ${user.major ? `<span class="tag" style="border-color:${c.color};color:${c.color};">${escapeHtml(user.major)}</span>` : ""}
            ${user.instagram ? `<span class="tag">Instagram / ${escapeHtml(user.instagram)}</span>` : ""}
            <span class="tag">${escapeHtml(user.email)}</span>
            <span class="tag">${userArtworks.length} works</span>
          </div>
          <div class="form-actions">
            <button class="btn primary" onclick="beginNewPost()">Post Work</button>
            <button class="btn" onclick="openEditOverlay()">Edit Profile</button>
            <button class="btn danger" onclick="handleLogout()">Logout</button>
          </div>
        </aside>
        <div class="gallery-zone" id="profile-gallery">
          <div class="gallery-inner" id="profile-inner" style="--profile-rotation:${state.profileRotation}deg;">
            ${userArtworks.map((artwork, index) => {
              const angle = (360 / count) * index;
              return `
                <article class="gallery-work" role="button" tabindex="0" data-angle="${angle}" data-artwork-id="${artwork.id}" style="--angle:${angle}deg;--profile-face-angle:${-angle}deg;--radius:380px;--lift:${index % 2 ? "-46px" : "46px"};" onclick="openArtwork('${artwork.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openArtwork('${artwork.id}')}">
                  <img class="profile-work-img" src="${artwork.mainVisual}" alt="${escapeHtml(artwork.title)}">
                  <p>${escapeHtml(artwork.title)} / ${escapeHtml(artwork.classYear || "")}</p>
                </article>`;
            }).join("")}
          </div>
          ${userArtworks.length ? "" : `<div class="empty-state">no works posted yet</div>`}
        </div>
      </section>
    </main>`;
}

function renderEditOverlay() {
  const user = state.currentUser;
  if (!user) return "";
  return `
    <div class="overlay" id="edit-overlay">
      <form class="edit-panel" onsubmit="saveProfile(event)">
        <div class="eyebrow">Profile Controls</div>
        <h2 class="form-title">Edit Profile</h2>
        <div class="field">
          <label class="label" for="edit-class">Class Year</label>
          <input class="input" id="edit-class" value="${escapeHtml(user.classYear || "")}" placeholder="2025">
        </div>
        <div class="field">
          <label class="label" for="edit-major">Major</label>
          <select class="select" id="edit-major">
            <option value="">Select Major</option>
            ${majors.map((major) => `<option value="${escapeHtml(major)}" ${user.major === major ? "selected" : ""}>${escapeHtml(major)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="label" for="edit-instagram">Instagram</label>
          <input class="input" id="edit-instagram" value="${escapeHtml(user.instagram || "")}" placeholder="@yourhandle">
        </div>
        <div class="form-actions">
          <button class="btn primary" type="submit">Save</button>
          <button class="btn" type="button" onclick="closeEditOverlay()">Cancel</button>
        </div>
      </form>
    </div>`;
}

function renderSubVisualSlot(index) {
  const item = state.postSubVisuals[index];
  return `
              <div class="subvisual-item">
                <div class="subvisual-slot" id="subvisual-slot-${index}" onclick="document.getElementById('sub-visual-input-${index}').click()">
                  <input class="hidden" id="sub-visual-input-${index}" type="file" accept="image/*" onchange="handleSubVisualUpload(event, ${index})">
                  ${item?.image ? `
                    <img src="${item.image}" alt="${escapeHtml(item.description || `Process image ${index + 1}`)}">
                    <button class="subvisual-remove" type="button" onclick="removeSubVisual(event, ${index})">Remove</button>
                  ` : `<span id="subvisual-prompt-${index}">+</span>`}
                </div>
                <input
                  class="input subvisual-caption-input"
                  value="${escapeHtml(item?.description || "")}"
                  placeholder="${item?.image ? "Caption / process note" : "Upload an image first"}"
                  ${item?.image ? "" : "disabled"}
                  oninput="updateSubVisualDescription(${index}, this.value)"
                >
              </div>`;
}

function renderSubVisualSlots() {
  const slotCount = Math.max(3, state.postSubVisuals.length);
  return Array.from({ length: slotCount }, (_, index) => renderSubVisualSlot(index)).join("");
}

function renderPostPage() {
  if (!state.currentUser) return renderAuthPage("login");
  const editing = state.editingArtworkId ? state.artworks.find((item) => item.id === state.editingArtworkId) : null;
  const mainPreview = state.postMainVisual
    ? `<img src="${state.postMainVisual}" alt="${editing ? "Current main visual" : "Uploaded main visual"}">`
    : "Click to upload main visual";
  const noPrice = state.postNoPrice || (editing ? !artworkHasPrice(editing) : false);
  return `
    <main class="view post-page" data-view="post">
      ${sceneCanvas()}
      ${topbar({ title: editing ? "Edit Work" : "New Work", showAuth: false, back: "cancelPostForm()" })}
      <form class="post-panel" onsubmit="handlePost(event)">
        <div class="eyebrow">${editing ? "Project Controls" : "Upload Studio Work"}</div>
        <h1 class="form-title">${editing ? "Edit Work" : "New Work"}</h1>
        <div class="field">
          <label class="label" for="post-title">Title</label>
          <input class="input" id="post-title" required autocomplete="off" placeholder="Untitled" value="${escapeHtml(editing?.title || "")}">
        </div>
        <div class="field">
          <label class="label" for="post-price">Price USD</label>
          <div class="price-input-row">
            <input class="input" id="post-price" type="number" min="0" step="1" placeholder="0" value="${escapeHtml(noPrice ? "" : editing?.price ?? "")}" ${noPrice ? "disabled" : ""}>
            <button class="btn price-toggle ${noPrice ? "hot" : ""}" id="post-no-price-btn" type="button" onclick="toggleNoPrice()">${noPrice ? "No Price Set" : "No Price"}</button>
          </div>
        </div>
        <div class="field">
          <label class="label">Main Visual</label>
          <div class="upload-box" onclick="document.getElementById('main-visual-input').click()">
            <input class="hidden" id="main-visual-input" type="file" accept="image/*" onchange="handleMainVisualUpload(event)">
            <div id="main-visual-preview" class="upload-prompt">${mainPreview}</div>
          </div>
        </div>
        <div class="field">
          <label class="label" for="post-description">Artist Statement</label>
          <textarea class="textarea" id="post-description" required placeholder="Describe your work...">${escapeHtml(editing?.description || "")}</textarea>
        </div>
        <div class="field">
          <label class="label">Additional Images</label>
          <div class="subvisual-grid" id="subvisual-grid">
            ${renderSubVisualSlots()}
            <button class="subvisual-add-btn" type="button" onclick="addSubVisualSlot()">+ Add Sub Visual</button>
          </div>
        </div>
        <div class="field">
          <label class="label">Project Phrases</label>
          <div class="tag-editor" id="tag-editor">
            ${renderTagEditor()}
          </div>
        </div>
        <p class="error-text" id="post-error"></p>
        <div class="form-actions">
          <button class="btn primary" type="submit">${editing ? "Save Changes" : "Upload Work"}</button>
          <button class="btn" type="button" onclick="cancelPostForm()">Cancel</button>
        </div>
      </form>
    </main>`;
}

function renderTagEditor() {
  return `
    ${state.postTags.map((tag, index) => `<span class="inline-tag">${escapeHtml(tag)} <button type="button" onclick="removeTag(${index})">x</button></span>`).join("")}
    <input class="input" id="post-tag-input" placeholder="Add a short phrase and press Enter" onkeydown="handleTagKeydown(event)">
  `;
}

async function handleLogin(event) {
  event.preventDefault();
  const emailOrId = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const error = document.getElementById("login-error");
  if (!(await requireApi(error))) return;
  try {
    const payload = await apiRequest("/api/login", {
      method: "POST",
      body: JSON.stringify({ emailOrId, password }),
    });
    applyServerState(payload);
    navigateTo("main");
  } catch (err) {
    error.textContent = err.message;
    return;
  }
}

async function handleSignup(event) {
  event.preventDefault();
  const fullName = document.getElementById("signup-full-name").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const major = document.getElementById("signup-major").value;
  const classYear = document.getElementById("signup-class-year").value.trim();
  const password = document.getElementById("signup-password").value;
  const error = document.getElementById("signup-error");
  if (!fullName) {
    error.textContent = "Full name is required.";
    return;
  }
  if (!major || !classYear) {
    error.textContent = "Please select your major and class year.";
    return;
  }
  if (!email.endsWith("@newschool.edu")) {
    error.textContent = "Only @newschool.edu emails are allowed.";
    return;
  }
  if (!(await requireApi(error))) return;
  try {
    const payload = await apiRequest("/api/signup", {
      method: "POST",
      body: JSON.stringify({ fullName, email, password, major, classYear }),
    });
    applyServerState(payload);
    navigateTo("main");
  } catch (err) {
    error.textContent = err.message;
  }
}

function openEditOverlay() {
  document.getElementById("app").insertAdjacentHTML("beforeend", renderEditOverlay());
}

function closeEditOverlay() {
  document.getElementById("edit-overlay")?.remove();
}

async function saveProfile(event) {
  event.preventDefault();
  if (!state.currentUser) return;
  const classYear = document.getElementById("edit-class").value.trim();
  const major = document.getElementById("edit-major").value;
  const instagram = document.getElementById("edit-instagram").value.trim();
  if (!(await requireApi())) return;
  try {
    const payload = await apiRequest("/api/profile", {
      method: "PUT",
      body: JSON.stringify({ classYear, major, instagram }),
    });
    applyServerState(payload);
    closeEditOverlay();
    render();
  } catch (err) {
    alert(err.message);
  }
}

async function handleLogout() {
  try {
    if (state.apiReady || state.authToken) {
      await apiRequest("/api/logout", { method: "POST" });
    }
  } catch (_) {
    // Local session cleanup still matters if the server is unavailable.
  }
  state.authToken = "";
  storeToken("");
  state.currentUser = null;
  state.likedArtworks = new Set();
  state.commentsOpen = false;
  resetPostState();
  navigateTo("landing");
}

async function toggleLike(id) {
  if (!(await requireApi())) return;
  if (!state.currentUser) {
    navigateTo("login");
    return;
  }
  const payload = await apiRequest(`/api/artworks/${id}/like`, { method: "POST" });
  applyServerState(payload);
  render();
}

async function deleteArtwork(id) {
  const artwork = state.artworks.find((item) => item.id === id);
  if (!userOwnsArtwork(artwork)) return;
  const confirmed = window.confirm(`Delete "${artwork.title}" permanently? This removes the project, images, phrases, likes, and comments from SQLite.`);
  if (!confirmed) return;
  if (!(await requireApi())) return;
  try {
    const payload = await apiRequest(`/api/artworks/${id}`, { method: "DELETE" });
    applyServerState(payload);
    navigateTo("mypage");
  } catch (err) {
    alert(err.message);
  }
}

function toggleComments() {
  state.commentsOpen = !state.commentsOpen;
  const panel = document.getElementById("comments-panel");
  if (panel) panel.classList.toggle("open", state.commentsOpen);
}

async function submitComment(id) {
  const input = document.getElementById("comment-input");
  const text = input?.value.trim();
  if (!text) return;
  if (!(await requireApi())) return;
  if (!state.currentUser) {
    navigateTo("login");
    return;
  }
  const payload = await apiRequest(`/api/artworks/${id}/comments`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  applyServerState(payload);
  state.commentsOpen = true;
  render();
}

function updateDetailProgress() {
  const scroller = document.getElementById("detail-scroll");
  const fill = document.getElementById("detail-progress");
  if (!scroller || !fill) return;
  const max = scroller.scrollWidth - scroller.clientWidth;
  const progress = max > 0 ? (scroller.scrollLeft / max) * 100 : 10;
  fill.style.width = `${Math.max(10, progress)}%`;
}

function setPostError(message = "") {
  const error = document.getElementById("post-error");
  if (error) error.textContent = message;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = () => reject(new Error("Could not read this image file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load this image. Try exporting it as JPG or PNG."));
    image.src = dataUrl;
  });
}

async function optimizeImageFile(file, { maxEdge = 1800, quality = 0.82 } = {}) {
  if (!file.type.startsWith("image/")) throw new Error("Please upload an image file.");
  const originalDataUrl = await fileToDataUrl(file);
  if (file.type === "image/svg+xml") {
    return { dataUrl: originalDataUrl, ratio: 1 };
  }
  const image = await loadImage(originalDataUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error("This image has no readable dimensions.");
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = "#f7f4ec";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return {
    dataUrl: canvas.toDataURL("image/jpeg", quality),
    ratio: width / height,
  };
}

function shapeFromRatio(ratio) {
  if (ratio < 0.78) return "portrait";
  if (ratio > 1.75) return "wide";
  if (ratio > 1.25) return "landscape";
  return "square";
}

async function handleMainVisualUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const preview = document.getElementById("main-visual-preview");
  try {
    setPostError("");
    if (preview) preview.textContent = "Optimizing image...";
    const optimized = await optimizeImageFile(file, { maxEdge: 1900, quality: 0.84 });
    state.postMainVisual = optimized.dataUrl;
    state.postMainShape = shapeFromRatio(optimized.ratio);
    if (preview) preview.innerHTML = `<img src="${state.postMainVisual}" alt="Uploaded main visual">`;
  } catch (err) {
    if (preview) preview.textContent = "Click to upload main visual";
    setPostError(`Main Visual problem: ${err.message}`);
  }
}

async function handleSubVisualUpload(event, index) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    setPostError("");
    const optimized = await optimizeImageFile(file, { maxEdge: 1600, quality: 0.8 });
    if (!state.postSubVisuals[index]) state.postSubVisuals[index] = { image: "", description: "" };
    state.postSubVisuals[index].image = optimized.dataUrl;
    state.postSubVisuals[index].description ||= `Process image ${index + 1}`;
    refreshSubVisualGrid();
    document.querySelectorAll(".subvisual-caption-input")[index]?.focus();
  } catch (err) {
    setPostError(`Sub Visual ${index + 1} problem: ${err.message}`);
  }
}

function refreshSubVisualGrid() {
  const grid = document.getElementById("subvisual-grid");
  if (!grid) return;
  grid.innerHTML = `${renderSubVisualSlots()}<button class="subvisual-add-btn" type="button" onclick="addSubVisualSlot()">+ Add Sub Visual</button>`;
}

function addSubVisualSlot() {
  const index = Math.max(3, state.postSubVisuals.length);
  state.postSubVisuals.length = index + 1;
  state.postSubVisuals[index] = null;
  refreshSubVisualGrid();
  document.getElementById(`subvisual-slot-${index}`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
}

function updateSubVisualDescription(index, value) {
  if (!state.postSubVisuals[index]) state.postSubVisuals[index] = { image: "", description: "" };
  state.postSubVisuals[index].description = value;
}

function removeSubVisual(event, index) {
  event.stopPropagation();
  state.postSubVisuals[index] = null;
  refreshSubVisualGrid();
}

function toggleNoPrice() {
  state.postNoPrice = !state.postNoPrice;
  const input = document.getElementById("post-price");
  const button = document.getElementById("post-no-price-btn");
  if (input) {
    input.disabled = state.postNoPrice;
    if (state.postNoPrice) input.value = "";
    else input.focus();
  }
  if (button) {
    button.classList.toggle("hot", state.postNoPrice);
    button.textContent = state.postNoPrice ? "No Price Set" : "No Price";
  }
}

function normalizePhrase(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toUpperCase();
}

function addPostPhrase(value) {
  const phrase = normalizePhrase(value);
  if (!phrase || state.postTags.includes(phrase)) return false;
  state.postTags.push(phrase);
  return true;
}

function commitPendingPhrase() {
  const input = document.getElementById("post-tag-input");
  if (!input) return false;
  const added = addPostPhrase(input.value);
  input.value = "";
  return added;
}

function handleTagKeydown(event) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  if (addPostPhrase(event.target.value)) {
    refreshTagEditor();
  } else {
    event.target.value = "";
  }
}

function removeTag(index) {
  state.postTags.splice(index, 1);
  refreshTagEditor();
}

function refreshTagEditor() {
  const editor = document.getElementById("tag-editor");
  if (editor) editor.innerHTML = renderTagEditor();
  document.getElementById("post-tag-input")?.focus();
}

function postValidationMessages({ title, hasPriceInput, price, description }) {
  const messages = [];
  if (!title) messages.push("Add a project title.");
  if (!state.postNoPrice && (!hasPriceInput || !Number.isFinite(price))) {
    messages.push("Enter a price, or click the No Price button.");
  }
  if (!state.postMainVisual) messages.push("Upload a Main Visual.");
  if (!description) messages.push("Write an Artist Statement.");
  return messages;
}

function postSaveErrorMessage(error) {
  const message = error?.message || "Unknown error.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return [
      "Could not reach the SQLite server while uploading.",
      "Check that `node server.mjs` is still running at http://127.0.0.1:4175/.",
      "If you just uploaded large images, reload once and try again. FOLIO now optimizes images before sending."
    ].join("\n");
  }
  if (/Payload too large/i.test(message)) {
    return "Could not upload yet. The images are still too large. Remove a few Sub Visuals or export the largest image smaller, then try again.";
  }
  if (/Missing artwork fields/i.test(message)) {
    return "Could not upload yet. Check these fields: Title, Main Visual, and Artist Statement.";
  }
  if (/Login required|Unauthorized|401/i.test(message)) {
    return "Could not upload yet. Please log in again, then try uploading.";
  }
  return `Could not upload yet. Server message: ${message}`;
}

async function handlePost(event) {
  event.preventDefault();
  if (commitPendingPhrase()) refreshTagEditor();
  const editing = state.editingArtworkId ? state.artworks.find((item) => item.id === state.editingArtworkId) : null;
  const title = document.getElementById("post-title").value.trim();
  const priceValue = document.getElementById("post-price").value;
  const hasPriceInput = priceValue.trim() !== "";
  const price = state.postNoPrice ? null : Number(priceValue);
  const description = document.getElementById("post-description").value.trim();
  const error = document.getElementById("post-error");
  const validationMessages = postValidationMessages({ title, hasPriceInput, price, description });
  if (validationMessages.length) {
    error.textContent = `Fix these before uploading:\n${validationMessages.map((message) => `- ${message}`).join("\n")}`;
    return;
  }
  const user = state.currentUser;
  const major = editing?.major || user.major || "Integrated Design";
  const newArtwork = {
    id: editing?.id || String(Date.now()),
    userId: user.id,
    artistName: user.fullName,
    title,
    price,
    mainVisual: state.postMainVisual,
    cardShape: state.postMainShape || editing?.cardShape || "landscape",
    description,
    subVisuals: state.postSubVisuals.filter((item) => item && item.image),
    someTexts: state.postTags.length ? [...state.postTags] : ["FIELD NOTES", "MATERIAL MEMORY", "OPEN PROCESS"],
    classYear: editing?.classYear || user.classYear || "2026",
    major,
    email: user.email,
    instagram: user.instagram || "@newschool",
    likes: editing?.likes || 0,
    comments: editing?.comments || [],
  };
  if (!editing && !newArtwork.subVisuals.length) {
    const c = getMajorColor(major);
    newArtwork.subVisuals = newArtwork.someTexts.slice(0, 3).map((tag, index) => ({
      image: posterArt({ title: tag, artist: user.fullName, major, bg: c.bg, fg: c.color, accent: "#fff000", mode: ["rays", "blocks", "cylinder"][index % 3] }),
      description: `${tag} study`,
    }));
  }
  if (!(await requireApi(error))) return;
  try {
    const payload = await apiRequest(editing ? `/api/artworks/${editing.id}` : "/api/artworks", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify({ artwork: newArtwork }),
    });
    applyServerState(payload);
    const editedArtwork = editing ? state.artworks.find((artwork) => artwork.id === editing.id) : null;
    resetPostState();
    if (editedArtwork) navigateTo("artpiece", { artwork: editedArtwork });
    else navigateTo("mypage");
  } catch (err) {
    error.textContent = postSaveErrorMessage(err);
  }
}

function initCursor() {
  const dot = document.getElementById("cursor");
  const ring = document.getElementById("cursor-ring");
  if (!dot || !ring) return;
  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;
  let ringX = mouseX;
  let ringY = mouseY;

  document.addEventListener("mousemove", (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    dot.style.left = `${mouseX}px`;
    dot.style.top = `${mouseY}px`;
  });

  document.addEventListener("mouseover", (event) => {
    if (event.target.closest("button, a, input, textarea, select, .work-card, .poster-plate, .gallery-work, .process-card")) {
      document.body.classList.add("is-hovering");
    }
  });
  document.addEventListener("mouseout", (event) => {
    if (event.target.closest("button, a, input, textarea, select, .work-card, .poster-plate, .gallery-work, .process-card")) {
      document.body.classList.remove("is-hovering");
    }
  });

  function animate() {
    ringX += (mouseX - ringX) * 0.16;
    ringY += (mouseY - ringY) * 0.16;
    ring.style.left = `${ringX}px`;
    ring.style.top = `${ringY}px`;
    requestAnimationFrame(animate);
  }
  animate();
}

async function initScene() {
  const canvas = document.querySelector("canvas[data-scene='true']");
  if (!canvas) return;
  try {
    const THREE = await Promise.race([
      import("https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js"),
      new Promise((_, reject) => setTimeout(() => reject(new Error("three-timeout")), 1200)),
    ]);
    cleanupScene = startThreeScene(canvas, THREE);
  } catch (_) {
    cleanupScene = startCanvasScene(canvas);
  }
}

function startThreeScene(canvas, THREE) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 90);
  camera.position.z = 14;
  const isLightTheme = document.documentElement.dataset.theme === "light";

  const group = new THREE.Group();
  scene.add(group);

  const colors = [0xfff000, 0xff56d6, 0x5ef2ff, 0xff6a2a, 0x9cff57, 0xf7f4ec];
  const lineMaterial = new THREE.LineBasicMaterial({
    color: isLightTheme ? 0x171717 : 0xfff000,
    transparent: true,
    opacity: isLightTheme ? 0.5 : 0.34,
  });
  for (let i = 0; i < 72; i += 1) {
    const angle = (i / 72) * Math.PI * 2;
    const radius = 2.2 + (i % 5) * 0.18;
    const points = [
      new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, -1),
      new THREE.Vector3(Math.cos(angle) * (18 + (i % 7)), Math.sin(angle) * (18 + (i % 7)), -42),
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }

  for (let i = 0; i < 12; i += 1) {
    const geometry = new THREE.TorusGeometry(3 + i * 0.58, 0.006, 8, 96);
    const material = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 0.2 });
    const torus = new THREE.Mesh(geometry, material);
    torus.position.z = -i * 2.2;
    torus.rotation.x = Math.PI / 2;
    group.add(torus);
  }

  const resize = () => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);

  let frame = 0;
  let raf = 0;
  const animate = () => {
    frame += 0.01;
    group.rotation.z = frame * 0.24;
    group.position.z = Math.sin(frame) * 0.8;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(animate);
  };
  animate();
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    renderer.dispose();
  };
}

function startCanvasScene(canvas) {
  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let raf = 0;
  const isLightTheme = document.documentElement.dataset.theme === "light";
  const colors = isLightTheme
    ? ["#171717", "#4a4030", "#111111", "#665735", "#2a2a2a", "#7a6a42"]
    : ["#fff000", "#ff56d6", "#5ef2ff", "#ff6a2a", "#9cff57", "#f7f4ec"];
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  const lines = Array.from({ length: 96 }, (_, i) => ({
    angle: (i / 96) * Math.PI * 2,
    speed: 0.5 + (i % 9) * 0.05,
    color: colors[i % colors.length],
    offset: i * 13,
  }));

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    const rootStyle = getComputedStyle(document.documentElement);
    ctx.fillStyle = rootStyle.getPropertyValue("--ink").trim() || "#050505";
    ctx.fillRect(0, 0, width, height);
    const cx = width * 0.5 + Math.sin(time * 0.0003) * 50;
    const cy = height * 0.5 + Math.cos(time * 0.00025) * 34;
    lines.forEach((line, i) => {
      const pulse = ((time * line.speed + line.offset) % 1600) / 1600;
      const start = 18 + pulse * 160;
      const end = Math.max(width, height) * (0.42 + pulse * 0.82);
      ctx.strokeStyle = line.color;
      ctx.globalAlpha = 0.08 + pulse * 0.28;
      ctx.lineWidth = i % 7 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(line.angle) * start, cy + Math.sin(line.angle) * start);
      ctx.lineTo(cx + Math.cos(line.angle) * end, cy + Math.sin(line.angle) * end);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    for (let i = 0; i < 7; i += 1) {
      const scale = 1 + i * 0.23 + Math.sin(time * 0.001 + i) * 0.025;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.13;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 130 * scale, 52 * scale, time * 0.00025 + i, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
  };
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function ratioLayoutFor(ratio) {
  if (ratio < 0.48) return { width: 112, maxHeight: 216 };
  if (ratio < 0.75) return { width: 124, maxHeight: 194 };
  if (ratio < 1.12) return { width: 142, maxHeight: 154 };
  if (ratio < 1.62) return { width: 164, maxHeight: 118 };
  if (ratio < 2.35) return { width: 188, maxHeight: 96 };
  return { width: 202, maxHeight: 84 };
}

function applyWorkCardImageRatio(img) {
  const card = img.closest(".work-card");
  if (!card || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = clampNumber(img.naturalWidth / img.naturalHeight, 0.34, 3.2);
  const layout = ratioLayoutFor(ratio);
  card.style.setProperty("--visual-ratio", ratio.toFixed(3));
  card.style.setProperty("--card-w", `${layout.width}px`);
  card.style.setProperty("--visual-max-h", `${layout.maxHeight}px`);
}

function syncWorkCardImageRatios(root = document) {
  root.querySelectorAll(".work-card-img").forEach((img) => {
    if (img.complete && img.naturalWidth) applyWorkCardImageRatio(img);
    else img.addEventListener("load", () => applyWorkCardImageRatio(img), { once: true });
  });
}

function processLayoutFor(ratio) {
  if (ratio < 0.62) return { width: 260 };
  if (ratio < 0.95) return { width: 320 };
  if (ratio < 1.25) return { width: 380 };
  if (ratio < 1.7) return { width: 480 };
  if (ratio < 2.35) return { width: 600 };
  return { width: 700 };
}

function applyProcessImageRatio(img) {
  const card = img.closest(".process-card");
  if (!card || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = clampNumber(img.naturalWidth / img.naturalHeight, 0.34, 3.6);
  const layout = processLayoutFor(ratio);
  card.style.setProperty("--process-card-width", `${layout.width}px`);
  card.style.setProperty("--process-ratio", ratio.toFixed(3));
}

function syncProcessImageRatios(root = document) {
  root.querySelectorAll(".process-card-img").forEach((img) => {
    if (img.complete && img.naturalWidth) applyProcessImageRatio(img);
    else img.addEventListener("load", () => applyProcessImageRatio(img), { once: true });
  });
}

function detailMainLayoutFor(ratio) {
  if (ratio < 0.58) return { width: "min(390px, 54%)" };
  if (ratio < 0.85) return { width: "min(460px, 62%)" };
  if (ratio < 1.15) return { width: "min(560px, 70%)" };
  if (ratio < 1.75) return { width: "min(680px, 80%)" };
  if (ratio < 2.35) return { width: "min(780px, 88%)" };
  return { width: "min(860px, 92%)" };
}

function applyDetailMainImageRatio(img) {
  const slab = img.closest(".detail-image-slab");
  if (!slab || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = clampNumber(img.naturalWidth / img.naturalHeight, 0.34, 3.6);
  const layout = detailMainLayoutFor(ratio);
  slab.style.setProperty("--detail-main-ratio", ratio.toFixed(3));
  slab.style.setProperty("--detail-main-width", layout.width);
}

function syncDetailMainImageRatio(root = document) {
  root.querySelectorAll(".detail-main-img").forEach((img) => {
    if (img.complete && img.naturalWidth) applyDetailMainImageRatio(img);
    else img.addEventListener("load", () => applyDetailMainImageRatio(img), { once: true });
  });
}

function profileImageLayoutFor(ratio) {
  if (ratio < 0.62) return { width: 212 };
  if (ratio < 0.9) return { width: 240 };
  if (ratio < 1.18) return { width: 258 };
  if (ratio < 1.7) return { width: 300 };
  if (ratio < 2.35) return { width: 340 };
  return { width: 370 };
}

function applyProfileImageRatio(img) {
  const card = img.closest(".gallery-work");
  if (!card || !img.naturalWidth || !img.naturalHeight) return;
  const ratio = clampNumber(img.naturalWidth / img.naturalHeight, 0.34, 3.6);
  const layout = profileImageLayoutFor(ratio);
  card.style.setProperty("--profile-card-width", `${layout.width}px`);
  card.style.setProperty("--profile-image-ratio", ratio.toFixed(3));
}

function syncProfileImageRatios(root = document) {
  root.querySelectorAll(".profile-work-img").forEach((img) => {
    if (img.complete && img.naturalWidth) applyProfileImageRatio(img);
    else img.addEventListener("load", () => applyProfileImageRatio(img), { once: true });
  });
}

function updateWorkCard(card, artwork) {
  const wasBack = card.classList.contains("is-back");
  const shape = cardShapeFor(artwork);
  const c = getMajorColor(artwork.major);
  card.className = `orbit-card work-card shape-${shape}${wasBack ? " is-back" : ""}`;
  card.dataset.artworkId = String(artwork.id);
  card.style.borderColor = c.color;
  card.innerHTML = renderWorkCardContent(artwork);
  syncWorkCardImageRatios(card);
}

function initOrbit() {
  const stage = document.getElementById("orbit-stage");
  const inner = document.getElementById("orbit-inner");
  if (!stage || !inner) return;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startRotation = state.orbitRotation;
  let pressedCard = null;
  let swapDeck = seededShuffle(filteredArtworks(), `swap-${Date.now()}-${Math.random()}`);
  let swapIndex = 0;

  const nextSwapArtwork = (currentCard) => {
    const pool = filteredArtworks();
    const workCards = [...inner.querySelectorAll(".work-card")];
    if (state.currentPage !== "main" || pool.length <= workCards.length) return null;
    const visibleIds = new Set(workCards.map((card) => String(card.dataset.artworkId || "")));
    visibleIds.delete(String(currentCard.dataset.artworkId || ""));
    for (let attempt = 0; attempt < pool.length * 2; attempt += 1) {
      if (!swapDeck.length || swapIndex >= swapDeck.length) {
        swapDeck = seededShuffle(pool, `swap-${Date.now()}-${Math.random()}`);
        swapIndex = 0;
      }
      const candidate = swapDeck[swapIndex];
      swapIndex += 1;
      if (candidate && !visibleIds.has(String(candidate.id)) && String(candidate.id) !== String(currentCard.dataset.artworkId || "")) {
        return candidate;
      }
    }
    return null;
  };

  const maybeSwapEdgeCard = (card, facing) => {
    if (state.currentPage !== "main" || !card.classList.contains("work-card")) return;
    const zone = facing > 74 && facing < 112
      ? "right-edge"
      : facing > 248 && facing < 286
        ? "left-edge"
        : "";
    if (!zone) {
      card.dataset.swapZone = "";
      return;
    }
    if (card.dataset.swapZone === zone) return;
    const nextArtwork = nextSwapArtwork(card);
    if (nextArtwork) updateWorkCard(card, nextArtwork);
    card.dataset.swapZone = zone;
  };

  const setRotation = () => {
    inner.style.setProperty("--orbit-rotation", `${state.orbitRotation}deg`);
    inner.style.setProperty("--core-face-angle", `${-state.orbitRotation}deg`);
    inner.querySelectorAll(".orbit-card").forEach((card) => {
      const angle = Number(card.dataset.angle || 0);
      const facing = ((angle + state.orbitRotation) % 360 + 360) % 360;
      card.style.setProperty("--face-angle", `${-(angle + state.orbitRotation)}deg`);
      card.classList.toggle("is-back", facing > 92 && facing < 268);
      maybeSwapEdgeCard(card, facing);
    });
  };

  const cardAtPoint = (x, y) => findCardAtPoint(x, y, ".orbit-card");
  const normalizeWheelDelta = (event) => {
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? stage.clientWidth
        : 1;
    return {
      x: event.deltaX * unit,
      y: event.deltaY * unit,
    };
  };

  stage.addEventListener("pointerdown", (event) => {
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    startRotation = state.orbitRotation;
    pressedCard = event.target.closest(".orbit-card");
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    state.orbitRotation = startRotation + (event.clientX - startX) * 0.28;
    setRotation();
  });
  stage.addEventListener("pointerup", (event) => {
    const moved = Math.hypot(event.clientX - startX, event.clientY - startY);
    const card = pressedCard || cardAtPoint(event.clientX, event.clientY);
    if (card && moved < 8) {
      const artworkId = card.dataset.artworkId;
      const majorName = card.dataset.majorName;
      pressedCard = null;
      dragging = false;
      if (artworkId) openArtwork(artworkId);
      else if (majorName) openMajor(majorName);
      return;
    }
    pressedCard = null;
    dragging = false;
  });
  stage.addEventListener("pointercancel", () => {
    pressedCard = null;
    dragging = false;
  });
  stage.addEventListener("wheel", (event) => {
    const delta = normalizeWheelDelta(event);
    const horizontal = Math.abs(delta.x) >= Math.abs(delta.y) ? delta.x : 0;
    if (!horizontal) return;
    event.preventDefault();
    state.orbitRotation -= horizontal * 0.12;
    setRotation();
  }, { passive: false });
  stage.addEventListener("click", (event) => {
    const card = event.target.closest(".orbit-card") || cardAtPoint(event.clientX, event.clientY);
    const artworkId = card?.dataset.artworkId;
    const majorName = card?.dataset.majorName;
    if (artworkId) openArtwork(artworkId);
    else if (majorName) openMajor(majorName);
  });

  setRotation();

  function animate() {
    if (!dragging) {
      state.orbitRotation += 0.055;
      setRotation();
    }
    orbitFrame = requestAnimationFrame(animate);
  }
  orbitFrame = requestAnimationFrame(animate);
}

function initProfileGallery() {
  const gallery = document.getElementById("profile-gallery");
  const inner = document.getElementById("profile-inner");
  if (!gallery || !inner) return;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startRotation = state.profileRotation;
  let pressedCard = null;
  const setRotation = () => {
    inner.style.setProperty("--profile-rotation", `${state.profileRotation}deg`);
    inner.querySelectorAll(".gallery-work").forEach((card) => {
      const angle = Number(card.dataset.angle || 0);
      card.style.setProperty("--profile-face-angle", `${-(angle + state.profileRotation)}deg`);
    });
  };
  const cardAtPoint = (x, y) => findCardAtPoint(x, y, ".gallery-work");
  const normalizeWheelDelta = (event) => {
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? gallery.clientWidth
        : 1;
    return {
      x: event.deltaX * unit,
      y: event.deltaY * unit,
    };
  };

  gallery.addEventListener("pointerdown", (event) => {
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    startRotation = state.profileRotation;
    pressedCard = event.target.closest(".gallery-work");
    gallery.setPointerCapture(event.pointerId);
  });
  gallery.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    state.profileRotation = startRotation + (event.clientX - startX) * 0.3;
    setRotation();
  });
  gallery.addEventListener("pointerup", (event) => {
    const moved = Math.hypot(event.clientX - startX, event.clientY - startY);
    const card = pressedCard || cardAtPoint(event.clientX, event.clientY);
    if (card && moved < 8) {
      const artworkId = card.dataset.artworkId;
      pressedCard = null;
      dragging = false;
      if (artworkId) openArtwork(artworkId);
      return;
    }
    pressedCard = null;
    dragging = false;
  });
  gallery.addEventListener("pointercancel", () => {
    pressedCard = null;
    dragging = false;
  });
  gallery.addEventListener("wheel", (event) => {
    const delta = normalizeWheelDelta(event);
    const horizontal = Math.abs(delta.x) >= Math.abs(delta.y) ? delta.x : 0;
    if (!horizontal) return;
    event.preventDefault();
    state.profileRotation -= horizontal * 0.12;
    setRotation();
  }, { passive: false });
  gallery.addEventListener("click", (event) => {
    const card = event.target.closest(".gallery-work") || cardAtPoint(event.clientX, event.clientY);
    const artworkId = card?.dataset.artworkId;
    if (artworkId) openArtwork(artworkId);
  });

  setRotation();

  function animate() {
    if (!dragging) {
      state.profileRotation += 0.045;
      setRotation();
    }
    profileFrame = requestAnimationFrame(animate);
  }
  profileFrame = requestAnimationFrame(animate);
}

function findCardAtPoint(x, y, selector) {
  const direct = document.elementFromPoint(x, y)?.closest(selector);
  if (direct) return direct;

  let best = null;
  let bestScore = Infinity;
  document.querySelectorAll(selector).forEach((card) => {
    const rect = card.getBoundingClientRect();
    const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const distance = Math.hypot(x - centerX, y - centerY);
    const score = inside ? distance : distance + 240;
    if (score < bestScore) {
      bestScore = score;
      best = card;
    }
  });
  return bestScore < 260 ? best : null;
}

function afterRender() {
  initScene();
  if (["main", "major", "artist"].includes(state.currentPage)) initOrbit();
  syncWorkCardImageRatios();
  syncProcessImageRatios();
  syncDetailMainImageRatio();
  syncProfileImageRatios();
  if (state.currentPage === "mypage") initProfileGallery();
  if (state.currentPage === "artpiece") updateDetailProgress();
}

function render() {
  stopLoops();
  applyTheme();
  const app = document.getElementById("app");
  let html = "";
  switch (state.currentPage) {
    case "landing":
      html = renderLandingPage();
      break;
    case "login":
      html = renderAuthPage("login");
      break;
    case "signup":
      html = renderAuthPage("signup");
      break;
    case "main":
    case "major":
    case "artist":
      html = renderExplorePage();
      break;
    case "artpiece":
      html = renderDetailPage();
      break;
    case "mypage":
      html = renderProfilePage();
      break;
    case "post":
      html = renderPostPage();
      break;
    default:
      html = renderLandingPage();
  }
  app.innerHTML = html;
  afterRender();
}

document.addEventListener("DOMContentLoaded", async () => {
  window.folioReady = false;
  applyTheme();
  initCursor();
  await hydrateFromApi();
  restoreRouteAfterHydrate();
  render();
  persistRoute();
  window.folioReady = true;
});
