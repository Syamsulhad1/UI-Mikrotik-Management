const API_BASE_URL = "http://localhost:3000/api";
const LOGIN_KEY = "mikrotik_hotspot_logged_in";

const loginPage = document.querySelector("#loginPage");
const dashboardPage = document.querySelector("#dashboardPage");
const loginForm = document.querySelector("#loginForm");
const loginMessage = document.querySelector("#loginMessage");
const loginPasswordInput = document.querySelector("#loginPassword");
const toggleLoginPassword = document.querySelector("#toggleLoginPassword");
const hotspotForm = document.querySelector("#hotspotForm");
const usersTableBody = document.querySelector("#usersTableBody");
const emptyState = document.querySelector("#emptyState");
const userCount = document.querySelector("#userCount");
const formTitle = document.querySelector("#formTitle");
const submitLabel = document.querySelector("#submitLabel");
const editingId = document.querySelector("#editingId");
const cancelEditButton = document.querySelector("#cancelEditButton");
const refreshButton = document.querySelector("#refreshButton");
const togglePassword = document.querySelector("#togglePassword");
const passwordInput = document.querySelector("#password");
const connectionStatus = document.querySelector("#connectionStatus");
const logoutButton = document.querySelector("#logoutButton");

let users = [];

const hotspotService = {
  async login(payload) {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
    return result;
  },

  async status() {
    const response = await fetch(`${API_BASE_URL}/status`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
    return result;
  },

  async list() {
    const response = await fetch(`${API_BASE_URL}/hotspot-users`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
    return result;
  },

  async create(payload) {
    const response = await fetch(`${API_BASE_URL}/hotspot-users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
    return result;
  },

  async update(id, payload) {
    const response = await fetch(`${API_BASE_URL}/hotspot-users/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
    return result;
  },

  async remove(id) {
    const response = await fetch(`${API_BASE_URL}/hotspot-users/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || result.message);
  },
};

function showLogin() {
  loginPage.classList.remove("hidden");
  dashboardPage.classList.add("hidden");
  loginForm.username.focus();
  if (window.lucide) window.lucide.createIcons();
}

async function showDashboard() {
  loginPage.classList.add("hidden");
  dashboardPage.classList.remove("hidden");
  await refreshUsers();
  if (window.lucide) window.lucide.createIcons();
}

function getLoginPayload() {
  const formData = new FormData(loginForm);

  return {
    username: formData.get("username").trim(),
    password: formData.get("password"),
  };
}

function getFormPayload() {
  const formData = new FormData(hotspotForm);

  return {
    username: formData.get("username").trim(),
    password: formData.get("password").trim(),
    downloadSpeed: Number(formData.get("downloadSpeed")),
    uploadSpeed: Number(formData.get("uploadSpeed")),
  };
}

function validatePayload(payload) {
  if (!payload.username || !payload.password) {
    alert("Username dan password wajib diisi.");
    return false;
  }

  if (payload.downloadSpeed < 1 || payload.uploadSpeed < 1) {
    alert("Kecepatan download dan upload minimal 1 Mbps.");
    return false;
  }

  return true;
}

function renderUsers() {
  usersTableBody.innerHTML = "";
  emptyState.classList.toggle("hidden", users.length > 0);
  userCount.textContent = `${users.length} pengguna hotspot`;

  users.forEach((user) => {
    const password = String(user.password || "");
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><strong>${escapeHtml(user.username)}</strong></td>
      <td><span class="password-mask">${"*".repeat(Math.min(password.length, 10))}</span></td>
      <td><span class="speed-pill">${user.downloadSpeed || "-"} Mbps</span></td>
      <td><span class="speed-pill">${user.uploadSpeed || "-"} Mbps</span></td>
      <td></td>
    `;

    const actionCell = row.querySelector("td:last-child");
    const actions = document.querySelector("#actionButtonsTemplate").content.cloneNode(true);
    actions.querySelector(".edit-action").addEventListener("click", () => startEdit(user));
    actions.querySelector(".delete-action").addEventListener("click", () => deleteUser(user));
    actionCell.append(actions);
    usersTableBody.append(row);
  });

  if (window.lucide) window.lucide.createIcons();
}

function startEdit(user) {
  editingId.value = user.id;
  hotspotForm.username.value = user.username;
  hotspotForm.password.value = user.password;
  hotspotForm.downloadSpeed.value = user.downloadSpeed;
  hotspotForm.uploadSpeed.value = user.uploadSpeed;
  formTitle.textContent = "Edit Pengguna";
  submitLabel.textContent = "Update Pengguna";
  cancelEditButton.classList.remove("hidden");
  hotspotForm.username.focus();
}

function resetFormState() {
  editingId.value = "";
  hotspotForm.username.value = "";
  hotspotForm.password.value = "";
  hotspotForm.downloadSpeed.value = "5";
  hotspotForm.uploadSpeed.value = "2";
  formTitle.textContent = "Tambah Pengguna";
  submitLabel.textContent = "Simpan Pengguna";
  cancelEditButton.classList.add("hidden");
  hotspotForm.username.focus();
}

async function deleteUser(user) {
  const isConfirmed = confirm(`Hapus pengguna ${user.username}?`);
  if (!isConfirmed) return;

  try {
    await hotspotService.remove(user.id);
    users = users.filter((item) => item.id !== user.id);
    renderUsers();
  } catch (error) {
    alert(`Gagal menghapus pengguna: ${error.message}`);
  }
}

async function refreshUsers() {
  try {
    const status = await hotspotService.status();
    connectionStatus.textContent = `Terhubung ${status.host}`;
    users = await hotspotService.list();
  } catch (error) {
    connectionStatus.textContent = "Router tidak terhubung";
    users = [];
    console.error(error);
  }

  renderUsers();
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[character];
  });
}

hotspotForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = getFormPayload();
  if (!validatePayload(payload)) return;

  const currentEditingId = editingId.value;

  try {
    if (currentEditingId) {
      const updatedUser = await hotspotService.update(currentEditingId, payload);
      users = users.map((user) => (user.id === currentEditingId ? updatedUser : user));
    } else {
      const createdUser = await hotspotService.create(payload);
      users = [...users, createdUser];
    }

    resetFormState();
    await refreshUsers();
  } catch (error) {
    alert(`Gagal menyimpan pengguna: ${error.message}`);
  }
});

