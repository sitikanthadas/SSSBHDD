import { db } from "./firebase.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

const parameters = new URLSearchParams(window.location.search);
const roomId = parameters.get("room"), date = parameters.get("date"), notice = document.getElementById("deliveryNotice");
const ADVANCE_MONTHS = 3, ADVANCE_CYCLE_ANCHOR = "2026-08";

function updateNotice(type, icon, title, text) { notice.className = `notice ${type}`; notice.innerHTML = `<i class="fa-solid ${icon}"></i><div><h3>${title}</h3><p>${text}</p></div>`; }
function displayDate(value) { return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(`${value}T00:00:00`)); }
function monthText(month) { return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(`${month}-01T00:00:00`)); }
function addMonths(month, count) { const [year, value] = month.split("-").map(Number), newDate = new Date(year, value - 1 + count, 1); return `${newDate.getFullYear()}-${String(newDate.getMonth() + 1).padStart(2, "0")}`; }
function advanceCycleStart(month) { const [anchorYear, anchorMonth] = ADVANCE_CYCLE_ANCHOR.split("-").map(Number), [year, value] = month.split("-").map(Number), difference = ((year - anchorYear) * 12) + value - anchorMonth; return addMonths(ADVANCE_CYCLE_ANCHOR, Math.floor(Math.max(0, difference) / ADVANCE_MONTHS) * ADVANCE_MONTHS); }
function setPaymentCard(type, amount, dueText, badge) { const card = document.getElementById("paymentCard"); card.className = `payment-card ${type}`; document.getElementById("paymentAmount").textContent = amount; document.getElementById("paymentDueDate").textContent = dueText; document.getElementById("paymentBadge").textContent = badge; }

async function loadPaymentSummary(room, selectedMonth) {
  const monthlyCharge = (room.hindu ? 270 : 0) + (room.et ? 200 : 0);
  if (monthlyCharge === 0) { setPaymentCard("paid", "₹0 payable", "There is no billed newspaper subscription for this room.", "No payment due"); return; }
  const startMonth = advanceCycleStart(selectedMonth), endMonth = addMonths(startMonth, ADVANCE_MONTHS - 1);
  const snapshot = await getDoc(doc(db, "advanceCollections", `${startMonth}_${room.roomNo}`));
  const record = snapshot.exists() ? snapshot.data() : {};
  const totalDue = Number(record.amountDue ?? monthlyCharge * ADVANCE_MONTHS), received = Number(record.amountReceived || 0), outstanding = Math.max(0, totalDue - received);
  const cycleText = `${monthText(startMonth)} to ${monthText(endMonth)}`;
  if (outstanding === 0) setPaymentCard("paid", "₹0 payable", `Advance collection for ${cycleText} has been received.`, "Paid");
  else setPaymentCard("pending", `₹${outstanding} payable`, `Advance collection for ${cycleText}.`, received > 0 ? "Part payment" : "Payment due");
}

if (!roomId || !date) updateNotice("error", "fa-circle-exclamation", "Search details missing", "Please return to the search page and select both a room and date.");
else { document.getElementById("roomNumber").textContent = roomId; document.getElementById("selectedDate").textContent = displayDate(date); loadStatus(); }

async function loadStatus() {
  try {
    const [roomSnapshot, distributionSnapshot] = await Promise.all([getDoc(doc(db, "rooms", roomId)), getDoc(doc(db, "distributions", date))]);
    if (!roomSnapshot.exists()) { document.getElementById("newspapers").innerHTML = "<p>Room subscription details are not available.</p>"; updateNotice("error", "fa-circle-exclamation", "Room not found", "Please check the room number and try again."); return; }
    const room = roomSnapshot.data();
    const titles = [["hindu", "The Hindu"], ["et", "Economic Times"], ["mint", "Mint"]].filter(([field]) => room[field]).map(([, title]) => `<span class="paper-pill">${title}</span>`);
    document.getElementById("newspapers").innerHTML = titles.length ? titles.join("") : "<p>No active newspaper subscription.</p>";
    document.getElementById("roomLeader").textContent = room.leader || "To be added";
    try { await loadPaymentSummary(room, date.slice(0, 7)); } catch (error) { console.error("Could not load payment summary:", error); setPaymentCard("pending", "Payment details unavailable", "Please contact the administrator for the current payment balance.", "Check required"); }
    if (!distributionSnapshot.exists()) { updateNotice("warning", "fa-clock", "Delivery update not available", "No distribution has been saved for this date yet."); return; }
    const distribution = distributionSnapshot.data(), roomDelivery = distribution.rooms?.find(entry => entry.roomNo === roomId);
    if (roomDelivery?.delivered) updateNotice("success", "fa-circle-check", "Newspapers delivered successfully", "Your subscribed newspapers have been marked as delivered for this date.");
    else updateNotice("warning", "fa-phone", "Delivery pending", `Please contact ${distribution.distributor || "the distributor"} regarding your newspaper delivery.`);
  } catch (error) { console.error("Could not load room status:", error); document.getElementById("newspapers").innerHTML = "<p>Unable to load subscriptions.</p>"; updateNotice("error", "fa-circle-exclamation", "Could not load status", "Please try again in a moment."); }
}
