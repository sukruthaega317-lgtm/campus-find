// Standalone CampusFind Frontend JavaScript
// Connects to Java Spring Boot backend API at API_BASE.
const API_BASE = window.CAMPUSFIND_API_BASE || "http://localhost:8080";

let authToken = null;
let currentUser = null;
let reportMode = "lost";
let activeChat = null;
let chatTimer = null;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "onclick") node.addEventListener("click", v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    if (typeof child === "string") node.appendChild(document.createTextNode(child));
    else if (child) node.appendChild(child);
  }
  return node;
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3200);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function showAuthError(msg) {
  const box = document.getElementById("auth-error");
  box.textContent = msg;
  box.classList.toggle("hidden", !msg);
}

// Auth tabs
function setAuthTab(tab) {
  showAuthError("");
  document.getElementById("auth-notice").classList.add("hidden");
  for (const name of ["login", "register", "admin"]) {
    document.getElementById(`tab-${name}`).classList.toggle("active", name === tab);
    document.getElementById(`${name}-form`).classList.toggle("hidden", name !== tab);
  }
}

document.getElementById("tab-login").addEventListener("click", () => setAuthTab("login"));
document.getElementById("tab-register").addEventListener("click", () => setAuthTab("register"));
document.getElementById("tab-admin").addEventListener("click", () => setAuthTab("admin"));
document.getElementById("toggle-login-pw").addEventListener("click", (e) => {
  const input = document.getElementById("login-password");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  e.target.textContent = show ? "Hide" : "Show";
});

function enterApp(user, token) {
  currentUser = user;
  authToken = token;
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
  document.getElementById("user-display").textContent = `${user.fullName} (${user.studentId})`;
  document.getElementById("welcome-heading").textContent = `Welcome back, ${user.fullName.split(" ")[0]}`;
  switchView("dashboard");
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        identifier: document.getElementById("login-identifier").value.trim(),
        password: document.getElementById("login-password").value,
      }),
    });
    enterApp(res.user, res.token);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        fullName: document.getElementById("reg-name").value.trim(),
        studentId: document.getElementById("reg-id").value.trim(),
        department: document.getElementById("reg-dept").value.trim(),
        email: document.getElementById("reg-email").value.trim(),
        password: document.getElementById("reg-password").value,
        confirmPassword: document.getElementById("reg-confirm").value,
      }),
    });
    const registeredEmail = document.getElementById("reg-email").value.trim();
    e.target.reset();
    setAuthTab("login");
    const notice = document.getElementById("auth-notice");
    notice.textContent = res.message || "Account created! Please sign in.";
    notice.classList.remove("hidden");
    document.getElementById("login-identifier").value = registeredEmail;
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById("admin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await api("/api/auth/admin-login", {
      method: "POST",
      body: JSON.stringify({ password: document.getElementById("admin-password").value }),
    });
    enterApp(res.user, res.token);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  if (chatTimer) clearInterval(chatTimer);
  try { await api("/api/auth/logout", { method: "POST" }); } catch {}
  authToken = null;
  currentUser = null;
  document.getElementById("app-shell").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
});

// Navigation
function switchView(view) {
  if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
  document.querySelectorAll(".nav-link").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));

  const titles = {
    dashboard: "Dashboard",
    "report-lost": "Report Lost Item",
    "report-found": "Report Found Item",
    search: "Search Items",
    "my-reports": "My Reports",
    chatbox: "Chatbox",
  };
  document.getElementById("view-title").textContent = titles[view] || "Dashboard";

  if (view === "dashboard") {
    document.getElementById("view-dashboard").classList.remove("hidden");
    loadDashboard();
  } else if (view === "report-lost" || view === "report-found") {
    reportMode = view === "report-found" ? "found" : "lost";
    document.getElementById("report-heading").textContent = reportMode === "found" ? "Report Found Item" : "Report Lost Item";
    document.getElementById("rep-submit").textContent = reportMode === "found" ? "Submit Found Report" : "Submit Lost Report";
    document.getElementById("rep-date").value = new Date().toISOString().slice(0, 10);
    document.getElementById("view-report").classList.remove("hidden");
  } else if (view === "search") {
    document.getElementById("view-search").classList.remove("hidden");
    runSearch();
  } else if (view === "my-reports") {
    document.getElementById("view-my-reports").classList.remove("hidden");
    loadMyReports();
  } else if (view === "chatbox") {
    document.getElementById("view-chatbox").classList.remove("hidden");
    loadThreads();
  }
}

