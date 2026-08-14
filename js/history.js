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
  document.getElementById("collectionRegisterNote").textContent = `Amounts saved here are for this ${monthsLabel.toLowerCase()} collection plan.`;
  document.getElementById("rateNote").innerHTML = `<strong>Subscription rates:</strong> The Hindu ${money(config.hinduRate)}/month · ET ${money(config.etRate)}/month · Mint ${money(config.mintRate)}/month<br><a href="settings.html">Change collection settings</a>`;
}

async function loadCollection() {
  const month = monthInput.value;
  if (!month) return;
  paymentTable.innerHTML = '<tr><td colspan="7">Loading collection register…</td></tr>';
  try {
    const [configSnapshot, roomsSnapshot, recordsSnapshot] = await Promise.all([getDoc(doc(db, "appSettings", "billing")), getDocs(collection(db, "rooms")), getDocs(collection(db, "advanceCollections"))]);
    config = { ...DEFAULT_CONFIG, ...(configSnapshot.exists() ? configSnapshot.data() : {}) };
    config.months = Math.min(24, Math.max(1, Number(config.months) || DEFAULT_CONFIG.months));
    ["hinduRate", "etRate", "mintRate"].forEach(key => config[key] = Math.max(0, Number(config[key]) || 0));
    renderConfig();
    activeRooms = roomsSnapshot.docs.map(item => item.data()).filter(room => room.active !== false);
    collectionRecords = new Map(recordsSnapshot.docs.map(item => [item.id, item.data()]));
    renderCollection(month);
  } catch (error) { showMessage(`Could not load room collections: ${error.message}`, "error"); paymentTable.innerHTML = '<tr><td colspan="7">No collection data could be loaded.</td></tr>'; }
}

function renderCollection(month) {
  const start = cycleStart(month), end = addMonths(start, config.months - 1);
  let totalDue = 0, totalReceived = 0, complete = 0;
  paymentTable.innerHTML = activeRooms.sort((a, b) => a.roomNo.localeCompare(b.roomNo, undefined, { numeric: true })).map(room => {
    const id = `${start}_${room.roomNo}`, record = collectionRecords.get(id), due = roomCharge(room) * config.months, paid = Number(record?.amountReceived || 0);
    totalDue += due; totalReceived += paid; if (paid >= due) complete += 1;
    const status = paid >= due ? '<span class="badge paid">Collected</span>' : paid > 0 ? '<span class="badge pending">Part payment</span>' : '<span class="badge pending">Awaiting payment</span>';
    return `<tr><td>${escapeHtml(room.roomNo)}</td><td>${escapeHtml(room.leader || "Not added")}</td><td><div class="subscription-tags">${tags(room)}</div></td><td>${money(due)}</td><td><input class="payment-input" type="number" min="0" step="1" value="${paid}" data-collection="${id}"></td><td>${status}</td><td><button class="save-payment" data-room="${escapeHtml(room.roomNo)}"><i class="fa-solid fa-floppy-disk"></i> Save</button></td></tr>`;
  }).join("") || '<tr><td colspan="7">No active rooms found.</td></tr>';
  document.getElementById("advanceTotal").textContent = money(totalDue);
  document.getElementById("advanceReceived").textContent = money(totalReceived);
  document.getElementById("paidRooms").textContent = `${complete} / ${activeRooms.length}`;
  document.getElementById("advancePeriodLabel").textContent = `${monthText(start)} to ${monthText(end)} · ${config.months}-month collection cycle`;
}

paymentTable.addEventListener("click", async event => {
  const button = event.target.closest(".save-payment"); if (!button || !currentUser) return;
  const roomNo = button.dataset.room, start = cycleStart(monthInput.value), id = `${start}_${roomNo}`, amountReceived = Number(paymentTable.querySelector(`[data-collection="${id}"]`).value);
  if (!Number.isFinite(amountReceived) || amountReceived < 0) { showMessage("Enter a valid received amount.", "error"); return; }
  button.disabled = true;
  const room = activeRooms.find(item => item.roomNo === roomNo);
  try { await setDoc(doc(db, "advanceCollections", id), { roomNo, startMonth: start, endMonth: addMonths(start, config.months - 1), monthsCovered: config.months, amountDue: roomCharge(room) * config.months, amountReceived, updatedBy: currentUser.uid, updatedAt: serverTimestamp() }, { merge: true }); showMessage(`Collection for ${roomNo} saved.`, "success"); loadCollection(); }
  catch (error) { showMessage(`Could not save collection: ${error.message}`, "error"); button.disabled = false; }
});
document.getElementById("loadHistory").addEventListener("click", loadCollection);
monthInput.addEventListener("change", loadCollection);
onAuthStateChanged(auth, user => { if (!user) { window.location.href = "index.html"; return; } currentUser = user; loadCollection(); });
