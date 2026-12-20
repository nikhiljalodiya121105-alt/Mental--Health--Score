"use strict";

const API_URL = "const API_URL = "https://mental-health-score-t5na.onrender.com/predict";";

/* Field definitions mirror the backend StudentData model exactly. */
const FIELDS = [
  { name: "Age", label: "Age", type: "int", min: 0, max: 100 },
  { name: "Gender", label: "Gender", type: "choice", options: ["Male", "Female"] },
  { name: "Country", label: "Country", type: "text" },
  { name: "Academic_Level", label: "Academic level", type: "choice",
    options: ["High School", "Undergraduate", "Graduate", "Postgraduate"] },
  { name: "Most_Used_Platform", label: "Most used platform", type: "choice",
    options: ["Facebook", "LinkedIn", "Instagram", "Snapchat", "Twitter", "YouTube",
              "TikTok", "LINE", "KakaoTalk", "VKontakte", "Whatsapp", "WeChat"] },
  { name: "Purpose_Of_Use", label: "Purpose of use", type: "choice",
    options: ["Networking", "Education", "Entertainment", "News"] },
  { name: "Avg_Daily_Usage_Hours", label: "Average daily usage", type: "float", min: 0, max: 24 },
  { name: "Daily_Unlocks", label: "Phone unlocks per day", type: "int", min: 0 },
  { name: "Study_Hours", label: "Study hours", type: "float", min: 0, max: 24 },
  { name: "Physical_Activity_Hours", label: "Physical activity hours", type: "float", min: 0, max: 24 },
  { name: "Sleep_Hours_Per_Night", label: "Sleep hours per night", type: "float", min: 0, max: 24 },
  { name: "Stress_Level", label: "Stress level", type: "choice",
    options: ["Medium", "Low", "Very High", "High"] }
];

const form = document.getElementById("predictForm");
const predictBtn = document.getElementById("predictBtn");
const resetBtn = document.getElementById("resetBtn");
const clearBtn = document.getElementById("clearBtn");
const loading = document.getElementById("loading");
const errorBox = document.getElementById("errorBox");
const errorTitle = document.getElementById("errorTitle");
const errorMessage = document.getElementById("errorMessage");
const errorList = document.getElementById("errorList");
const resultSection = document.getElementById("result");
const resultCard = document.getElementById("resultCard");
const scoreValue = document.getElementById("scoreValue");
const summaryList = document.getElementById("summaryList");

let isLoading = false;
let countFrame = null;

/* ---------- Helpers ---------- */

function readValue(field) {
  if (field.type === "choice" && form.elements[field.name] instanceof RadioNodeList) {
    return form.elements[field.name].value;
  }
  return form.elements[field.name].value.trim();
}

function setFieldError(name, message) {
  const holder = form.querySelector(`[data-error-for="${name}"]`);
  if (!holder) return;
  holder.textContent = message || "";
  const wrapper = holder.closest(".field");
  if (wrapper) wrapper.classList.toggle("invalid", Boolean(message));
}

function clearFieldErrors() {
  FIELDS.forEach((f) => setFieldError(f.name, ""));
}

function hideError() {
  errorBox.hidden = true;
  errorMessage.textContent = "";
  errorList.innerHTML = "";
}

function showError(title, message, details = []) {
  errorTitle.textContent = title;
  errorMessage.textContent = message;
  errorList.innerHTML = "";
  details.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    errorList.appendChild(li);
  });
  errorBox.hidden = false;
  // Restart the shake animation on repeated errors
  errorBox.style.animation = "none";
  void errorBox.offsetWidth;
  errorBox.style.animation = "";
  errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setLoading(state) {
  isLoading = state;
  loading.hidden = !state;
  predictBtn.disabled = state;
  predictBtn.textContent = state ? "Analyzing..." : "Predict my score";
}

/* ---------- Validation ---------- */

function validateField(field) {
  const raw = readValue(field);
  const label = field.label;

  if (raw === "") {
    return { error: field.type === "choice" ? `Select an option for ${label.toLowerCase()}.` : `Enter a value for ${label.toLowerCase()}.` };
  }

  if (field.type === "choice") {
    if (!field.options.includes(raw)) return { error: `Choose a valid option for ${label.toLowerCase()}.` };
    return { value: raw };
  }

  if (field.type === "text") return { value: raw };

  const num = Number(raw);
  if (!Number.isFinite(num)) return { error: `${label} must be a number.` };
  if (field.type === "int" && !Number.isInteger(num)) return { error: `${label} must be a whole number.` };
  if (field.min !== undefined && num < field.min) return { error: `${label} must be ${field.min} or more.` };
  if (field.max !== undefined && num > field.max) return { error: `${label} must be ${field.max} or less.` };
  return { value: num };
}

