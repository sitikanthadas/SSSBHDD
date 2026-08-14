import { auth, db, firebaseConfig } from "./firebase.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth, onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, updateEmail, updatePassword, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

const DEFAULT_CONFIG = { collectionName: "Advance Collection", months: 3, anchorMonth: "2026-08", hinduRate: 270, etRate: 200, mintRate: 0 };
let currentUser, rooms = [], billingConfig = { ...DEFAULT_CONFIG };
const secondaryApp = getApps().find(app => app.name === "adminCreator") || initializeApp(firebaseConfig, "adminCreator");
const secondaryAuth = getAuth(secondaryApp), message = document.getElementById("settingsMessage"), roomsTable = document.getElementById("roomsTable"), roomForm = document.getElementById("roomForm");
const money = value => `₹${Number(value || 0).toLocaleString("en-IN")}`;
function showMessage(text, type) { message.className = `page-message ${type}`; message.textContent = text; window.scrollTo({ top: 0, behavior: "smooth" }); }
function escapeHtml(value = "") { return String(value).replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character])); }
function cleanRoomNo(value) { return value.trim().toUpperCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, ""); }
function roomSubscriptions(room) { return [["hindu", "The Hindu"], ["et", "ET"], ["mint", "Mint"]].filter(([field]) => room[field]).map(([, name]) => name).join(", ") || "None"; }

function updateRateHints() {
  document.getElementById("hinduRateHint").textContent = `${money(billingConfig.hinduRate)}/month`;
  document.getElementById("etRateHint").textContent = `${money(billingConfig.etRate)}/month`;
  document.getElementById("mintRateHint").textContent = `${money(billingConfig.mintRate)}/month`;
}

async function loadBillingSettings() {
  try {
    const snapshot = await getDoc(doc(db, "appSettings", "billing"));
    billingConfig = { ...DEFAULT_CONFIG, ...(snapshot.exists() ? snapshot.data() : {}) };
    document.getElementById("collectionName").value = billingConfig.collectionName;
    document.getElementById("collectionMonths").value = billingConfig.months;
    document.getElementById("collectionAnchor").value = billingConfig.anchorMonth;
    document.getElementById("hinduRate").value = billingConfig.hinduRate;
    document.getElementById("etRate").value = billingConfig.etRate;
    document.getElementById("mintRate").value = billingConfig.mintRate;
    updateRateHints();
  } catch (error) { showMessage(`Could not load collection settings: ${error.message}`, "error"); }
}

async function loadRooms() {
  try {
    const snapshot = await getDocs(collection(db, "rooms"));
    rooms = snapshot.docs.map(item => item.data()).sort((a, b) => a.roomNo.localeCompare(b.roomNo, undefined, { numeric: true }));
    roomsTable.innerHTML = rooms.map(room => `<tr><td>${escapeHtml(room.roomNo)}</td><td>${escapeHtml(room.leader || "Not added")}</td><td>${escapeHtml(roomSubscriptions(room))}</td><td>${room.active !== false ? "Active" : "Disabled"}</td><td><button class="edit-room" data-room="${escapeHtml(room.roomNo)}">Edit</button><button class="toggle-room" data-room="${escapeHtml(room.roomNo)}">${room.active !== false ? "Disable" : "Enable"}</button><button class="delete-room" data-room="${escapeHtml(room.roomNo)}">Delete</button></td></tr>`).join("") || '<tr><td colspan="5">No rooms added yet.</td></tr>';
  } catch (error) { showMessage(`Could not load rooms: ${error.message}`, "error"); }
}

function resetRoomForm() { roomForm.reset(); document.getElementById("editingRoomId").value = ""; document.getElementById("roomFormTitle").innerHTML = '<i class="fa-solid fa-plus"></i> Add room'; document.getElementById("cancelEdit").hidden = true; document.getElementById("roomNo").readOnly = false; }

roomsTable.addEventListener("click", async event => {
  const button = event.target.closest("button"); if (!button) return;
  const room = rooms.find(item => item.roomNo === button.dataset.room); if (!room) return;
  if (button.classList.contains("edit-room")) {
    document.getElementById("editingRoomId").value = room.roomNo; document.getElementById("roomNo").value = room.roomNo; document.getElementById("roomNo").readOnly = true; document.getElementById("leaderName").value = room.leader || ""; document.getElementById("hindu").checked = Boolean(room.hindu); document.getElementById("et").checked = Boolean(room.et); document.getElementById("mint").checked = Boolean(room.mint); document.getElementById("roomFormTitle").innerHTML = '<i class="fa-solid fa-pen"></i> Update room'; document.getElementById("cancelEdit").hidden = false; document.getElementById("roomsPanel").scrollIntoView({ behavior: "smooth" }); return;
  }
  if (button.classList.contains("toggle-room")) {
    try { await updateDoc(doc(db, "rooms", room.roomNo), { active: room.active === false, updatedAt: serverTimestamp() }); showMessage(`${room.roomNo} updated successfully.`, "success"); loadRooms(); } catch (error) { showMessage(`Could not update room: ${error.message}`, "error"); }
  }
  if (button.classList.contains("delete-room")) {
    if (!window.confirm(`Delete ${room.roomNo} permanently? It will disappear from the dashboard and public room search. Existing payment records will be kept.`)) return;
    try { await deleteDoc(doc(db, "rooms", room.roomNo)); showMessage(`${room.roomNo} deleted successfully.`, "success"); resetRoomForm(); loadRooms(); } catch (error) { showMessage(`Could not delete room: ${error.message}`, "error"); }
  }
});

