
"use strict";

/* ==========================================
   MASTERMIND HISABPRO
   PREMIUM ONLINE ACCOUNTING APP

   Frontend:
   Cloudflare Pages

   Backend:
   Cloudflare Pages Functions + D1

   Existing API endpoints preserved.
========================================== */


/* ==========================================
   APPLICATION STATE
========================================== */

let people = [];
let transactions = [];

let currentPersonId = null;

let isAdmin = false;
let isLoading = false;
let adminStatusChecked = false;
let writeInProgress = false;

const API_BASE = "/api";

const $ = id => document.getElementById(id);


/* ==========================================
   BASIC UTILITIES
========================================== */

function money(value) {
  const amount = Number(value) || 0;

  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 2
  }).format(amount);
}


function numberFormat(value) {
  return new Intl.NumberFormat("en-BD").format(
    Number(value) || 0
  );
}


function localDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}


function formatDate(value) {
  if (!value) return "তারিখ নেই";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("bn-BD", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}


function isValidDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value).trim()
  );

  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(0);

  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}


function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[char];
  });
}


function message(text, type = "info") {
  if (typeof window.showMessage === "function") {
    window.showMessage(text, type);
    return;
  }

  alert(text);
}


function element(tag, className, text) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== undefined && text !== null) {
    node.textContent = String(text);
  }

  return node;
}


function button(text, className, onClick) {
  const node = element("button", className, text);

  node.type = "button";

  if (typeof onClick === "function") {
    node.addEventListener("click", onClick);
  }

  return node;
}


function getPersonId(transaction) {
  return transaction.personId ??
    transaction.person_id ??
    transaction.person ??
    null;
}


function getPersonName(personId) {
  const person = people.find(
    item => String(item.id) === String(personId)
  );

  return person ? person.name : "অজানা ব্যক্তি";
}


function getTransactionType(transaction) {
  return String(transaction.type || "").toLowerCase();
}


function isDeposit(transaction) {
  return getTransactionType(transaction) === "deposit";
}


function isWithdraw(transaction) {
  return getTransactionType(transaction) === "withdraw";
}


function transactionAmount(transaction) {
  return Number(transaction.amount) || 0;
}


function sortTransactions(items) {
  return [...items].sort((a, b) => {
    const dateCompare = String(b.date || "").localeCompare(
      String(a.date || "")
    );

    if (dateCompare !== 0) return dateCompare;

    return Number(b.id || 0) - Number(a.id || 0);
  });
}


/* ==========================================
   CINEMATIC NUMBER ANIMATION
========================================== */

function animateNumber(node, targetValue, formatter) {
  if (!node) return;

  const target = Number(targetValue) || 0;

  const reducedMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (
    reducedMotion ||
    typeof window.requestAnimationFrame !== "function"
  ) {
    if (node.__numberAnimationFrame) {
      cancelAnimationFrame(node.__numberAnimationFrame);
    }

    node.__numberAnimationFrame = null;
    node.__numberAnimationCurrent = target;
    node.__numberAnimationTarget = target;

    node.textContent = formatter(target);

    return;
  }

  if (node.__numberAnimationFrame) {
    cancelAnimationFrame(node.__numberAnimationFrame);
  }

  const previousTarget = Number(
    node.__numberAnimationTarget
  );

  const previousCurrent = Number(
    node.__numberAnimationCurrent
  );

  let startValue = 0;

  if (Number.isFinite(previousCurrent)) {
    startValue = previousCurrent;
  } else if (Number.isFinite(previousTarget)) {
    startValue = previousTarget;
  }

  node.__numberAnimationTarget = target;

  const difference = target - startValue;

  if (Math.abs(difference) < 0.001) {
    node.__numberAnimationCurrent = target;
    node.textContent = formatter(target);
    return;
  }

  const duration = 700;
  const startTime = performance.now();

  function updateNumber(currentTime) {
    const elapsed = currentTime - startTime;

    const progress = Math.min(elapsed / duration, 1);

    const easedProgress = 1 - Math.pow(
      1 - progress,
      3
    );

    const currentValue = startValue +
      difference * easedProgress;

    node.__numberAnimationCurrent = currentValue;

    node.textContent = formatter(
      progress >= 1 ? target : currentValue
    );

    if (progress < 1) {
      node.__numberAnimationFrame =
        requestAnimationFrame(updateNumber);
    } else {
      node.__numberAnimationFrame = null;
      node.__numberAnimationCurrent = target;
      node.__numberAnimationTarget = target;
      node.textContent = formatter(target);
    }
  }

  node.__numberAnimationFrame =
    requestAnimationFrame(updateNumber);
}


/* ==========================================
   API REQUEST SYSTEM
========================================== */