document.querySelectorAll(".nav-link").forEach((btn) =>
  btn.addEventListener("click", () => switchView(btn.dataset.view))
);
document.getElementById("cta-lost").addEventListener("click", () => switchView("report-lost"));
document.getElementById("cta-found").addEventListener("click", () => switchView("report-found"));
document.getElementById("quick-report-btn").addEventListener("click", () => switchView("report-lost"));

function badgeClass(status) {
  if (status === "Possible Match") return "badge Possible";
  return `badge ${status}`;
}

function makeItemCard(item) {
  const media = item.imagePath
    ? el("img", { src: `${API_BASE}${item.imagePath}`, alt: item.title })
    : el("div", { class: "item-placeholder" }, item.category);
  return el(
    "article",
    { class: "item-card", onclick: () => openDetail(item.id) },
    media,
    el(
      "div",
      { class: "item-body" },
      el("span", { class: badgeClass(item.status) }, item.status),
      el("h4", { class: "item-title" }, item.title),
      el("div", { class: "item-meta" }, `${item.category} · ${item.location} · ${item.eventDate}`),
      el("div", { class: "item-meta" }, `Reported by ${item.reporter.fullName}`)
    )
  );
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  const stats = document.getElementById("stats-grid");
  stats.innerHTML = "";
  for (const [label, value] of [
    ["Total Lost Items", data.stats.totalLost],
    ["Found Items", data.stats.totalFound],
    ["Possible Matches", data.stats.possibleMatches],
    ["Returned Items", data.stats.returnedItems],
  ]) {
    stats.appendChild(
      el("div", { class: "stat-card" },
        el("div", { class: "stat-label" }, label),
        el("div", { class: "stat-value" }, String(value)))
    );
  }
  const grid = document.getElementById("recent-grid");
  grid.innerHTML = "";
  if (!data.recentItems.length) {
    grid.appendChild(el("div", { class: "empty" }, "No items reported yet. Reports appear here once submitted."));
  } else {
    data.recentItems.forEach((i) => grid.appendChild(makeItemCard(i)));
  }
}

// Report Submit
document.getElementById("report-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errBox = document.getElementById("report-error");
  errBox.classList.add("hidden");
  try {
    let imagePath = "";
    const file = document.getElementById("rep-image").files[0];
    if (file) {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const up = await api("/api/uploads", { method: "POST", body: JSON.stringify({ dataUrl }) });
      imagePath = up.path;
    }
    await api("/api/items", {
      method: "POST",
      body: JSON.stringify({
        type: reportMode,
        title: document.getElementById("rep-title").value.trim(),
        category: document.getElementById("rep-category").value,
        location: document.getElementById("rep-location").value.trim(),
        eventDate: document.getElementById("rep-date").value,
        description: document.getElementById("rep-desc").value.trim(),
        imagePath,
      }),
    });
    e.target.reset();
    showToast("Report submitted successfully.");
    switchView("my-reports");
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove("hidden");
  }
});

// Search
async function runSearch() {
  const sp = new URLSearchParams();
  const q = document.getElementById("search-q").value.trim();
  const cat = document.getElementById("search-category").value;
  const st = document.getElementById("search-status").value;
  if (q) sp.set("q", q);
  if (cat !== "All") sp.set("category", cat);
  if (st !== "All") sp.set("status", st);
  const res = await api(`/api/items?${sp.toString()}`);
  const grid = document.getElementById("search-grid");
  grid.innerHTML = "";
  if (!res.items.length) {
    grid.appendChild(el("div", { class: "empty" }, "No items found."));
  } else {
    res.items.forEach((i) => grid.appendChild(makeItemCard(i)));
  }
}
document.getElementById("search-btn").addEventListener("click", runSearch);

// My Reports
async function loadMyReports() {
  const res = await api("/api/items?mine=true");
  const list = document.getElementById("my-reports-list");
  list.innerHTML = "";
  if (!res.items.length) {
    list.appendChild(el("div", { class: "empty" }, "You have not submitted any reports yet."));
    return;
  }
  for (const item of res.items) {
    list.appendChild(
      el("div", { class: "report-row" },
        el("div", {},
          el("span", { class: badgeClass(item.status) }, item.status),
          el("h4", { class: "item-title" }, item.title),
          el("div", { class: "item-meta" }, `${item.category} · ${item.location} · ${item.eventDate}`)),
        el("div", { class: "btn-row" },
          el("button", { class: "btn primary", type: "button", onclick: () => openDetail(item.id) }, "View"),
          el("button", {
            class: "btn danger", type: "button",
            onclick: async () => {
              await api(`/api/items/${encodeURIComponent(item.id)}`, { method: "DELETE" });
              showToast("Report deleted.");
              loadMyReports();
            },
          }, "Delete"))
      )
    );
  }
}

