
"use strict";

/* ==========================================
   AMAR HISABKHATA - PREMIUM ONLINE APP
   Cloudflare Pages Functions + D1 API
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

const money = value => new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  maximumFractionDigits: 2
}).format(Number(value) || 0);

function localDate() {
  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day;
}

function message(text) {
  alert(text);
}

function element(tag, className = "", text = "") {
  const el = document.createElement(tag);

  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;

  return el;
}

function button(text, className, callback) {
  const el = element("button", className, text);

  el.type = "button";
  el.addEventListener("click", callback);

  return el;
}

/* ==========================================
   ADMIN PERMISSION GUARD
========================================== */

function requireAdmin() {
  if (!adminStatusChecked) {
    message("Admin Login যাচাই হচ্ছে। একটু পরে চেষ্টা করুন।");
    return false;
  }

  if (!isAdmin) {
    message("এই কাজের জন্য Admin Login প্রয়োজন।");
    updateAdminUI();
    return false;
  }

  return true;
}

/* ==========================================
   API HELPER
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

  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, config);
  } catch (error) {
    throw new Error(
      "সার্ভারের সঙ্গে যোগাযোগ করা যাচ্ছে না। ইন্টারনেট সংযোগ পরীক্ষা করুন।"
    );
  }

  let result = {};

  try {
    result = await response.json();
  } catch {
    result = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      isAdmin = false;
      adminStatusChecked = true;
      updateAdminUI();
    }

    throw new Error(
      result.error ||
      result.message ||
      `সার্ভার সমস্যা: ${response.status}`
    );
  }

  return result;
}

/* ==========================================
   ADMIN WRITE REQUEST
========================================== */

async function adminWriteRequest(path, options = {}) {
  if (!requireAdmin()) {
    throw new Error("Admin Login প্রয়োজন।");
  }

  if (writeInProgress) {
    throw new Error("আগের কাজটি সম্পন্ন হওয়ার অপেক্ষা করুন।");
  }

  writeInProgress = true;

  try {
    // Server-side API authorization is still mandatory.
    return await apiRequest(path, options);
  } finally {
    writeInProgress = false;
  }
}

/* ==========================================
   PREMIUM CARD STYLES
========================================== */

function addPremiumStyles() {
  if ($("premiumAppStyles")) return;

  const style = document.createElement("style");
  style.id = "premiumAppStyles";

  style.textContent = `
    .person-metrics {
      display:grid;
      grid-template-columns:repeat(2,minmax(0,1fr));
      gap:9px;
      margin:14px 0;
    }

    .person-metric {
      padding:11px;
      border:1px solid var(--border);
      border-radius:11px;
      background:var(--surface-2);
      min-width:0;
    }

    .person-metric small {
      display:block;
      color:var(--muted);
      font-size:11px;
      margin-bottom:5px;
    }

    .person-metric strong {
      display:block;
      font-size:14px;
      overflow-wrap:anywhere;
    }

    .person-balance {
      padding:12px;
      border-radius:12px;
      background:color-mix(in srgb,var(--primary) 12%,var(--surface));
      border:1px solid var(--border);
      margin:10px 0;
    }

    .person-balance small {
      color:var(--muted);
      display:block;
    }

    .person-balance strong {
      display:block;
      font-size:20px;
      margin-top:4px;
      overflow-wrap:anywhere;
    }

    .mini-progress {
      height:7px;
      border-radius:20px;
      overflow:hidden;
      background:var(--surface-3);
      margin-top:9px;
    }

    .mini-progress span {
      display:block;
      height:100%;
      border-radius:20px;
      background:linear-gradient(90deg,var(--primary),var(--green));
    }

    .person-card {
      min-width:0;
    }

    .person-card .person-actions button {
      flex:1;
    }

    .person-item {
      width:100%;
      text-align:left;
      cursor:pointer;
    }

    .dashboard-person-card {
      cursor:pointer;
    }

    .negative-balance {
      color:var(--red)!important;
    }

    .positive-balance {
      color:var(--green)!important;
    }

    .empty-message {
      grid-column:1/-1;
    }

    .online-status {
      display:inline-flex;
      align-items:center;
      gap:7px;
      color:var(--green);
      font-size:12px;
      margin:5px 0 12px;
    }

    .online-status::before {
      content:"";
      width:8px;
      height:8px;
      border-radius:50%;
      background:var(--green);
    }

    .api-error {
      padding:13px;
      margin:12px 0;
      border:1px solid var(--red);
      border-radius:12px;
      color:var(--red);
      background:var(--surface-2);
    }

    .admin-label {
      display:inline-block;
      padding:5px 10px;
      border-radius:8px;
      background:color-mix(in srgb,var(--green) 15%,var(--surface));
      color:var(--green);
      font-size:12px;
      margin-bottom:10px;
    }

    .loading-message {
      color:var(--muted);
      text-align:center;
      padding:22px;
    }
  `;

  document.head.appendChild(style);
}

