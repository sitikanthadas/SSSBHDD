import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { collection, doc, getDoc, getDocs, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

const DEFAULT_CONFIG = { collectionName: "Advance Collection", months: 3, anchorMonth: "2026-08", hinduRate: 270, etRate: 200, mintRate: 0 };
let currentUser, activeRooms = [], collectionRecords = new Map(), config = { ...DEFAULT_CONFIG };
const monthInput = document.getElementById("billingMonth"), paymentTable = document.getElementById("paymentTable"), message = document.getElementById("historyMessage");
monthInput.value = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

const money = value => `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const escapeHtml = (value = "") => String(value).replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
function addMonths(month, count) { const [year, value] = month.split("-").map(Number), date = new Date(year, value - 1 + count, 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; }
function monthText(month) { return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(`${month}-01T00:00:00`)); }
function cycleStart(month) { const distance = Math.max(0, ((Number(month.slice(0, 4)) - Number(config.anchorMonth.slice(0, 4))) * 12) + Number(month.slice(5)) - Number(config.anchorMonth.slice(5))); return addMonths(config.anchorMonth, Math.floor(distance / config.months) * config.months); }
function roomCharge(room) { return (room.hindu ? config.hinduRate : 0) + (room.et ? config.etRate : 0) + (room.mint ? config.mintRate : 0); }
function tags(room) { const items = [["hindu", "The Hindu"], ["et", "ET"], ["mint", "Mint"]].filter(([field]) => room[field]).map(([, name]) => `<span class="tag">${name}</span>`); return items.length ? items.join("") : "—"; }
function showMessage(text, type) { message.className = `page-message ${type}`; message.textContent = text; }

function renderConfig() {
  const monthsLabel = `${config.months} month${config.months === 1 ? "" : "s"}`;
  document.getElementById("collectionTitle").textContent = `Room ${config.collectionName}`;
  document.getElementById("collectionDescription").textContent = `Collect newspaper subscription payments ${monthsLabel} at a time.`;
  document.getElementById("collectionCycleTitle").textContent = config.collectionName;
  document.getElementById("collectionCycleSummary").textContent = monthsLabel;
  document.getElementById("chargeHeader").textContent = `${monthsLabel} charge`;
  document.getElementById("collectionRegisterNote").textContent = `Use Full payment for the billed amount, or enter a custom amount when needed.`;
  document.getElementById("rateNote").innerHTML = `<strong>Subscription rates:</strong> The Hindu ${money(config.hinduRate)}/month · ET ${money(config.etRate)}/month · Mint ${money(config.mintRate)}/month<br><a href="settings.html">Change collection settings</a>`;
}

async function loadCollection() {
  const month = monthInput.value;
  if (!month) return;
  paymentTable.innerHTML = '<tr><td colspan="8">Loading collection register…</td></tr>';
  try {
    const [configSnapshot, roomsSnapshot, recordsSnapshot] = await Promise.all([getDoc(doc(db, "appSettings", "billing")), getDocs(collection(db, "rooms")), getDocs(collection(db, "advanceCollections"))]);
    config = { ...DEFAULT_CONFIG, ...(configSnapshot.exists() ? configSnapshot.data() : {}) };
    config.months = Math.min(24, Math.max(1, Number(config.months) || DEFAULT_CONFIG.months));
    ["hinduRate", "etRate", "mintRate"].forEach(key => config[key] = Math.max(0, Number(config[key]) || 0));
    renderConfig();
    activeRooms = roomsSnapshot.docs.map(item => item.data()).filter(room => room.active !== false);
    collectionRecords = new Map(recordsSnapshot.docs.map(item => [item.id, item.data()]));
    renderCollection(month);
  } catch (error) { showMessage(`Could not load room collections: ${error.message}`, "error"); paymentTable.innerHTML = '<tr><td colspan="8">No collection data could be loaded.</td></tr>'; }
}

function paymentState(due, received) {
  if (received > due) return { balance: `Return ${money(received - due)}`, balanceClass: "change", badge: '<span class="badge change">Change due</span>' };
  if (received === due) return { balance: "Settled", balanceClass: "settled", badge: '<span class="badge paid">Collected</span>' };
  if (received > 0) return { balance: `${money(due - received)} due`, balanceClass: "due", badge: '<span class="badge pending">Part payment</span>' };
  return { balance: `${money(due)} due`, balanceClass: "due", badge: '<span class="badge pending">Awaiting payment</span>' };
}

function renderCollection(month) {
  const start = cycleStart(month), end = addMonths(start, config.months - 1);
  let totalDue = 0, totalReceived = 0, complete = 0;
  paymentTable.innerHTML = activeRooms.sort((a, b) => a.roomNo.localeCompare(b.roomNo, undefined, { numeric: true })).map(room => {
    const id = `${start}_${room.roomNo}`, record = collectionRecords.get(id), due = roomCharge(room) * config.months, paid = Number(record?.amountReceived || 0), state = paymentState(due, paid);
    totalDue += due; totalReceived += paid; if (paid >= due) complete += 1;
    return `<tr data-room-row="${escapeHtml(room.roomNo)}" data-due="${due}"><td>${escapeHtml(room.roomNo)}</td><td>${escapeHtml(room.leader || "Not added")}</td><td><div class="subscription-tags">${tags(room)}</div></td><td>${money(due)}</td><td><span class="payment-value" data-received>${money(paid)}</span></td><td><span class="payment-balance ${state.balanceClass}" data-balance>${state.balance}</span></td><td data-status>${state.badge}</td><td><div class="payment-actions"><button class="quick-payment" data-room="${escapeHtml(room.roomNo)}" title="Save the full billed amount"><i class="fa-solid fa-check"></i> Full payment</button><button class="custom-payment" type="button"><i class="fa-solid fa-pen"></i> ${paid ? "Edit amount" : "Other amount"}</button><div class="custom-payment-form"><input class="payment-input" type="number" min="0" step="1" value="${paid}" aria-label="Amount received for room ${escapeHtml(room.roomNo)}" data-collection="${id}"><button class="save-payment" data-room="${escapeHtml(room.roomNo)}"><i class="fa-solid fa-floppy-disk"></i> Save</button></div></div></td></tr>`;
  }).join("") || '<tr><td colspan="8">No active rooms found.</td></tr>';
  document.getElementById("advanceTotal").textContent = money(totalDue);
  document.getElementById("advanceReceived").textContent = money(totalReceived);
  document.getElementById("paidRooms").textContent = `${complete} / ${activeRooms.length}`;
  document.getElementById("advancePeriodLabel").textContent = `${monthText(start)} to ${monthText(end)} · ${config.months}-month collection cycle`;
}

function updatePaymentPreview(row, amountReceived) {
  const due = Number(row.dataset.due), state = paymentState(due, amountReceived);
  row.querySelector("[data-received]").textContent = money(amountReceived);
  const balance = row.querySelector("[data-balance]"); balance.textContent = state.balance; balance.className = `payment-balance ${state.balanceClass}`;
  row.querySelector("[data-status]").innerHTML = state.badge;
}

async function savePayment(roomNo, amountReceived, button) {
  if (!currentUser) return;
  const start = cycleStart(monthInput.value), id = `${start}_${roomNo}`;
  if (!Number.isFinite(amountReceived) || amountReceived < 0) { showMessage("Enter a valid received amount.", "error"); return; }
  button.disabled = true;
  const room = activeRooms.find(item => item.roomNo === roomNo);
  try {
    await setDoc(doc(db, "advanceCollections", id), { roomNo, startMonth: start, endMonth: addMonths(start, config.months - 1), monthsCovered: config.months, amountDue: roomCharge(room) * config.months, amountReceived, updatedBy: currentUser.uid, updatedAt: serverTimestamp() }, { merge: true });
    showMessage(`Collection for ${roomNo} saved.`, "success"); loadCollection();
  } catch (error) { showMessage(`Could not save collection: ${error.message}`, "error"); button.disabled = false; }
}

paymentTable.addEventListener("input", event => {
  const input = event.target.closest(".payment-input"); if (!input) return;
  const value = Number(input.value); if (Number.isFinite(value) && value >= 0) updatePaymentPreview(input.closest("tr"), value);
});

paymentTable.addEventListener("click", async event => {
  const customButton = event.target.closest(".custom-payment");
  if (customButton) { const form = customButton.parentElement.querySelector(".custom-payment-form"); form.classList.toggle("open"); if (form.classList.contains("open")) form.querySelector("input").focus(); return; }
  const fullButton = event.target.closest(".quick-payment");
  if (fullButton) { const row = fullButton.closest("tr"); await savePayment(fullButton.dataset.room, Number(row.dataset.due), fullButton); return; }
  const button = event.target.closest(".save-payment"); if (!button) return;
  const roomNo = button.dataset.room, start = cycleStart(monthInput.value), id = `${start}_${roomNo}`, amountReceived = Number(paymentTable.querySelector(`[data-collection="${id}"]`).value);
  await savePayment(roomNo, amountReceived, button);
});
document.getElementById("loadHistory").addEventListener("click", loadCollection);
monthInput.addEventListener("change", loadCollection);
onAuthStateChanged(auth, user => { if (!user) { window.location.href = "index.html"; return; } currentUser = user; loadCollection(); });