// Item Detail Modal + Open Chatbox
async function openDetail(id) {
  const res = await api(`/api/items/${encodeURIComponent(id)}`);
  const item = res.item;
  const badge = document.getElementById("detail-status");
  badge.className = badgeClass(item.status);
  badge.textContent = item.status;

  const body = document.getElementById("detail-body");
  body.innerHTML = "";
  body.appendChild(el("h2", {}, item.title));
  body.appendChild(el("p", { class: "muted" }, `${item.category} · ${item.location} · ${item.eventDate}`));
  body.appendChild(el("p", {}, item.description));
  body.appendChild(el("p", { class: "item-meta" }, `Reported by ${item.reporter.fullName}`));

  if (item.reporterId !== currentUser.userId) {
    body.appendChild(
      el("button", {
        class: "btn primary", type: "button",
        onclick: () => {
          document.getElementById("detail-modal").classList.add("hidden");
          activeChat = { itemId: item.id, itemTitle: item.title, partnerId: item.reporterId, partnerName: item.reporter.fullName };
          switchView("chatbox");
        },
      }, "Open Chatbox")
    );
  }

  if (res.possibleMatches && res.possibleMatches.length) {
    const box = el("div", { class: "panel" }, el("h4", {}, "Possible Match Found (verify before returning)"));
    for (const m of res.possibleMatches) {
      box.appendChild(el("p", { class: "item-meta" }, `${m.matchedItem.title} (${m.score}% match) — ${m.reasons.join(" · ")}`));
    }
    body.appendChild(box);
  }
  document.getElementById("detail-modal").classList.remove("hidden");
}
document.getElementById("detail-close").addEventListener("click", () => {
  document.getElementById("detail-modal").classList.add("hidden");
});

// Two-Way Chatbox
async function loadThreads() {
  const res = await api("/api/chats/threads");
  const container = document.getElementById("thread-list");
  container.innerHTML = "";
  for (const t of res.threads) {
    const btn = el(
      "button",
      {
        class: `thread-item ${activeChat && activeChat.itemId === t.itemId && activeChat.partnerId === t.partnerId ? "active" : ""}`,
        type: "button",
        onclick: () => {
          activeChat = { itemId: t.itemId, itemTitle: t.itemTitle, partnerId: t.partnerId, partnerName: t.partnerName };
          loadChatMessages();
        },
      },
      el("div", { style: "font-weight:700;font-size:13px" }, t.partnerName),
      el("div", { class: "item-meta" }, t.itemTitle),
      el("div", { class: "item-meta" }, t.lastMessage)
    );
    container.appendChild(btn);
  }
  if (activeChat) {
    loadChatMessages();
    chatTimer = setInterval(loadChatMessages, 3500);
  } else if (!res.threads.length) {
    document.getElementById("chat-messages").innerHTML = "";
    document.getElementById("chat-messages").appendChild(
      el("div", { class: "empty" }, "No conversations yet. Click Open Chatbox on any report to start chatting.")
    );
  }
}

async function loadChatMessages() {
  if (!activeChat) return;
  document.getElementById("chat-active-header").textContent = `${activeChat.partnerName} — ${activeChat.itemTitle}`;
  const res = await api(`/api/items/${encodeURIComponent(activeChat.itemId)}/chat?partnerId=${encodeURIComponent(activeChat.partnerId)}`);
  const box = document.getElementById("chat-messages");
  box.innerHTML = "";
  for (const m of res.messages) {
    const mine = m.senderId === currentUser.userId;
    box.appendChild(el("div", { class: `bubble ${mine ? "mine" : "theirs"}` }, m.body));
  }
  box.scrollTop = box.scrollHeight;
}

document.getElementById("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!activeChat) return;
  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;
  await api(`/api/items/${encodeURIComponent(activeChat.itemId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ recipientId: activeChat.partnerId, body: text }),
  });
  input.value = "";
  loadChatMessages();
});