roomForm.addEventListener("submit", async event => {
  event.preventDefault();
  const editingId = document.getElementById("editingRoomId").value, roomNo = editingId || cleanRoomNo(document.getElementById("roomNo").value);
  if (!roomNo) return;
  const data = { roomNo, leader: document.getElementById("leaderName").value.trim(), hindu: document.getElementById("hindu").checked, et: document.getElementById("et").checked, mint: document.getElementById("mint").checked, active: true, updatedAt: serverTimestamp() };
  if (!editingId) data.billingStartMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  try { await setDoc(doc(db, "rooms", roomNo), data, { merge: true }); showMessage(`${roomNo} saved successfully.`, "success"); resetRoomForm(); loadRooms(); } catch (error) { showMessage(`Could not save room: ${error.message}`, "error"); }
});
document.getElementById("cancelEdit").addEventListener("click", resetRoomForm);

document.getElementById("billingSettingsForm").addEventListener("submit", async event => {
  event.preventDefault();
  const config = { collectionName: document.getElementById("collectionName").value.trim(), months: Number(document.getElementById("collectionMonths").value), anchorMonth: document.getElementById("collectionAnchor").value, hinduRate: Number(document.getElementById("hinduRate").value), etRate: Number(document.getElementById("etRate").value), mintRate: Number(document.getElementById("mintRate").value), updatedAt: serverTimestamp() };
  if (!config.collectionName || !config.anchorMonth || !Number.isInteger(config.months) || config.months < 1 || config.months > 24 || [config.hinduRate, config.etRate, config.mintRate].some(rate => !Number.isFinite(rate) || rate < 0)) { showMessage("Enter a collection name, 1–24 months, a start month, and valid non-negative rates.", "error"); return; }
  try { await setDoc(doc(db, "appSettings", "billing"), config); billingConfig = config; updateRateHints(); showMessage("Collection settings saved. The register now uses these values.", "success"); } catch (error) { showMessage(`Could not save collection settings: ${error.message}`, "error"); }
});

document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => { document.querySelectorAll(".tab").forEach(item => item.classList.toggle("active", item === tab)); document.getElementById("roomsPanel").classList.toggle("active", tab.dataset.tab === "rooms"); document.getElementById("accountPanel").classList.toggle("active", tab.dataset.tab === "account"); }));
document.getElementById("accountForm").addEventListener("submit", async event => { event.preventDefault(); const newEmail = document.getElementById("adminEmail").value.trim(), newPassword = document.getElementById("newPassword").value, currentPassword = document.getElementById("currentPassword").value; if (!newPassword && newEmail === currentUser.email) { showMessage("Enter a new email or password to update the account.", "error"); return; } try { await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, currentPassword)); if (newEmail !== currentUser.email) await updateEmail(currentUser, newEmail); if (newPassword) await updatePassword(currentUser, newPassword); document.getElementById("currentPassword").value = ""; document.getElementById("newPassword").value = ""; showMessage("Administrator account updated successfully.", "success"); } catch (error) { showMessage(`Could not update account: ${error.message}`, "error"); } });
document.getElementById("createAdminForm").addEventListener("submit", async event => { event.preventDefault(); const form = document.getElementById("createAdminForm"), email = document.getElementById("newAdminEmail").value.trim(), password = document.getElementById("newAdminPassword").value, confirmation = document.getElementById("confirmAdminPassword").value; if (password !== confirmation) { showMessage("The new passwords do not match.", "error"); return; } const button = form.querySelector("button[type='submit']"); button.disabled = true; try { await createUserWithEmailAndPassword(secondaryAuth, email, password); await signOut(secondaryAuth); form.reset(); showMessage(`Administrator account created for ${email}.`, "success"); } catch (error) { showMessage(`Could not create administrator: ${error.message}`, "error"); } finally { button.disabled = false; } });
onAuthStateChanged(auth, user => { if (!user) { window.location.href = "index.html"; return; } currentUser = user; document.getElementById("adminEmail").value = user.email || ""; loadBillingSettings(); loadRooms(); });