async function apiRequest(path, options = {}) {
  const config = {
    method: options.method || "GET",
    credentials: "same-origin",
    headers: {
      "Accept": "application/json",
      ...(options.headers || {})
    }
  };

  if (options.body !== undefined) {
    config.headers["Content-Type"] = "application/json";
    config.body = JSON.stringify(options.body);
  }

  const response = await fetch(API_BASE + path, config);

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (response.status === 401) {
    if (!path.includes("/admin/login")) {
      isAdmin = false;
      updateAdminUI();
    }

    const error = new Error(
      data.error || "এই কাজের জন্য Admin Login প্রয়োজন।"
    );

    error.status = 401;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(
      data.error || data.message || "সার্ভারে সমস্যা হয়েছে।"
    );

    error.status = response.status;
    throw error;
  }

  return data;
}


/* ==========================================
   ADMIN WRITE CONTROL
========================================== */

function requireAdmin() {
  if (!isAdmin) {
    message("এই কাজের জন্য Admin Login প্রয়োজন।", "warning");

    showPage("admin");

    return false;
  }

  return true;
}


async function adminWriteRequest(path, options = {}) {
  if (!requireAdmin()) {
    throw new Error("Admin Login প্রয়োজন।");
  }

  if (writeInProgress) {
    throw new Error("আগের কাজটি সম্পন্ন হওয়ার অপেক্ষা করুন।");
  }

  writeInProgress = true;

  try {
    return await apiRequest(path, options);
  } finally {
    writeInProgress = false;
  }
}


/* ==========================================
   PAGE NAVIGATION
========================================== */

function showPage(pageName) {
  const pageMap = {
    dashboard: "dashboardPage",
    people: "peoplePage",
    transactions: "transactionsPage",
    backup: "backupPage",
    admin: "adminPage",
    personDetails: "personDetailsPage"
  };

  const targetId = pageMap[pageName];

  if (!targetId) return;

  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
    page.classList.add("hidden");
  });

  const target = $(targetId);

  if (target) {
    target.classList.remove("hidden");
    target.classList.add("active");
  }

  document.querySelectorAll(".nav-btn[data-page]").forEach(nav => {
    nav.classList.toggle(
      "active",
      nav.dataset.page === pageName
    );
  });

  if (pageName === "people") {
    renderPeople();
  }

  if (pageName === "transactions") {
    renderTransactions();
  }

  if (pageName === "dashboard") {
    renderDashboard();
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


/* ==========================================
   ACCOUNT CALCULATIONS
========================================== */

function calculatePerson(personId) {
  const personTransactions = transactions.filter(
    transaction =>
      String(getPersonId(transaction)) === String(personId)
  );

  let deposit = 0;
  let withdraw = 0;

  personTransactions.forEach(transaction => {
    if (isDeposit(transaction)) {
      deposit += transactionAmount(transaction);
    }

    if (isWithdraw(transaction)) {
      withdraw += transactionAmount(transaction);
    }
  });

  return {
    deposit,
    withdraw,
    balance: deposit - withdraw,
    count: personTransactions.length
  };
}


function calculateTotals() {
  let deposit = 0;
  let withdraw = 0;

  transactions.forEach(transaction => {
    if (isDeposit(transaction)) {
      deposit += transactionAmount(transaction);
    }

    if (isWithdraw(transaction)) {
      withdraw += transactionAmount(transaction);
    }
  });

  return {
    deposit,
    withdraw,
    balance: deposit - withdraw,
    people: people.length,
    transactions: transactions.length
  };
}


/* ==========================================
   ADMIN UI
========================================== */

function updateAdminUI() {
  const loginPanel = $("adminLoginPanel");
  const activePanel = $("adminActivePanel");

  if (loginPanel) {
    loginPanel.hidden = isAdmin;
  }

  if (activePanel) {
    activePanel.hidden = !isAdmin;
  }

  document.querySelectorAll(".admin-only").forEach(item => {
    item.hidden = !isAdmin;
  });

  const statusText = $("adminStatusText");

  if (statusText) {
    statusText.textContent = isAdmin
      ? "Admin access সক্রিয় আছে।"
      : "Admin access বন্ধ আছে।";
  }
}


async function refreshAdminStatus() {
  try {
    const result = await apiRequest("/admin/status");

    isAdmin = Boolean(
      result.authenticated ??
      result.isAdmin ??
      result.admin
    );

    adminStatusChecked = true;

    updateAdminUI();

    return isAdmin;

  } catch (error) {
    console.error("Admin status error:", error);

    isAdmin = false;
    adminStatusChecked = true;

    updateAdminUI();

    return false;
  }
}


/* ==========================================
   ADMIN LOGIN
========================================== */

async function adminLogin(event) {
  event.preventDefault();

  const input = $("adminCodeInput");

  if (!input) return;

  const code = input.value.trim();

  if (!code) {
    message("Admin Code লিখুন।", "warning");
    return;
  }

  const submitButton = event.submitter ||
    $("adminLoginForm").querySelector('[type="submit"]');

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "যাচাই হচ্ছে...";
  }

  try {
    await apiRequest("/admin/login", {
      method: "POST",
      body: { code }
    });

    input.value = "";

    await refreshAdminStatus();

    if (!isAdmin) {
      throw new Error("Admin access যাচাই করা যায়নি।");
    }

    message("Admin Login সফল হয়েছে।", "success");

    await loadData();

    showPage("admin");

  } catch (error) {
    message(error.message || "Login ব্যর্থ হয়েছে।", "error");

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Admin Panel-এ প্রবেশ";
    }
  }
}


