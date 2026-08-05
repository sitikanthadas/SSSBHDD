import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import {
  collection,
  getDocs,
  doc,
  query,
  where,
  Timestamp,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

const today = new Date();
document.getElementById("distributionDate").value = today.toISOString().split("T")[0];
document.getElementById("today").textContent = today.toDateString();

let rooms = [];
let currentUser = null;
const table = document.getElementById("distributionTable");

async function loadRooms() {
  try {
    const activeRooms = query(collection(db, "rooms"), where("active", "==", true));
    const snapshot = await getDocs(activeRooms);

    rooms = snapshot.docs
      .map((roomDoc) => {
        const room = roomDoc.data();
        return {
          roomNo: room.roomNo,
          hindu: Boolean(room.hindu),
          et: Boolean(room.et),
          mint: Boolean(room.mint),
          delivered: false,
        };
      })
      .sort((a, b) => a.roomNo.localeCompare(b.roomNo, undefined, { numeric: true }));

    renderTable();
  } catch (error) {
    console.error("Could not load rooms:", error);
    alert("Could not load rooms. Please check your Firebase connection and run the room importer once.");
  }
}

function renderTable() {
  table.innerHTML = "";
  const deliveredRooms = rooms.filter((room) => room.delivered).length;
  const allRoomsButton = document.getElementById("allRoomsButton");

  if (allRoomsButton) {
    const everyRoomDelivered = rooms.length > 0 && deliveredRooms === rooms.length;
    allRoomsButton.innerHTML = everyRoomDelivered
      ? '<i class="fa-solid fa-rotate-left"></i> Clear All'
      : '<i class="fa-solid fa-check-double"></i> All Rooms';
  }

  rooms.forEach((room, index) => {
    table.insertAdjacentHTML(
      "beforeend",
      `<tr>
        <td>${room.roomNo}</td>
        <td>${room.hindu ? "✓" : ""}</td>
        <td>${room.et ? "✓" : ""}</td>
        <td>${room.mint ? "✓" : ""}</td>
        <td>
          <button class="status-btn ${room.delivered ? "done" : "pending"}" onclick="toggleStatus(${index})">
            ${room.delivered ? "✓ Delivered" : "○ Pending"}
          </button>
        </td>
      </tr>`
    );
  });

  document.getElementById("progressCount").textContent = `${deliveredRooms} / ${rooms.length}`;
}

function toggleStatus(index) {
  rooms[index].delivered = !rooms[index].delivered;
  renderTable();
}
window.toggleStatus = toggleStatus;

document.getElementById("allRoomsButton").addEventListener("click", () => {
  const everyRoomDelivered = rooms.length > 0 && rooms.every((room) => room.delivered);
  rooms.forEach((room) => (room.delivered = !everyRoomDelivered));
  renderTable();
});

document.getElementById("saveButton").addEventListener("click", async () => {
  const distributor = document.getElementById("distributor").value;
  const date = document.getElementById("distributionDate").value;
  const message = document.getElementById("saveMessage");
  const saveButton = document.getElementById("saveButton");

  if (!distributor) {
    alert("Please select a distributor before saving.");
    return;
  }
  if (!date || !currentUser) {
    alert("Please sign in again before saving.");
    return;
  }
  if (rooms.length === 0) {
    alert("There are no active rooms to save. Please import the room list first.");
    return;
  }

  saveButton.disabled = true;
  const distributionRef = doc(db, "distributions", date);

  try {
    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(distributionRef);
      if (existing.exists()) {
        throw new Error("A distribution has already been saved for this date.");
      }

      transaction.set(distributionRef, {
        date,
        distributor,
        createdBy: currentUser.uid,
        createdAt: Timestamp.now(),
        rooms: rooms.map(({ roomNo, delivered }) => ({ roomNo, delivered })),
        deliveredRooms: rooms.filter((room) => room.delivered).length,
        totalRooms: rooms.length,
      });
    });

    message.style.display = "block";
    document.getElementById("distributor").value = "";
    rooms.forEach((room) => (room.delivered = false));
    renderTable();
    setTimeout(() => (message.style.display = "none"), 2500);
  } catch (error) {
    console.error("Failed to save distribution:", error);
    alert(error.message || "Could not save the distribution.");
  } finally {
    saveButton.disabled = false;
  }
});

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }
  currentUser = user;
  loadRooms();
});
