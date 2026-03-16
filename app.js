function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function setupTabs() {
  const tabs = Array.from(document.querySelectorAll(".tab[data-tab]"));
  if (!tabs.length) return;

  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabs.forEach((t) => {
        t.classList.toggle("active", t === btn);
        t.setAttribute("aria-selected", t === btn ? "true" : "false");
      });
    });
  });
}

function setupCarousel() {
  const track = document.querySelector('[data-carousel="track"]');
  if (!track) return;

  const prev = document.querySelector('button[data-carousel="prev"]');
  const next = document.querySelector('button[data-carousel="next"]');

  function cardStep() {
    const firstCard = track.querySelector(".course-card");
    if (!firstCard) return 280;
    const styles = getComputedStyle(track);
    const gap = parseFloat(styles.columnGap || styles.gap || "12") || 12;
    return firstCard.getBoundingClientRect().width + gap;
  }

  function scrollByCards(dir) {
    const step = cardStep();
    track.scrollBy({ left: dir * step, behavior: "smooth" });
  }

  prev?.addEventListener("click", () => scrollByCards(-1));
  next?.addEventListener("click", () => scrollByCards(1));

  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") scrollByCards(-1);
    if (e.key === "ArrowRight") scrollByCards(1);
  });

  function updateButtonState() {
    const maxScroll = track.scrollWidth - track.clientWidth;
    const x = clamp(track.scrollLeft, 0, Math.max(0, maxScroll));
    if (prev) prev.disabled = x <= 1;
    if (next) next.disabled = x >= maxScroll - 1;
  }

  track.addEventListener("scroll", () => {
    window.requestAnimationFrame(updateButtonState);
  });
  updateButtonState();
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, String(v));
  });
  children.forEach((c) => node.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
  return node;
}

async function apiGet(params) {
  if (window.location.protocol === "file:") {
    throw new Error("Open this via a local web server (not file://).");
  }
  const base = window.LMS_API_BASE || "../backend/api.php";
  const url = new URL(base, window.location.href);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok !== true) {
    const msg = json?.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return json.data;
}