/* ==========================================
   ADMIN LOGOUT
========================================== */

async function adminLogout() {
  try {
    await apiRequest("/admin/logout", {
      method: "POST"
    });

    isAdmin = false;

    updateAdminUI();

    message("Admin Logout সম্পন্ন হয়েছে।", "success");

  } catch (error) {
    message(error.message || "Logout সম্পন্ন হয়নি।", "error");
  }
}


/* ==========================================
   PERSON SELECT OPTIONS
========================================== */

function updatePersonOptions() {
  const select = $("transactionPerson");

  if (!select) return;

  const previousValue = select.value;

  select.innerHTML = "";

  const defaultOption = document.createElement("option");

  defaultOption.value = "";
  defaultOption.textContent = "ব্যক্তি নির্বাচন করুন";

  select.appendChild(defaultOption);

  people.forEach(person => {
    const option = document.createElement("option");

    option.value = person.id;
    option.textContent = person.name;

    select.appendChild(option);
  });

  if (
    previousValue &&
    people.some(person => String(person.id) === String(previousValue))
  ) {
    select.value = previousValue;
  }
}


/* ==========================================
   ADD PERSON
========================================== */

async function addPerson(event) {
  event.preventDefault();

  if (!requireAdmin()) return;

  const input = $("personNameInput");

  const name = input.value.trim();

  if (!name) {
    message("ব্যক্তির নাম লিখুন।", "warning");
    return;
  }

  try {
    await adminWriteRequest("/people", {
      method: "POST",
      body: { name }
    });

    input.value = "";

    await loadData();

    message("নতুন ব্যক্তি যোগ হয়েছে।", "success");

  } catch (error) {
    message(error.message || "ব্যক্তি যোগ করা যায়নি।", "error");
  }
}


/* ==========================================
   EDIT PERSON
========================================== */

async function editPerson(personId) {
  if (!requireAdmin()) return;

  const person = people.find(
    item => String(item.id) === String(personId)
  );

  if (!person) return;

  const newName = prompt("নতুন নাম লিখুন:", person.name);

  if (newName === null) return;

  const name = newName.trim();

  if (!name) {
    message("নাম খালি রাখা যাবে না।", "warning");
    return;
  }

  try {
    await adminWriteRequest(
      `/people/${encodeURIComponent(personId)}`,
      {
        method: "PUT",
        body: { name }
      }
    );

    await loadData();

    message("ব্যক্তির নাম পরিবর্তন হয়েছে।", "success");

  } catch (error) {
    message(error.message || "নাম পরিবর্তন করা যায়নি।", "error");
  }
}


/* ==========================================
   DELETE PERSON
========================================== */

async function deletePerson(personId) {
  if (!requireAdmin()) return;

  const person = people.find(
    item => String(item.id) === String(personId)
  );

  if (!person) return;

  const confirmed = confirm(
    `"${person.name}"-কে মুছে ফেলতে চান?\n\nএই ব্যক্তির সঙ্গে সম্পর্কিত লেনদেনও মুছে যেতে পারে।`
  );

  if (!confirmed) return;

  try {
    await adminWriteRequest(
      `/people/${encodeURIComponent(personId)}`,
      {
        method: "DELETE"
      }
    );

    if (String(currentPersonId) === String(personId)) {
      currentPersonId = null;
    }

    await loadData();

    message("ব্যক্তি মুছে ফেলা হয়েছে।", "success");

  } catch (error) {
    message(error.message || "ব্যক্তি মুছে ফেলা যায়নি।", "error");
  }
}


/* ==========================================
   ADD TRANSACTION
========================================== */