function buildPayload() {
  clearFieldErrors();
  const payload = {};
  let firstInvalid = null;

  FIELDS.forEach((field) => {
    const result = validateField(field);
    if (result.error) {
      setFieldError(field.name, result.error);
      if (!firstInvalid) firstInvalid = field.name;
    } else {
      payload[field.name] = result.value;
    }
  });

  if (firstInvalid) {
    const el = form.elements[firstInvalid];
    const target = el instanceof RadioNodeList ? el[0] : el;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus({ preventScroll: true });
    return null;
  }
  return payload;
}

/* ---------- API ---------- */

function describe422(body) {
  // FastAPI returns { detail: [ { loc: ["body", "Age"], msg: "..." }, ... ] }
  if (!body || !Array.isArray(body.detail)) return [];
  return body.detail.map((item) => {
    const loc = Array.isArray(item.loc) ? item.loc.filter((p) => p !== "body").join(" > ") : "";
    return loc ? `${loc}: ${item.msg}` : String(item.msg);
  });
}

async function requestPrediction(payload) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload)
    });
  } catch (networkError) {
    const err = new Error("connection");
    err.kind = "connection";
    throw err;
  }

  let body = null;
  try {
    body = await response.json();
  } catch (parseError) {
    body = null;
  }

  if (response.status === 422) {
    const err = new Error("validation");
    err.kind = "validation";
    err.details = describe422(body);
    throw err;
  }
  if (response.status >= 500) {
    const err = new Error("server");
    err.kind = "server";
    throw err;
  }
  if (!response.ok) {
    const err = new Error("http");
    err.kind = "http";
    err.status = response.status;
    throw err;
  }
  if (!body || typeof body.predicted_mental_health_score !== "number") {
    const err = new Error("unexpected");
    err.kind = "unexpected";
    throw err;
  }
  return body;
}

function handleApiError(err) {
  switch (err.kind) {
    case "connection":
      showError(
        "Can't reach the server",
        "Make sure the backend is running at http://127.0.0.1:8000 (run: uvicorn main:app --reload), then try again."
      );
      break;
    case "validation":
      showError(
        "Some values were rejected",
        "The server could not accept the data you entered. Check these fields and try again.",
        err.details
      );
      break;
    case "server":
      showError(
        "The server hit a problem",
        "The prediction could not be completed. Check your backend terminal for details, then try again."
      );
      break;
    case "unexpected":
      showError(
        "Unexpected response",
        "The server replied, but the response did not include a prediction score."
      );
      break;
    case "http":
      showError("Request failed", `The server returned status ${err.status}. Please try again.`);
      break;
    default:
      showError("Something went wrong", "An unexpected error occurred. Please try again.");
  }
}

/* ---------- Result display ---------- */

function animateScore(target) {
  cancelAnimationFrame(countFrame);
  const decimals = 2;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    scoreValue.textContent = target.toFixed(decimals);
    return;
  }
  const duration = 900;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    scoreValue.textContent = (target * eased).toFixed(decimals);
    if (t < 1) countFrame = requestAnimationFrame(tick);
  };
  countFrame = requestAnimationFrame(tick);
}

function renderSummary(payload) {
  summaryList.innerHTML = "";
  FIELDS.forEach((field) => {
    const row = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = field.label;
    dd.textContent = payload[field.name];
    row.append(dt, dd);
    summaryList.appendChild(row);
  });
}

function showResult(data, payload) {
  renderSummary(payload);
  resultSection.hidden = false;
  // Re-trigger the entrance animation each time
  resultCard.style.animation = "none";
  void resultCard.offsetWidth;
  resultCard.style.animation = "";
  animateScore(data.predicted_mental_health_score);
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  resultCard.focus({ preventScroll: true });
}

function clearResult() {
  cancelAnimationFrame(countFrame);
  resultSection.hidden = true;
  scoreValue.textContent = "0";
  summaryList.innerHTML = "";
  document.getElementById("assessment").scrollIntoView({ behavior: "smooth" });
}

/* ---------- Events ---------- */

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isLoading) return;

  hideError();
  const payload = buildPayload();
  if (!payload) return;

  resultSection.hidden = true;
  setLoading(true);
  try {
    const data = await requestPrediction(payload);
    setLoading(false);
    showResult(data, payload);
  } catch (err) {
    setLoading(false);
    handleApiError(err);
  }
});

resetBtn.addEventListener("click", () => {
  if (isLoading) return;
  form.reset();
  clearFieldErrors();
  hideError();
});

clearBtn.addEventListener("click", clearResult);

// Clear a field's error as soon as the person edits it
form.addEventListener("input", (event) => {
  const name = event.target.name;
  if (name) setFieldError(name, "");
});

// Mobile navigation
const navToggle = document.getElementById("navToggle");
const navLinks = document.getElementById("navLinks");
navToggle.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});
navLinks.addEventListener("click", (event) => {
  if (event.target.tagName === "A") {
    navLinks.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
  }
});

document.getElementById("year").textContent = new Date().getFullYear();
