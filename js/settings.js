import { auth, db, firebaseConfig } from "./firebase.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth, onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, updateEmail, updatePassword, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { collection, doc, getDocs, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

let currentUser;
let rooms = [];
const secondaryApp = getApps().find((app) => app.name === "adminCreator") || initializeApp(firebaseConfig, "adminCreator");
const secondaryAuth = getAuth(secondaryApp);
const message = document.getElementById("settingsMessage");
const roomsTable = document.getElementById("roomsTable");
const roomForm = document.getElementById("roomForm");
function showMessage(text, type) { message.className = `page-message ${type}`; message.textContent = text; window.scrollTo({ top: 0, behavior: "smooth" }); }
function escapeHtml(value = "") { return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character])); }
function cleanRoomNo(value) { return value.trim().toUpperCase().replace(/\s*-\s*/g, "-").replace(/\s+/g, ""); }
function roomSubscriptions(room) { return [["hindu", "The Hindu"], ["et", "ET"], ["mint", "Mint"]].filter(([field]) => room[field]).map(([, name]) => name).join(", ") || "None"; }

async function loadRooms() {
  try {
    const snapshot = await getDocs(collection(db, "rooms"));
    rooms = snapshot.docs.map((item) => item.data()).sort((a, b) => a.roomNo.localeCompare(b.roomNo, undefined, { numeric: true }));
    roomsTable.innerHTML = rooms.map((room) => `<tr><td>${escapeHtml(room.roomNo)}</td><td>${escapeHtml(room.leader || "Not added")}</td><td>${escapeHtml(roomSubscriptions(room))}</td><td>${room.active !== false ? "Active" : "Disabled"}</td><td><button class="edit-room" data-room="${escapeHtml(room.roomNo)}">Edit</button><button class="toggle-room" data-room="${escapeHtml(room.roomNo)}">${room.active !== false ? "Disable" : "Enable"}</button></td></tr>`).join("") || '<tr><td colspan="5">No rooms added yet.</td></tr>';
  } catch (error) { showMessage(`Could not load rooms: ${error.message}`, "error"); }
}

function resetRoomForm() {
  roomForm.reset(); document.getElementById("editingRoomId").value = ""; document.getElementById("roomFormTitle").innerHTML = '<i class="fa-solid fa-plus"></i> Add room'; document.getElementById("cancelEdit").hidden = true;
}

roomsTable.addEventListener("click", async (event) => {
  const button = event.target.closest("button"); if (!button) return;
  const room = rooms.find((item) => item.roomNo === button.dataset.room); if (!room) return;
  if (button.classList.contains("edit-room")) {
    document.getElementById("editingRoomId").value = room.roomNo; document.getElementById("roomNo").value = room.roomNo; document.getElementById("roomNo").readOnly = true; document.getElementById("leaderName").value = room.leader || ""; document.getElementById("hindu").checked = Boolean(room.hindu); document.getElementById("et").checked = Boolean(room.et); document.getElementById("mint").checked = Boolean(room.mint); document.getElementById("roomFormTitle").innerHTML = '<i class="fa-solid fa-pen"></i> Update room'; document.getElementById("cancelEdit").hidden = false; document.getElementById("roomsPanel").scrollIntoView({ behavior: "smooth" }); return;
  }
  if (button.classList.contains("toggle-room")) {
    try { await updateDoc(doc(db, "rooms", room.roomNo), { active: room.active === false, updatedAt: serverTimestamp() }); showMessage(`${room.roomNo} updated successfully.`, "success"); loadRooms(); } catch (error) { showMessage(`Could not update room: ${error.message}`, "error"); }
  }
});

roomForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const editingId = document.getElementById("editingRoomId").value;
  const roomNo = editingId || cleanRoomNo(document.getElementById("roomNo").value);
  if (!roomNo) return;
  const data = { roomNo, leader: document.getElementById("leaderName").value.trim(), hindu: document.getElementById("hindu").checked, et: document.getElementById("et").checked, mint: document.getElementById("mint").checked, active: true, updatedAt: serverTimestamp() };
  if (!editingId) data.billingStartMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  try { await setDoc(doc(db, "rooms", roomNo), data, { merge: true }); showMessage(`${roomNo} saved successfully.`, "success"); resetRoomForm(); document.getElementById("roomNo").readOnly = false; loadRooms(); } catch (error) { showMessage(`Could not save room: ${error.message}`, "error"); }
});
document.getElementById("cancelEdit").addEventListener("click", () => { resetRoomForm(); document.getElementById("roomNo").readOnly = false; });

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => { document.querySelectorAll(".tab").forEach((item) => item.classList.toggle("active", item === tab)); document.getElementById("roomsPanel").classList.toggle("active", tab.dataset.tab === "rooms"); document.getElementById("accountPanel").classList.toggle("active", tab.dataset.tab === "account"); }));

document.getElementById("accountForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const newEmail = document.getElementById("adminEmail").value.trim(); const newPassword = document.getElementById("newPassword").value; const currentPassword = document.getElementById("currentPassword").value;
  if (!newPassword && newEmail === currentUser.email) { showMessage("Enter a new email or password to update the account.", "error"); return; }
  try {
    await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, currentPassword));
    if (newEmail !== currentUser.email) await updateEmail(currentUser, newEmail);
    if (newPassword) await updatePassword(currentUser, newPassword);
    document.getElementById("currentPassword").value = ""; document.getElementById("newPassword").value = ""; showMessage("Administrator account updated successfully.", "success");
  } catch (error) { showMessage(`Could not update account: ${error.message}`, "error"); }
});

document.getElementById("createAdminForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const form = document.getElementById("createAdminForm");
  const email = document.getElementById("newAdminEmail").value.trim();
  const password = document.getElementById("newAdminPassword").value;
  const confirmation = document.getElementById("confirmAdminPassword").value;

  if (password !== confirmation) {
    showMessage("The new passwords do not match.", "error");
    return;
  }

  const button = form.querySelector("button[type='submit']");
  button.disabled = true;

  try {
    await createUserWithEmailAndPassword(secondaryAuth, email, password);
    await signOut(secondaryAuth);

    form.reset();
    showMessage(`Administrator account created for ${email}.`, "success");
  } catch (error) {
    showMessage(`Could not create administrator: ${error.message}`, "error");
  } finally {
    button.disabled = false;
  }
});

onAuthStateChanged(auth, (user) => { if (!user) { window.location.href = "index.html"; return; } currentUser = user; document.getElementById("adminEmail").value = user.email || ""; loadRooms(); });