async function addTransaction(event) {
  event.preventDefault();

  if (!requireAdmin()) return;

  const personId = $("transactionPerson").value;
  const type = $("transactionType").value;
  const amount = Number($("transactionAmount").value);
  const date = $("transactionDate").value;
  const note = $("transactionNote").value.trim();

  if (!personId) {
    message("একজন ব্যক্তি নির্বাচন করুন।", "warning");
    return;
  }

  if (!["deposit", "withdraw"].includes(type)) {
    message("সঠিক লেনদেনের ধরন নির্বাচন করুন।", "warning");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    message("সঠিক টাকার পরিমাণ লিখুন।", "warning");
    return;
  }

  if (!isValidDate(date)) {
    message("সঠিক তারিখ নির্বাচন করুন।", "warning");
    return;
  }

  try {
    await adminWriteRequest("/transactions", {
      method: "POST",
      body: {
        personId,
        type,
        amount,
        date,
        note
      }
    });

    $("transactionAmount").value = "";
    $("transactionNote").value = "";

    await loadData();

    message("লেনদেন সংরক্ষণ হয়েছে।", "success");

  } catch (error) {
    message(error.message || "লেনদেন সংরক্ষণ করা যায়নি।", "error");
  }
}


/* ==========================================
   EDIT TRANSACTION
========================================== */

async function editTransaction(transactionId) {
  if (!requireAdmin()) return;

  const transaction = transactions.find(
    item => String(item.id) === String(transactionId)
  );

  if (!transaction) return;

  const amountInput = prompt(
    "নতুন টাকার পরিমাণ লিখুন:",
    transaction.amount
  );

  if (amountInput === null) return;

  const amount = Number(amountInput);

  if (!Number.isFinite(amount) || amount <= 0) {
    message("সঠিক টাকার পরিমাণ লিখুন।", "warning");
    return;
  }

  const dateInput = prompt(
    "নতুন তারিখ লিখুন (YYYY-MM-DD):",
    transaction.date
  );

  if (dateInput === null) return;

  const date = dateInput.trim();

  if (!isValidDate(date)) {
    message("সঠিক তারিখ লিখুন।", "warning");
    return;
  }

  const noteInput = prompt(
    "লেনদেনের বিবরণ:",
    transaction.note || ""
  );

  if (noteInput === null) return;

  try {
    await adminWriteRequest(
      `/transactions/${encodeURIComponent(transactionId)}`,
      {
        method: "PUT",
        body: {
          amount,
          date,
          note: noteInput.trim()
        }
      }
    );

    await loadData();

    message("লেনদেন আপডেট হয়েছে।", "success");

  } catch (error) {
    message(error.message || "লেনদেন আপডেট করা যায়নি।", "error");
  }
}


/* ==========================================
   DELETE TRANSACTION
========================================== */

async function deleteTransaction(transactionId) {
  if (!requireAdmin()) return;

  const confirmed = confirm(
    "এই লেনদেনটি মুছে ফেলতে চান?"
  );

  if (!confirmed) return;

  try {
    await adminWriteRequest(
      `/transactions/${encodeURIComponent(transactionId)}`,
      {
        method: "DELETE"
      }
    );

    await loadData();

    message("লেনদেন মুছে ফেলা হয়েছে।", "success");

  } catch (error) {
    message(error.message || "লেনদেন মুছে ফেলা যায়নি।", "error");
  }
}


/* ==========================================
   LOAD DATA
========================================== */

async function loadData() {
  if (isLoading) return;

  isLoading = true;

  try {
    const result = await apiRequest("/data");

    const data = result.data || result;

    people = Array.isArray(data.people)
      ? data.people
      : [];

    transactions = Array.isArray(data.transactions)
      ? data.transactions
      : [];

    updatePersonOptions();

    renderDashboard();
    renderPeople();
    renderTransactions();

    if (currentPersonId !== null) {
      const personExists = people.some(
        item => String(item.id) === String(currentPersonId)
      );

      if (personExists) {
        renderPersonDetails(currentPersonId);
      } else {
        currentPersonId = null;
      }
    }

  } catch (error) {
    console.error("Data loading error:", error);

    message(
      error.message || "ডেটা লোড করা যায়নি।",
      "error"
    );

  } finally {
    isLoading = false;
  }
}


/* ==========================================
   PERSON CARD
========================================== */

function createPersonCard(person, compact = false) {
  const card = element("article", "person-card");

  const stats = calculatePerson(person.id);

  const title = element("h3", "", person.name);

  const count = element(
    "p",
    "",
    `মোট লেনদেন: ${numberFormat(stats.count)}`
  );

  const balance = element(
    "div",
    "person-balance",
    money(stats.balance)
  );

  const deposit = element(
    "p",
    "person-deposit",
    `জমা: ${money(stats.deposit)}`
  );

  const withdraw = element(
    "p",
    "person-withdraw",
    `উত্তোলন: ${money(stats.withdraw)}`
  );

  card.append(title, count, balance, deposit, withdraw);

  card.addEventListener("click", event => {
    if (event.target.closest("button")) return;

    currentPersonId = person.id;

    renderPersonDetails(person.id);

    showPage("personDetails");
  });

  if (!compact && isAdmin) {
    const actions = element("div", "person-actions");

    actions.append(
      button("Edit", "secondary-action", () => {
        editPerson(person.id);
      }),
      button("Delete", "danger-action", () => {
        deletePerson(person.id);
      })
    );

    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    actions.style.marginTop = "14px";

    card.appendChild(actions);
  }

  return card;
}