function setupNavCoursesMenu() {
  const btn = document.getElementById("coursesBtn");
  const menu = document.getElementById("coursesMenu");
  if (!btn || !menu) return;

  function close() {
    menu.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }
  function toggle() {
    const open = !menu.classList.contains("open");
    menu.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  btn.addEventListener("click", (e) => {
    e.preventDefault();
    toggle();
  });

  document.addEventListener("click", (e) => {
    if (menu.contains(e.target) || btn.contains(e.target)) return;
    close();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}

function getAuth() {
  try {
    const raw = localStorage.getItem("lms_auth");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function requireAuthOrRedirect() {
  const auth = getAuth();
  if (!auth?.role || !auth?.id) {
    window.location.href = "./login.html";
    return null;
  }
  return auth;
}

function setupHeaderUser(auth) {
  const nameEl = document.getElementById("userName");
  const avEl = document.getElementById("userAvatar");
  const logoutBtn = document.getElementById("logoutBtn");
  const full = `${auth.last_name}, ${auth.first_name}`;
  if (nameEl) nameEl.textContent = `${full} (${auth.role})`;
  if (avEl) avEl.textContent = (auth.first_name || "U").slice(0, 1).toUpperCase();
  logoutBtn?.addEventListener("click", () => {
    localStorage.removeItem("lms_auth");
    window.location.href = "./login.html";
  });
}

function setupAudioSummarization(auth) {
  const card = document.getElementById("audioSummarizationCard");
  const modalBackdrop = document.getElementById("audioModal");
  const openBtn = document.getElementById("openAudioModalBtn");
  const closeBtn = document.getElementById("closeAudioModalBtn");
  const closeFooterBtn = document.getElementById("closeAudioModalFooterBtn");
  const statusEl = document.getElementById("deviceStatus");
  const listEl = document.getElementById("deviceList");
  const refreshBtn = document.getElementById("refreshDevicesBtn");

  if (!card || !modalBackdrop || !openBtn || !statusEl || !listEl || !refreshBtn) return;

  if (auth.role !== "instructor") {
    card.style.display = "none";
    return;
  }

  card.style.display = "";

  function setModalOpen(open) {
    modalBackdrop.classList.toggle("open", open);
    modalBackdrop.setAttribute("aria-hidden", open ? "false" : "true");
    if (open) {
      void loadDevices();
    }
  }

  async function loadDevices() {
    listEl.innerHTML = "";
    statusEl.textContent = "Checking connected external audio devices…";

    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      statusEl.textContent = "Your browser cannot list audio devices. Please use a modern browser like Chrome or Edge.";
      return;
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputsRaw = devices.filter((d) => d.kind === "audioinput");
      const audioInputs = audioInputsRaw.filter((d) => {
        const label = (d.label || "").toLowerCase();
        // Try to skip obvious built-in / default devices.
        if (label.includes("built-in") || label.includes("internal") || label.includes("default")) {
          return false;
        }
        return true;
      });

      if (!audioInputs.length) {
        statusEl.textContent =
          "No external audio input device is detected. Built-in laptop microphones are ignored here.";
        return;
      }

      statusEl.textContent =
        "These look like external audio devices connected to your computer. After checking them, browse for an audio file to upload.";
      audioInputs.forEach((d) => {
        const li = document.createElement("li");
        li.textContent = d.label || "External audio device";
        listEl.appendChild(li);
      });
    } catch (err) {
      statusEl.textContent = `Could not access audio devices: ${err?.message || "Unknown error"}`;
    }
  }

  openBtn.addEventListener("click", () => setModalOpen(true));
  closeBtn?.addEventListener("click", () => setModalOpen(false));
  closeFooterBtn?.addEventListener("click", () => setModalOpen(false));

  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) setModalOpen(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setModalOpen(false);
  });

  refreshBtn.addEventListener("click", () => {
    void loadDevices();
  });
}

const courseSectionsState = [];

function renderCourseSections(container) {
  container.innerHTML = "";
  if (!courseSectionsState.length) {
    const empty = document.createElement("div");
    empty.className = "muted";
    empty.textContent = "No sections yet. Instructors can add the first section.";
    container.appendChild(empty);
    return;
  }

  courseSectionsState.forEach((section, idx) => {
    const wrapper = document.createElement("div");
    wrapper.className = "course-section";

    const header = document.createElement("div");
    header.className = "course-section-header";
    const title = document.createElement("div");
    title.className = "course-section-title";
    title.textContent = `${idx + 1}. ${section.title}`;
    header.appendChild(title);
    wrapper.appendChild(header);

    const list = document.createElement("ul");
    list.className = "course-file-list";

    if (!section.files.length) {
      const li = document.createElement("li");
      li.textContent = "No files in this section yet.";
      list.appendChild(li);
    } else {
      section.files.forEach((f) => {
        const li = document.createElement("li");
        li.textContent = f;
        list.appendChild(li);
      });
    }

    wrapper.appendChild(list);
    container.appendChild(wrapper);
  });
}

function setupCourseContent(auth) {
  const card = document.getElementById("courseContentCard");
  const actions = document.getElementById("courseContentActions");
  const container = document.getElementById("courseSectionsContainer");
  const addSectionBtn = document.getElementById("addSectionBtn");
  const addFileBtn = document.getElementById("addFileBtn");

  if (!card || !container || !addSectionBtn || !addFileBtn) return;

  // Students can see sections/files but only instructors can add them.
  if (auth.role !== "instructor" && actions) {
    actions.style.display = "none";
  }

  renderCourseSections(container);

  if (auth.role !== "instructor") return;

  addSectionBtn.addEventListener("click", () => {
    const name = window.prompt("Enter section title (e.g., Course Orientation, Week 1, etc.):");
    if (!name) return;
    courseSectionsState.push({ title: name.trim(), files: [] });
    renderCourseSections(container);
  });

  addFileBtn.addEventListener("click", () => {
    if (!courseSectionsState.length) {
      window.alert("Please create a section first before adding a file. Each file must belong to a section.");
      return;
    }

    const sectionLabel = courseSectionsState
      .map((s, idx) => `${idx + 1}. ${s.title}`)
      .join("\n");
    const sectionInput = window.prompt(
      `Choose a section number for this file:\n\n${sectionLabel}\n\nEnter a number from 1 to ${courseSectionsState.length}:`
    );
    if (!sectionInput) return;
    const num = parseInt(sectionInput, 10);
    if (!Number.isInteger(num) || num < 1 || num > courseSectionsState.length) {
      window.alert("That is not a valid section number.");
      return;
    }

    const fileName = window.prompt("Enter a short name for the file (e.g., Course Outline, Assignment 1 PDF):");
    if (!fileName) return;

    courseSectionsState[num - 1].files.push(fileName.trim());
    renderCourseSections(container);
  });
}

async function loadCoursesForLoggedIn(auth) {
  const menu = document.getElementById("coursesMenu");
  if (!menu) return;
  menu.replaceChildren(el("div", { class: "menu-header muted", text: "Loading courses…" }));
  try {
    const data = await apiGet({ action: "courses", role: auth.role, userId: auth.id });
    const courses = data.courses || [];
    if (!courses.length) {
      menu.replaceChildren(el("div", { class: "menu-header muted", text: "No courses yet." }));
      return;
    }
    const items = courses.map((c) =>
      el(
        "a",
        { class: "menu-item", role: "menuitem", href: "#courses", "data-course-id": c.course_id },
        [el("div", { class: "code", text: c.course_code }), el("div", { class: "title", text: c.title })]
      )
    );
    menu.replaceChildren(...items);
  } catch (e) {
    menu.replaceChildren(el("div", { class: "menu-header muted", text: `API error: ${e.message}` }));
  }
}

function setupRoutes() {
  const homeLinks = Array.from(document.querySelectorAll('a[href="#home"]'));
  const eventsLinks = Array.from(document.querySelectorAll('a[href="#events"]'));
  const coursesWrapper = document.querySelector('[data-nav="courses"]');
  const menu = document.getElementById("coursesMenu");

  function setActive(hash) {
    const h = hash || "#home";
    const all = Array.from(document.querySelectorAll(".nav-link"));
    all.forEach((a) => a.classList.remove("active"));
    if (h === "#events") eventsLinks.forEach((a) => a.classList.add("active"));
    else if (h === "#courses") {
      const btn = coursesWrapper?.querySelector(".nav-link");
      btn?.classList.add("active");
    } else homeLinks.forEach((a) => a.classList.add("active"));

    if (menu) menu.classList.remove("open");
  }

  window.addEventListener("hashchange", () => setActive(window.location.hash));
  setActive(window.location.hash);
}

document.addEventListener("DOMContentLoaded", () => {
  setupTabs();
  setupCarousel();
  setupNavCoursesMenu();
  setupRoutes();
  const auth = requireAuthOrRedirect();
  if (!auth) return;
  setupHeaderUser(auth);
  loadCoursesForLoggedIn(auth);
  setupAudioSummarization(auth);
  setupCourseContent(auth);
});