/* ==========================================
   NAVIGATION
========================================== */

function showPage(name) {
  document.querySelectorAll(".page").forEach(page => {
    const active = page.id === `${name}Page`;

    page.classList.toggle("active", active);
    page.classList.toggle("hidden", !active);
  });

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === name);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ==========================================
   ACCOUNT CALCULATIONS
========================================== */

function getPerson(id) {
  return people.find(p => Number(p.id) === Number(id));
}

function getPersonName(id) {
  return getPerson(id)?.name || "অজানা ব্যক্তি";
}

function getPersonTransactions(id) {
  return transactions.filter(
    t => Number(t.personId) === Number(id)
  );
}

function totalsOf(records) {
  const deposit = records
    .filter(t => t.type === "deposit")
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const withdraw = records
    .filter(t => t.type === "withdraw")
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  return {
    deposit,
    withdraw,
    balance: deposit - withdraw
  };
}

function balanceOf(records) {
  return totalsOf(records).balance;
}

function latestFirst(records) {
  return [...records].sort((a, b) =>
    String(b.date || "").localeCompare(String(a.date || "")) ||
    Number(b.id) - Number(a.id)
  );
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

  if ($("adminStatusText")) {
    $("adminStatusText").textContent = isAdmin
      ? "Admin access সক্রিয় আছে।"
      : "Admin access বন্ধ।";
  }

  renderPeople();
  renderTransactions();
  renderPersonDetails();
}

/* ==========================================
   ADMIN STATUS
========================================== */

async function refreshAdminStatus() {
  adminStatusChecked = false;
  isAdmin = false;
  updateAdminUI();

  try {
    const result = await apiRequest("/admin/status");

    isAdmin = result.authenticated === true ||
      result.isAdmin === true;

  } catch (error) {
    console.warn("Admin status check:", error.message);
    isAdmin = false;
  } finally {
    adminStatusChecked = true;
    updateAdminUI();
  }
}

/* ==========================================
   ADMIN LOGIN
========================================== */

async function adminLogin(event) {
  event.preventDefault();

  const input = $("adminCodeInput");
  const code = input?.value || "";

  if (!code.trim()) {
    message("Admin Code লিখুন।");
    return;
  }

  const submit = $("adminLoginForm")?.querySelector(
    'button[type="submit"]'
  );

  if (submit) submit.disabled = true;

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

    message("Admin Login সফল হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "Admin Login ব্যর্থ হয়েছে।");

  } finally {
    if (submit) submit.disabled = false;
  }
}

/* ==========================================
   ADMIN LOGOUT
========================================== */