/* ==========================================
   DASHBOARD
========================================== */

function renderDashboard() {
  const totals = calculateTotals();

  animateNumber(
    $("totalBalance"),
    totals.balance,
    money
  );

  animateNumber(
    $("totalDeposit"),
    totals.deposit,
    money
  );

  animateNumber(
    $("totalWithdraw"),
    totals.withdraw,
    money
  );

  animateNumber(
    $("totalPeople"),
    totals.people,
    numberFormat
  );

  animateNumber(
    $("totalTransactions"),
    totals.transactions,
    numberFormat
  );

  renderRecentTransactions();
  renderRecentPeople();
}


function renderRecentPeople() {
  const container = $("recentPeople");

  if (!container) return;

  container.innerHTML = "";

  if (!people.length) {
    container.appendChild(
      element("p", "empty-message", "এখনো কোনো ব্যক্তি যোগ করা হয়নি।")
    );

    return;
  }

  people.slice(0, 4).forEach(person => {
    container.appendChild(createPersonCard(person, true));
  });
}


function renderRecentTransactions() {
  const container = $("recentTransactions");

  if (!container) return;

  container.innerHTML = "";

  const recent = sortTransactions(transactions).slice(0, 5);

  if (!recent.length) {
    container.appendChild(
      element("p", "empty-message", "এখনো কোনো লেনদেন নেই।")
    );

    return;
  }

  recent.forEach(transaction => {
    container.appendChild(
      createTransactionCard(transaction, false)
    );
  });
}


/* ==========================================
   PEOPLE PAGE
========================================== */

function renderPeople() {
  const container = $("peopleList");

  if (!container) return;

  container.innerHTML = "";

  const search = $("peopleSearch");

  const query = search
    ? search.value.trim().toLowerCase()
    : "";

  const filtered = people.filter(person =>
    String(person.name || "").toLowerCase().includes(query)
  );

  if (!filtered.length) {
    container.appendChild(
      element("p", "empty-message", "কোনো ব্যক্তি পাওয়া যায়নি।")
    );

    return;
  }

  filtered.forEach(person => {
    container.appendChild(createPersonCard(person));
  });
}


/* ==========================================
   TRANSACTION CARD
========================================== */

function createTransactionCard(transaction, allowActions = true) {
  const card = element("article", "transaction-card");

  const left = element("div", "transaction-info");

  const personName = getPersonName(
    getPersonId(transaction)
  );

  const title = element("h4", "", personName);

  const typeText = isDeposit(transaction)
    ? "জমা"
    : isWithdraw(transaction)
      ? "উত্তোলন"
      : "অন্যান্য";

  const details = element(
    "p",
    "",
    `${typeText} · ${formatDate(transaction.date)}`
  );

  const note = element(
    "p",
    "",
    transaction.note || "কোনো বিবরণ নেই"
  );

  left.append(title, details, note);

  const right = element("div", "transaction-right");

  const amountClass = isDeposit(transaction)
    ? "amount deposit"
    : "amount withdraw";

  const amount = element(
    "div",
    amountClass,
    `${isDeposit(transaction) ? "+" : isWithdraw(transaction) ? "−" : ""}${money(transactionAmount(transaction))}`
  );

  right.appendChild(amount);

  if (allowActions && isAdmin) {
    const actions = element("div", "transaction-actions");

    actions.style.display = "flex";
    actions.style.gap = "6px";
    actions.style.marginTop = "8px";
    actions.style.flexWrap = "wrap";

    actions.append(
      button("Edit", "secondary-action", () => {
        editTransaction(transaction.id);
      }),
      button("Delete", "danger-action", () => {
        deleteTransaction(transaction.id);
      })
    );

    right.appendChild(actions);
  }

  card.append(left, right);

  return card;
}


/* ==========================================
   TRANSACTIONS PAGE
========================================== */

function renderTransactions() {
  const container = $("transactionList");

  if (!container) return;

  container.innerHTML = "";

  const search = $("transactionSearch");
  const filter = $("transactionFilter");

  const query = search
    ? search.value.trim().toLowerCase()
    : "";

  const typeFilter = filter
    ? filter.value
    : "all";

  let filtered = sortTransactions(transactions);

  if (typeFilter !== "all") {
    filtered = filtered.filter(
      transaction => getTransactionType(transaction) === typeFilter
    );
  }

  if (query) {
    filtered = filtered.filter(transaction => {
      const personName = getPersonName(
        getPersonId(transaction)
      ).toLowerCase();

      const note = String(
        transaction.note || ""
      ).toLowerCase();

      return personName.includes(query) ||
        note.includes(query) ||
        String(transaction.date || "").includes(query);
    });
  }

  if (!filtered.length) {
    container.appendChild(
      element("p", "empty-message", "কোনো লেনদেন পাওয়া যায়নি।")
    );

    return;
  }

  filtered.forEach(transaction => {
    container.appendChild(
      createTransactionCard(transaction)
    );
  });
}


