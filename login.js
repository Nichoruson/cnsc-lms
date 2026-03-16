async function apiLogin({ role, username, password }) {
  if (window.location.protocol === "file:") {
    throw new Error("This must be opened via a local web server (not file://).");
  }
  const base = window.LMS_API_BASE || "../backend/api.php";
  const url = new URL(base, window.location.href);
  url.searchParams.set("action", "login");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ role, username, password }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok !== true) {
    throw new Error(json?.error || `Login failed (${res.status})`);
  }
  return json.data.user;
}

function setError(msg) {
  const el = document.getElementById("loginError");
  if (!el) return;
  el.textContent = msg || "";
  el.style.display = msg ? "block" : "none";
}

function updateUsernameLabel() {
  const role = document.getElementById("loginRole")?.value;
  const label = document.getElementById("usernameLabel");
  if (!label) return;
  label.textContent = role === "instructor" ? "Employee No" : "Student No";
}

document.addEventListener("DOMContentLoaded", () => {
  const existing = localStorage.getItem("lms_auth");
  if (existing) {
    window.location.href = "./index.html";
    return;
  }

  const form = document.getElementById("loginForm");
  const roleEl = document.getElementById("loginRole");
  const userEl = document.getElementById("username");
  const passEl = document.getElementById("password");

  roleEl?.addEventListener("change", updateUsernameLabel);
  updateUsernameLabel();

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    setError("");
    const role = roleEl?.value || "student";
    const username = (userEl?.value || "").trim();
    const password = passEl?.value || "";
    if (!username || !password) {
      setError("Please enter your ID and password.");
      return;
    }

    try {
      const user = await apiLogin({ role, username, password });
      localStorage.setItem("lms_auth", JSON.stringify(user));
      window.location.href = "./index.html";
    } catch (err) {
      const msg = err?.message || "Login failed.";
      if (String(msg).toLowerCase().includes("failed to fetch")) {
        setError("Cannot reach the backend API. Make sure you opened this from Apache/XAMPP (http://localhost/...), not as a file.");
      } else {
        setError(msg);
      }
    }
  });
});