async function adminLogout() {
  if (!requireAdmin()) return;

  if (!confirm("Admin Panel থেকে Logout করবেন?")) return;

  try {
    await apiRequest("/admin/logout", {
      method: "POST",
      body: {}
    });

    isAdmin = false;
    adminStatusChecked = true;
    updateAdminUI();

    message("Admin Logout সফল হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "Logout করা যায়নি।");
  }
}

/* ==========================================
   PERSON SELECT OPTIONS
========================================== */

function refreshPersonOptions() {
  const select = $("transactionPerson");
  if (!select) return;

  const oldValue = select.value;
  select.replaceChildren();

  const placeholder = element(
    "option",
    "",
    people.length
      ? "ব্যক্তি নির্বাচন করুন"
      : "আগে ব্যক্তি যোগ করুন"
  );

  placeholder.value = "";
  select.appendChild(placeholder);

  people.forEach(person => {
    const option = element("option", "", person.name);
    option.value = person.id;
    select.appendChild(option);
  });

  if (people.some(p => String(p.id) === oldValue)) {
    select.value = oldValue;
  }
}

/* ==========================================
   ADD PERSON - ADMIN ONLY
========================================== */

async function addPerson(event) {
  event.preventDefault();

  if (!requireAdmin()) return;

  const input = $("personNameInput");
  if (!input) return;

  const name = input.value.trim();

  if (!name) {
    message("ব্যক্তির নাম লিখুন।");
    return;
  }

  if (name.length > 80) {
    message("নাম ৮০ অক্ষরের মধ্যে লিখুন।");
    return;
  }

  const duplicate = people.some(
    p => p.name.trim().toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    message("এই নামটি আগে থেকেই আছে।");
    return;
  }

  try {
    await adminWriteRequest("/people", {
      method: "POST",
      body: { name }
    });

    input.value = "";

    await loadData();

    message("নতুন ব্যক্তি সফলভাবে যোগ হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "ব্যক্তি যোগ করা যায়নি।");
  }
}

/* ==========================================
   EDIT PERSON - ADMIN ONLY
========================================== */

async function editPerson(id) {
  if (!requireAdmin()) return;

  const person = getPerson(id);
  if (!person) return;

  const answer = prompt("নতুন নাম লিখুন:", person.name);
  if (answer === null) return;

  const name = answer.trim();

  if (!name || name.length > 80) {
    message("নাম খালি রাখা যাবে না এবং ৮০ অক্ষরের মধ্যে হতে হবে।");
    return;
  }

  const duplicate = people.some(p =>
    Number(p.id) !== Number(id) &&
    p.name.trim().toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    message("এই নামটি অন্য একজনের আছে।");
    return;
  }

  try {
    await adminWriteRequest(`/people/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { name }
    });

    await loadData();

    message("ব্যক্তির নাম পরিবর্তন হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "নাম পরিবর্তন করা যায়নি।");
  }
}

/* ==========================================
   DELETE PERSON - ADMIN ONLY
========================================== */

async function deletePerson(id) {
  if (!requireAdmin()) return;

  const person = getPerson(id);
  if (!person) return;

  const records = getPersonTransactions(id);

  if (!confirm(
    `"${person.name}"-কে মুছে ফেলতে চান?\n` +
    `তাঁর ${records.length}টি লেনদেনও মুছে যাবে।`
  )) return;

  if (!confirm("এই কাজ ফেরত নেওয়া যাবে না। নিশ্চিত?")) return;

  try {
    await adminWriteRequest(`/people/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });

    if (Number(currentPersonId) === Number(id)) {
      currentPersonId = null;
    }

    await loadData();
    showPage("people");

    message("ব্যক্তি ও তাঁর লেনদেন মুছে ফেলা হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "ব্যক্তি মুছতে সমস্যা হয়েছে।");
  }
}

/* ==========================================
   ADD TRANSACTION - ADMIN ONLY
========================================== */

async function addTransaction(event) {
  event.preventDefault();

  if (!requireAdmin()) return;

  const personId = Number($("transactionPerson").value);
  const type = $("transactionType").value;
  const amount = Number($("transactionAmount").value);
  const date = $("transactionDate").value;
  const note = $("transactionNote").value.trim();

  if (!getPerson(personId)) {
    message("একজন ব্যক্তি নির্বাচন করুন।");
    return;
  }

  if (!["deposit", "withdraw"].includes(type)) {
    message("লেনদেনের ধরন নির্বাচন করুন।");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    message("সঠিক টাকার পরিমাণ লিখুন।");
    return;
  }

  if (!isValidDate(date)) {
    message("সঠিক তারিখ নির্বাচন করুন।");
    return;
  }

  if (note.length > 200) {
    message("বিবরণ ২০০ অক্ষরের মধ্যে লিখুন।");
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
    $("transactionDate").value = localDate();

    await loadData();

    message("লেনদেন সফলভাবে সংরক্ষণ হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "লেনদেন সংরক্ষণ করা যায়নি।");
  }
}

/* ==========================================
   LOAD CLOUD DATA
========================================== */

async function loadData() {
  if (isLoading) return;

  isLoading = true;

  try {
    const result = await apiRequest("/data");

    if (
      !Array.isArray(result.people) ||
      !Array.isArray(result.transactions)
    ) {
      throw new Error("সার্ভার থেকে সঠিক ডেটা পাওয়া যায়নি।");
    }

    people = result.people;
    transactions = result.transactions;

    renderDashboard();
    renderPeople();
    renderTransactions();
    renderPersonDetails();
    refreshPersonOptions();

  } finally {
    isLoading = false;
  }
}

/* ==========================================
   PERSON SUMMARY CARD
========================================== */

function createPersonCard(person, compact = false) {
  const records = getPersonTransactions(person.id);
  const totals = totalsOf(records);

  const card = element(
    "article",
    compact ? "person-card dashboard-person-card" : "person-card"
  );

  card.appendChild(element("h3", "", person.name));

  const metrics = element("div", "person-metrics");

  const depositBox = element("div", "person-metric");

  depositBox.append(
    element("small", "", "মোট জমা"),
    element("strong", "positive-balance", money(totals.deposit))
  );

  const withdrawBox = element("div", "person-metric");

  withdrawBox.append(
    element("small", "", "মোট উত্তোলন"),
    element("strong", "negative-balance", money(totals.withdraw))
  );

  metrics.append(depositBox, withdrawBox);
  card.appendChild(metrics);

  const balanceBox = element("div", "person-balance");

  balanceBox.append(
    element("small", "", "বর্তমান ব্যালেন্স"),
    element(
      "strong",
      totals.balance < 0
        ? "negative-balance"
        : "positive-balance",
      money(totals.balance)
    )
  );

  card.appendChild(balanceBox);

  const progress = element("div", "mini-progress");
  const fill = element("span");

  const percentage = totals.deposit > 0
    ? Math.min(
        100,
        Math.max(0, totals.withdraw / totals.deposit * 100)
      )
    : 0;

  fill.style.width = `${percentage}%`;

  progress.appendChild(fill);
  card.appendChild(progress);

  const count = element(
    "small",
    "",
    `মোট লেনদেন: ${records.length}টি`
  );

  count.style.color = "var(--muted)";
  card.appendChild(count);

  const actions = element("div", "person-actions");

  actions.appendChild(button(
    "হিসাব দেখুন",
    "",
    () => openPerson(person.id)
  ));

  if (!compact && isAdmin) {
    actions.appendChild(button(
      "নাম এডিট",
      "",
      () => editPerson(person.id)
    ));

    actions.appendChild(button(
      "ডিলিট",
      "danger-button",
      () => deletePerson(person.id)
    ));
  }

  card.appendChild(actions);

  if (compact) {
    card.addEventListener("click", event => {
      if (event.target.closest("button")) return;
      openPerson(person.id);
    });
  }

  return card;
}

/* ==========================================
   DASHBOARD
========================================== */

function renderDashboard() {
  const totals = totalsOf(transactions);

  if ($("totalBalance")) {
    $("totalBalance").textContent = money(totals.balance);
  }

  if ($("totalDeposit")) {
    $("totalDeposit").textContent = money(totals.deposit);
  }

  if ($("totalWithdraw")) {
    $("totalWithdraw").textContent = money(totals.withdraw);
  }

  if ($("totalPeople")) {
    $("totalPeople").textContent = people.length;
  }

  if ($("totalTransactions")) {
    $("totalTransactions").textContent = transactions.length;
  }

  const recent = $("recentTransactions");

  if (recent) {
    recent.replaceChildren();

    const latest = latestFirst(transactions).slice(0, 8);

    if (!latest.length) {
      recent.appendChild(
        element("p", "empty-message", "এখনো কোনো লেনদেন নেই।")
      );
    } else {
      latest.forEach(t => {
        recent.appendChild(transactionCard(t));
      });
    }
  }

  const recentPeople = $("recentPeople");

  if (recentPeople) {
    recentPeople.replaceChildren();

    if (!people.length) {
      recentPeople.appendChild(
        element("p", "empty-message", "এখনো কোনো ব্যক্তি যোগ করা হয়নি।")
      );
    } else {
      people.forEach(person => {
        recentPeople.appendChild(createPersonCard(person, true));
      });
    }
  }
}

/* ==========================================
   PEOPLE PAGE
========================================== */

function renderPeople() {
  const list = $("peopleList");
  if (!list) return;

  list.replaceChildren();

  const search = ($("peopleSearch")?.value || "")
    .trim()
    .toLowerCase();

  const filtered = people.filter(person =>
    String(person.name || "").toLowerCase().includes(search)
  );

  if (!filtered.length) {
    list.appendChild(
      element("p", "empty-message", "কোনো ব্যক্তি পাওয়া যায়নি।")
    );
    return;
  }

  filtered.forEach(person => {
    list.appendChild(createPersonCard(person, false));
  });
}

/* ==========================================
   TRANSACTION CARD
========================================== */

function transactionCard(t) {
  const deposit = t.type === "deposit";

  const card = element("article", "transaction-card");

  const title = element(
    "strong",
    "",
    `${getPersonName(t.personId)} — ${deposit ? "জমা" : "উত্তোলন"}`
  );

  const amount = element(
    "p",
    deposit ? "deposit" : "withdraw",
    `${deposit ? "+" : "−"} ${money(t.amount)}`
  );

  const date = element("small", "", t.date || "");

  card.append(title, amount, date);

  if (t.note) {
    card.appendChild(element("p", "", t.note));
  }

  if (isAdmin) {
    const actions = element("div", "transaction-actions");

    actions.appendChild(button(
      "এডিট",
      "",
      () => editTransaction(t.id)
    ));

    actions.appendChild(button(
      "ডিলিট",
      "danger-button",
      () => deleteTransaction(t.id)
    ));

    card.appendChild(actions);
  }

  return card;
}

/* ==========================================
   TRANSACTION LIST AND FILTER
========================================== */

function renderTransactions() {
  const list = $("transactionList");
  if (!list) return;

  list.replaceChildren();

  const search = ($("transactionSearch")?.value || "")
    .trim()
    .toLowerCase();

  const filter = $("transactionFilter")?.value || "all";

  const filtered = latestFirst(transactions).filter(t => {
    const name = getPersonName(t.personId).toLowerCase();
    const note = String(t.note || "").toLowerCase();

    const matchesSearch =
      name.includes(search) || note.includes(search);

    const matchesFilter =
      filter === "all" || t.type === filter;

    return matchesSearch && matchesFilter;
  });

  if (!filtered.length) {
    list.appendChild(
      element("p", "empty-message", "কোনো লেনদেন পাওয়া যায়নি।")
    );
    return;
  }

  filtered.forEach(t => {
    list.appendChild(transactionCard(t));
  });
}

/* ==========================================
   PERSON DETAILS
========================================== */

function openPerson(id) {
  currentPersonId = Number(id);
  renderPersonDetails();
  showPage("personDetails");
}

function renderPersonDetails() {
  const container = $("personDetails");

  if (!container || currentPersonId === null) return;

  const person = getPerson(currentPersonId);

  if (!person) {
    container.textContent = "ব্যক্তিকে পাওয়া যায়নি।";
    return;
  }

  container.replaceChildren();

  const records = latestFirst(getPersonTransactions(person.id));
  const totals = totalsOf(records);

  container.appendChild(element("h2", "", person.name));

  const summary = element("div", "person-metrics");

  [
    ["মোট জমা", totals.deposit, "positive-balance"],
    ["মোট উত্তোলন", totals.withdraw, "negative-balance"],
    ["বর্তমান ব্যালেন্স", totals.balance, ""]
  ].forEach(([label, value, cls]) => {
    const box = element("div", "person-metric");

    box.append(
      element("small", "", label),
      element("strong", cls, money(value))
    );

    summary.appendChild(box);
  });

  container.appendChild(summary);

  const actions = element("div", "person-actions");

  if (isAdmin) {
    actions.appendChild(button(
      "নতুন লেনদেন",
      "",
      () => {
        showPage("dashboard");
        $("transactionPerson").value = String(person.id);
        $("transactionAmount").focus();
      }
    ));
  }

  if (isAdmin) {
    actions.appendChild(button(
      "নাম এডিট",
      "",
      () => editPerson(person.id)
    ));

    actions.appendChild(button(
      "ব্যক্তি ডিলিট",
      "danger-button",
      () => deletePerson(person.id)
    ));
  }

  container.appendChild(actions);
  container.appendChild(element("h3", "", "লেনদেনের ইতিহাস"));

  if (!records.length) {
    container.appendChild(
      element("p", "empty-message", "এই ব্যক্তির কোনো লেনদেন নেই।")
    );
  } else {
    records.forEach(t => {
      container.appendChild(transactionCard(t));
    });
  }
}

/* ==========================================
   EDIT TRANSACTION - ADMIN ONLY
========================================== */

async function editTransaction(id) {
  if (!requireAdmin()) return;

  const t = transactions.find(
    item => Number(item.id) === Number(id)
  );

  if (!t) return;

  const amountText = prompt("নতুন টাকার পরিমাণ লিখুন:", t.amount);
  if (amountText === null) return;

  const amount = Number(amountText);

  if (!Number.isFinite(amount) || amount <= 0) {
    message("সঠিক টাকার পরিমাণ লিখুন।");
    return;
  }

  const date = prompt("তারিখ লিখুন (YYYY-MM-DD):", t.date);
  if (date === null) return;

  if (!isValidDate(date)) {
    message("সঠিক তারিখ লিখুন।");
    return;
  }

  const note = prompt("বিবরণ লিখুন:", t.note || "");
  if (note === null) return;

  if (note.length > 200) {
    message("বিবরণ ২০০ অক্ষরের মধ্যে লিখুন।");
    return;
  }

  try {
    await adminWriteRequest(
      `/transactions/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: { amount, date, note }
      }
    );

    await loadData();

    message("লেনদেন আপডেট হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "লেনদেন আপডেট করা যায়নি।");
  }
}

/* ==========================================
   DELETE TRANSACTION - ADMIN ONLY
========================================== */

async function deleteTransaction(id) {
  if (!requireAdmin()) return;

  if (!confirm("এই লেনদেনটি মুছে ফেলতে চান?")) return;

  try {
    await adminWriteRequest(
      `/transactions/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );

    await loadData();

    message("লেনদেন মুছে ফেলা হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "লেনদেন মুছতে সমস্যা হয়েছে।");
  }
}

/* ==========================================
   DOWNLOAD HELPER
========================================== */

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ==========================================
   BACKUP EXPORT
========================================== */

function exportBackup() {
  const data = {
    app: "Amar Hisab Khata",
    version: 1,
    exportedAt: new Date().toISOString(),
    people,
    transactions
  };

  downloadFile(
    `amar-hisab-backup-${localDate()}.json`,
    JSON.stringify(data, null, 2),
    "application/json"
  );
}

/* ==========================================
   BACKUP VALIDATION
========================================== */

function validateBackup(backup) {
  if (
    !backup ||
    !Array.isArray(backup.people) ||
    !Array.isArray(backup.transactions)
  ) {
    throw new Error("Invalid backup format");
  }

  const personIds = new Set();

  for (const person of backup.people) {
    if (
      !person ||
      !Number.isSafeInteger(Number(person.id)) ||
      Number(person.id) <= 0 ||
      typeof person.name !== "string" ||
      !person.name.trim() ||
      person.name.length > 80
    ) {
      throw new Error("Invalid person record");
    }

    const id = String(person.id);

    if (personIds.has(id)) {
      throw new Error("Duplicate person ID");
    }

    personIds.add(id);
  }

  for (const t of backup.transactions) {
    if (
      !t ||
      !Number.isSafeInteger(Number(t.id)) ||
      Number(t.id) <= 0 ||
      !Number.isSafeInteger(Number(t.personId)) ||
      !personIds.has(String(t.personId)) ||
      !["deposit", "withdraw"].includes(t.type) ||
      !Number.isFinite(Number(t.amount)) ||
      Number(t.amount) <= 0 ||
      !isValidDate(t.date) ||
      String(t.note || "").length > 200
    ) {
      throw new Error("Invalid transaction record");
    }
  }

  return true;
}

/* ==========================================
   BACKUP IMPORT - ADMIN ONLY
========================================== */

async function importBackup(file) {
  if (!requireAdmin()) return;

  if (!file) return;

  try {
    const backup = JSON.parse(await file.text());

    validateBackup(backup);

    if (!confirm(
      "বর্তমান হিসাবের জায়গায় ব্যাকআপ ইমপোর্ট করবেন?\n" +
      "আগে বর্তমান হিসাবের JSON Backup ডাউনলোড করে রাখুন।"
    )) return;

    await adminWriteRequest("/admin/backup/import", {
      method: "POST",
      body: {
        people: backup.people,
        transactions: backup.transactions
      }
    });

    currentPersonId = null;

    await loadData();
    showPage("dashboard");

    message("ব্যাকআপ ইমপোর্ট সম্পন্ন হয়েছে।");

  } catch (error) {
    console.error("Backup import error:", error);

    message(
      error.message ||
      "ব্যাকআপ ফাইলটি সঠিক নয় অথবা ইমপোর্ট করা যায়নি।"
    );
  }
}

/* ==========================================
   CSV EXPORT
========================================== */

function exportCSV() {
  const rows = [
    ["তারিখ", "ব্যক্তি", "ধরন", "টাকার পরিমাণ", "বিবরণ"]
  ];

  transactions.forEach(t => {
    rows.push([
      t.date || "",
      getPersonName(t.personId),
      t.type === "deposit" ? "জমা" : "উত্তোলন",
      t.amount,
      t.note || ""
    ]);
  });

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value =>
      `"${String(value).replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  downloadFile(
    `amar-hisab-${localDate()}.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
}

/* ==========================================
   CLEAR ALL DATA - ADMIN ONLY
========================================== */

async function clearData() {
  if (!requireAdmin()) return;

  if (!confirm("সব হিসাব মুছে ফেলতে চান?")) return;

  if (!confirm(
    "এই কাজ ফেরত নেওয়া যাবে না।\n" +
    "আগে JSON Backup নিয়েছেন কি? নিশ্চিত করুন।"
  )) return;

  try {
    await adminWriteRequest("/admin/data", {
      method: "DELETE"
    });

    currentPersonId = null;

    await loadData();
    showPage("dashboard");

    message("সব তথ্য মুছে ফেলা হয়েছে।");

  } catch (error) {
    console.error(error);
    message(error.message || "ডেটা মুছতে সমস্যা হয়েছে।");
  }
}

/* ==========================================
   EVENT SETUP
========================================== */

function setupEvents() {
  document.querySelectorAll("[data-page]").forEach(btn => {
    btn.addEventListener("click", () => {
      showPage(btn.dataset.page);
    });
  });

  $("personForm")?.addEventListener("submit", addPerson);

  $("transactionForm")?.addEventListener(
    "submit",
    addTransaction
  );

  $("adminLoginForm")?.addEventListener(
    "submit",
    adminLogin
  );

  $("adminLogoutBtn")?.addEventListener(
    "click",
    adminLogout
  );

  $("addPersonBtn")?.addEventListener("click", () => {
    if (!requireAdmin()) return;

    showPage("dashboard");
    $("personNameInput")?.focus();
  });

  $("peopleAddBtn")?.addEventListener("click", () => {
    if (!requireAdmin()) return;

    showPage("dashboard");
    $("personNameInput")?.focus();
  });

  $("addTransactionBtn")?.addEventListener("click", () => {
    if (!requireAdmin()) return;

    showPage("dashboard");
    $("transactionAmount")?.focus();
  });

  $("peopleSearch")?.addEventListener("input", renderPeople);

  $("transactionSearch")?.addEventListener(
    "input",
    renderTransactions
  );

  $("transactionFilter")?.addEventListener(
    "change",
    renderTransactions
  );

  $("backToPeople")?.addEventListener("click", () => {
    currentPersonId = null;
    showPage("people");
  });

  $("exportBackupBtn")?.addEventListener(
    "click",
    exportBackup
  );

  $("importBackupBtn")?.addEventListener("click", () => {
    if (!requireAdmin()) return;

    $("backupFile")?.click();
  });

  $("backupFile")?.addEventListener("change", event => {
    importBackup(event.target.files[0]);
    event.target.value = "";
  });

  $("exportCSVBtn")?.addEventListener("click", exportCSV);

  $("clearDataBtn")?.addEventListener("click", clearData);
}

/* ==========================================
   START APPLICATION
========================================== */

async function startApp() {
  addPremiumStyles();

  if ($("transactionDate")) {
    $("transactionDate").value = localDate();
  }

  if ($("todayDate")) {
    $("todayDate").textContent = localDate();
  }

  setupEvents();

  // Start in locked state until server verifies admin session.
  isAdmin = false;
  adminStatusChecked = false;

  updateAdminUI();
  showPage("dashboard");

  try {
    await refreshAdminStatus();
    await loadData();

  } catch (error) {
    console.error("App startup error:", error);

    const dashboard = $("dashboardPage");

    if (dashboard) {
      const errorBox = element(
        "div",
        "api-error",
        "সার্ভার থেকে তথ্য লোড করা যায়নি। ইন্টারনেট সংযোগ ও API সেটআপ পরীক্ষা করুন।"
      );

      dashboard.prepend(errorBox);
    }

    message(
      "অনলাইন সার্ভার থেকে হিসাব লোড করা যায়নি। " +
      "পেজ Refresh করে আবার চেষ্টা করুন। " +
      "এই বার্তার কারণে ডেটা মুছে যায়নি।"
    );
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startApp);
} else {
  startApp();
}