/* ==========================================
   PERSON DETAILS
========================================== */

function renderPersonDetails(personId) {
  const container = $("personDetails");

  if (!container) return;

  container.innerHTML = "";

  const person = people.find(
    item => String(item.id) === String(personId)
  );

  if (!person) {
    container.appendChild(
      element("p", "empty-message", "ব্যক্তির হিসাব পাওয়া যায়নি।")
    );

    return;
  }

  const stats = calculatePerson(personId);

  const heading = element("div", "person-detail-heading");

  const name = element("h2", "", person.name);

  const totalBalance = element(
    "h3",
    "person-detail-balance",
    money(stats.balance)
  );

  const summary = element("div", "person-summary");

  summary.style.display = "grid";
  summary.style.gridTemplateColumns = "repeat(auto-fit, minmax(130px, 1fr))";
  summary.style.gap = "10px";
  summary.style.margin = "18px 0";

  const depositBox = element("div", "person-summary-item");
  depositBox.append(
    element("p", "", "মোট জমা"),
    element("h3", "", money(stats.deposit))
  );

  const withdrawBox = element("div", "person-summary-item");
  withdrawBox.append(
    element("p", "", "মোট উত্তোলন"),
    element("h3", "", money(stats.withdraw))
  );

  const countBox = element("div", "person-summary-item");
  countBox.append(
    element("p", "", "মোট লেনদেন"),
    element("h3", "", numberFormat(stats.count))
  );

  [depositBox, withdrawBox, countBox].forEach(box => {
    box.style.padding = "13px";
    box.style.background = "var(--surface-solid)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "13px";
  });

  summary.append(depositBox, withdrawBox, countBox);

  heading.append(name, totalBalance);

  container.append(heading, summary);

  if (isAdmin) {
    const actions = element("div", "person-detail-actions");

    actions.style.display = "flex";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "9px";
    actions.style.marginBottom = "20px";

    actions.append(
      button("নাম পরিবর্তন", "secondary-action", () => {
        editPerson(personId);
      }),
      button("ব্যক্তি মুছুন", "danger-action", () => {
        deletePerson(personId);
      })
    );

    container.appendChild(actions);
  }

  const historyHeading = element(
    "h3",
    "",
    "লেনদেনের ইতিহাস"
  );

  historyHeading.style.marginBottom = "12px";

  container.appendChild(historyHeading);

  const history = sortTransactions(
    transactions.filter(
      transaction =>
        String(getPersonId(transaction)) === String(personId)
    )
  );

  if (!history.length) {
    container.appendChild(
      element("p", "empty-message", "এই ব্যক্তির কোনো লেনদেন নেই।")
    );

    return;
  }

  const list = element("div", "record-list");

  history.forEach(transaction => {
    list.appendChild(
      createTransactionCard(transaction)
    );
  });

  container.appendChild(list);
}


/* ==========================================
   DOWNLOAD FILE
========================================== */