hotspotForm.addEventListener("reset", (event) => {
  event.preventDefault();
  resetFormState();
});

cancelEditButton.addEventListener("click", resetFormState);
refreshButton.addEventListener("click", refreshUsers);

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "";

  try {
    await hotspotService.login(getLoginPayload());
    sessionStorage.setItem(LOGIN_KEY, "true");
    loginForm.reset();
    await showDashboard();
  } catch (error) {
    loginMessage.textContent = `Login gagal: ${error.message}`;
  }
});

logoutButton.addEventListener("click", () => {
  sessionStorage.removeItem(LOGIN_KEY);
  users = [];
  renderUsers();
  showLogin();
});

toggleLoginPassword.addEventListener("click", () => {
  const isPassword = loginPasswordInput.type === "password";
  loginPasswordInput.type = isPassword ? "text" : "password";
  toggleLoginPassword.title = isPassword ? "Sembunyikan password" : "Tampilkan password";
  toggleLoginPassword.innerHTML = `<i data-lucide="${isPassword ? "eye-off" : "eye"}"></i>`;
  if (window.lucide) window.lucide.createIcons();
});

togglePassword.addEventListener("click", () => {
  const isPassword = passwordInput.type === "password";
  passwordInput.type = isPassword ? "text" : "password";
  togglePassword.title = isPassword ? "Sembunyikan password" : "Tampilkan password";
  togglePassword.innerHTML = `<i data-lucide="${isPassword ? "eye-off" : "eye"}"></i>`;
  if (window.lucide) window.lucide.createIcons();
});

document.addEventListener("DOMContentLoaded", () => {
  if (sessionStorage.getItem(LOGIN_KEY) === "true") {
    showDashboard();
  } else {
    showLogin();
  }
});