function downloadFile(content, filename, mimeType) {
  const blob = new Blob(
    [content],
    { type: mimeType }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}


/* ==========================================
   BACKUP EXPORT
========================================== */

async function exportBackup() {
  try {
    const result = await apiRequest("/data");

    const data = result.data || result;

    const backup = {
      app: "MASTERMIND HisabPro",
      version: 1,
      exportedAt: new Date().toISOString(),
      people: Array.isArray(data.people) ? data.people : [],
      transactions: Array.isArray(data.transactions)
        ? data.transactions
        : []
    };

    downloadFile(
      JSON.stringify(backup, null, 2),
      `MASTERMIND-HisabPro-Backup-${localDate()}.json`,
      "application/json;charset=utf-8"
    );

    message("Backup ডাউনলোড হয়েছে।", "success");

  } catch (error) {
    message(error.message || "Backup তৈরি করা যায়নি।", "error");
  }
}


/* ==========================================
   BACKUP VALIDATION
========================================== */

function validateBackup(data) {
  if (!data || typeof data !== "object") {
    throw new Error("সঠিক Backup ফাইল নয়।");
  }

  if (!Array.isArray(data.people)) {
    throw new Error("Backup-এ People তালিকা পাওয়া যায়নি।");
  }

  if (!Array.isArray(data.transactions)) {
    throw new Error("Backup-এ Transactions তালিকা পাওয়া যায়নি।");
  }

  if (data.people.length > 100000 ||
      data.transactions.length > 500000) {
    throw new Error("Backup ফাইলের আকার অনুমোদিত সীমার বাইরে।");
  }

  data.people.forEach(person => {
    if (!person || typeof person.name !== "string" ||
        !person.name.trim()) {
      throw new Error("Backup-এ ভুল ব্যক্তির তথ্য রয়েছে।");
    }
  });

  data.transactions.forEach(transaction => {
    const amount = Number(transaction?.amount);

    if (
      !transaction ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !["deposit", "withdraw"].includes(
        String(transaction.type || "").toLowerCase()
      ) ||
      !isValidDate(transaction.date)
    ) {
      throw new Error("Backup-এ ভুল লেনদেনের তথ্য রয়েছে।");
    }
  });

  return true;
}


/* ==========================================
   BACKUP IMPORT
========================================== */

async function importBackup(file) {
  if (!requireAdmin()) return;

  if (!file) return;

  if (file.size > 20 * 1024 * 1024) {
    message("Backup ফাইল ২০ MB-এর বেশি হতে পারবে না।", "warning");
    return;
  }

  try {
    const text = await file.text();

    const backup = JSON.parse(text);

    validateBackup(backup);

    const confirmed = confirm(
      `Backup Import করতে চান?\n\nব্যক্তি: ${backup.people.length}\nলেনদেন: ${backup.transactions.length}\n\nবর্তমান ডেটা পরিবর্তিত হতে পারে। আগে বর্তমান ডেটার Backup রাখুন।`
    );

    if (!confirmed) return;

    await adminWriteRequest("/admin/backup/import", {
      method: "POST",
      body: {
        people: backup.people,
        transactions: backup.transactions
      }
    });

    await loadData();

    message("Backup Import সম্পন্ন হয়েছে।", "success");

  } catch (error) {
    message(
      error.message || "Backup Import করা যায়নি।",
      "error"
    );

  } finally {
    const input = $("backupFile");

    if (input) input.value = "";
  }
}


/* ==========================================
   CSV EXPORT
========================================== */

function csvEscape(value) {
  const text = String(value ?? "");

  return `"${text.replace(/"/g, '""')}"`;
}


async function exportCSV() {
  try {
    const result = await apiRequest("/data");

    const data = result.data || result;

    const exportPeople = Array.isArray(data.people)
      ? data.people
      : [];

    const exportTransactions = Array.isArray(data.transactions)
      ? data.transactions
      : [];

    const rows = [
      [
        "Person",
        "Type",
        "Amount",
        "Date",
        "Note"
      ]
    ];

    exportTransactions.forEach(transaction => {
      const person = exportPeople.find(
        item => String(item.id) === String(getPersonId(transaction))
      );

      rows.push([
        person?.name || "Unknown",
        getTransactionType(transaction),
        transaction.amount,
        transaction.date,
        transaction.note || ""
      ]);
    });

    const csv = "\uFEFF" + rows.map(row =>
      row.map(csvEscape).join(",")
    ).join("\r\n");

    downloadFile(
      csv,
      `MASTERMIND-HisabPro-Report-${localDate()}.csv`,
      "text/csv;charset=utf-8"
    );

    message("CSV রিপোর্ট ডাউনলোড হয়েছে।", "success");

  } catch (error) {
    message(error.message || "CSV তৈরি করা যায়নি।", "error");
  }
}


/* ==========================================
   CLEAR ALL DATA
========================================== */

async function clearData() {
  if (!requireAdmin()) return;

  const firstConfirm = confirm(
    "সতর্কতা!\n\nআপনি কি সত্যিই সব ব্যক্তি ও লেনদেন মুছে ফেলতে চান?"
  );

  if (!firstConfirm) return;

  const secondConfirm = confirm(
    "এই কাজের ফলে হিসাবের তথ্য মুছে যেতে পারে। Backup রাখা আছে কি?"
  );

  if (!secondConfirm) return;

  try {
    await adminWriteRequest("/admin/data", {
      method: "DELETE"
    });

    currentPersonId = null;

    await loadData();

    message("সব ডেটা মুছে ফেলা হয়েছে।", "success");

  } catch (error) {
    message(error.message || "ডেটা মুছে ফেলা যায়নি।", "error");
  }
}


/* ==========================================
   QUICK ACTIONS
========================================== */

function focusPersonForm() {
  if (!requireAdmin()) return;

  showPage("dashboard");

  setTimeout(() => {
    $("personNameInput")?.focus();
  }, 100);
}


function focusTransactionForm() {
  if (!requireAdmin()) return;

  showPage("dashboard");

  setTimeout(() => {
    $("transactionPerson")?.focus();
  }, 100);
}


/* ==========================================
   EVENT SETUP
========================================== */

function setupEvents() {

  /* Navigation */

  document.querySelectorAll("[data-page]").forEach(item => {
    item.addEventListener("click", () => {
      const page = item.dataset.page;

      if (page) showPage(page);
    });
  });


  /* Person form */

  $("personForm")?.addEventListener(
    "submit",
    addPerson
  );


  /* Transaction form */

  $("transactionForm")?.addEventListener(
    "submit",
    addTransaction
  );


  /* Admin login */

  $("adminLoginForm")?.addEventListener(
    "submit",
    adminLogin
  );


  /* Admin logout */

  $("adminLogoutBtn")?.addEventListener(
    "click",
    adminLogout
  );


  /* People search */

  $("peopleSearch")?.addEventListener(
    "input",
    renderPeople
  );


  /* Transaction search */

  $("transactionSearch")?.addEventListener(
    "input",
    renderTransactions
  );


  /* Transaction filter */

  $("transactionFilter")?.addEventListener(
    "change",
    renderTransactions
  );


  /* Add person button */

  $("peopleAddBtn")?.addEventListener(
    "click",
    focusPersonForm
  );


  $("addPersonBtn")?.addEventListener(
    "click",
    focusPersonForm
  );


  /* Add transaction button */

  $("addTransactionBtn")?.addEventListener(
    "click",
    focusTransactionForm
  );


  /* Back to people */

  $("backToPeople")?.addEventListener("click", () => {
    currentPersonId = null;
    showPage("people");
  });


  /* Backup export */

  $("exportBackupBtn")?.addEventListener(
    "click",
    exportBackup
  );


  /* Backup import button */

  $("importBackupBtn")?.addEventListener("click", () => {
    if (!requireAdmin()) return;

    $("backupFile")?.click();
  });


  /* Backup file input */

  $("backupFile")?.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) {
      importBackup(file);
    }
  });


  /* CSV export */

  $("exportCSVBtn")?.addEventListener(
    "click",
    exportCSV
  );


  /* Clear data */

  $("clearDataBtn")?.addEventListener(
    "click",
    clearData
  );


  /* Keyboard shortcut: Escape closes nothing,
     but returns from person details to people. */

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      const detailsPage = $("personDetailsPage");

      if (detailsPage &&
          !detailsPage.classList.contains("hidden")) {
        currentPersonId = null;
        showPage("people");
      }
    }
  });

}


/* ==========================================
   PREMIUM UI HELPERS
========================================== */

function addPremiumStyles() {
  if ($("premiumRuntimeStyles")) return;

  const style = document.createElement("style");

  style.id = "premiumRuntimeStyles";

  style.textContent = `
    .person-summary-item p {
      color: var(--muted);
      font-size: 12px;
    }

    .person-summary-item h3 {
      margin-top: 7px;
      overflow-wrap: anywhere;
    }

    .person-detail-heading h2 {
      font-size: 25px;
      overflow-wrap: anywhere;
    }

    .person-detail-balance {
      margin-top: 9px;
      color: var(--accent);
      font-family: Inter, sans-serif;
      font-size: 26px;
      overflow-wrap: anywhere;
    }

    .person-actions button,
    .transaction-actions button,
    .person-detail-actions button {
      font-size: 12px;
      padding: 7px 11px;
    }

    .danger-action {
      color: white;
      background: var(--danger);
      border: 0;
      border-radius: 10px;
    }

    .danger-action:hover {
      filter: brightness(1.1);
    }

    .person-deposit {
      color: var(--success) !important;
    }

    .person-withdraw {
      color: var(--danger) !important;
    }

    .transaction-info {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .transaction-right {
      flex-shrink: 0;
      text-align: right;
    }

    .person-card {
      animation: fadeUp .35s ease both;
    }

    .transaction-card {
      animation: fadeUp .3s ease both;
    }

    @media(max-width: 450px) {
      .transaction-card {
        flex-wrap: wrap;
      }

      .transaction-right {
        width: 100%;
        text-align: left;
      }
    }

    @media(prefers-reduced-motion: reduce) {
      .person-card,
      .transaction-card {
        animation: none !important;
      }
    }
  `;

  document.head.appendChild(style);
}


/* ==========================================
   START APPLICATION
========================================== */

async function startApp() {

  addPremiumStyles();

  /* Today's date */

  const dateElement = $("todayDate");

  if (dateElement) {
    dateElement.textContent = new Intl.DateTimeFormat(
      "bn-BD",
      {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric"
      }
    ).format(new Date());
  }


  /* Default transaction date */

  const dateInput = $("transactionDate");

  if (dateInput && !dateInput.value) {
    dateInput.value = localDate();
  }


  /* Initial admin state */

  isAdmin = false;

  updateAdminUI();


  /* Events */

  setupEvents();


  /* Initial data */

  await refreshAdminStatus();

  await loadData();


  /* Initial page */

  showPage("dashboard");

}


/* ==========================================
   INITIALIZE
========================================== */

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    startApp,
    { once: true }
  );
} else {
  startApp();
}
