import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { collection, doc, setDoc } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";

const roomLeaders = {
  "A-01": "S SURYA SAI GANESH, SANDERBHA BHANDARI",
  "A-02": "DEEP DAS, ABHINAV GURUNG",
  "A-03": "N. ARIHANT, V. SAI SHANMUKHA",
  "A-04": "HIMAL KHAWAS, B. NORSHITH, ADITHYA UPADHYA",
  "A-05": "AKASH SAIRAM, B BHARATH KUMAR",
  "A-06": "VAMSHI KRISHNA, SAI SATYENDRA Y",
  "A-07": "CHIRUNANDHAN, SAKETH",
  "A-08": "N SAI JWALA PRASAD, PARTHA SARATHI",
  "B-02": "SAI DARSHAN SM, B MUKUND BHARADWAJ, M YUVRAJ SAI PRAHLAD",
  "B-03": "SATHYA SAI CHARAN, AKSHAY JAIN",
  "B-04": "SAI VIGNESH P, PIYUSH BAGEL, DHANUSH DV",
  "B-05": "M SAI SARAN TEJ, C SATYESH MURTHY, K SAI ANURAG",
  "B-06": "SAI CHARAN SRINIVASAN, JASWANTH ACHARI",
  "B-07": "G SAI GANESH, PRAGYAN SHARMA",
  "B-08": "V A PRANESH, VADDI SRI SAI",
  "C-04": "K PRANAV CHAITANYA, LALA AMRIT RAY, SAI PRAVIN PRAKASH",
  "C-05": "AMISH, P SAI KARTHIK, ROHIT",
  "C-06": "C ANAGH SREEMAN NARAYANA, K LALITH KUMAR",
  "C-07": "RAMSWAMY A, HEMANTH REDDY",
  "C-08": "KEERTHAN ARADHYA, SAI PREM S S"
};

const rooms = [
  ["A-01", true, false, false], ["A-02", true, true, false], ["A-03", true, true, false],
  ["A-04", false, true, false], ["A-05", false, true, false], ["A-06", false, true, false],
  ["A-07", true, false, false], ["A-08", false, true, false], ["B-02", false, true, false],
  ["B-03", true, false, false], ["B-04", false, true, false], ["B-05", true, false, false],
  ["B-06", true, false, false], ["B-07", false, true, false], ["B-08", false, true, false],
  ["C-04", true, true, false], ["C-05", true, false, false], ["C-06", true, false, false],
  ["C-07", true, false, false], ["C-08", false, true, false], ["NA-04", false, true, false],
  ["NA-17", true, false, false], ["NA-18", false, true, false], ["NB-05", true, true, false],
  ["NB-20", false, true, false], ["NC-03T", true, false, false], ["NC-05", false, true, false],
  ["NC-06", false, true, false], ["NC-08", false, true, false], ["NC-10", false, true, false],
  ["NC-12", false, true, false], ["NC-13", false, true, false], ["NC-14", false, true, false],
  ["NC-15", false, true, false],

].map(([roomNo, hindu, et, mint]) => ({
  roomNo,
  hindu,
  et,
  mint,
  leader: roomLeaders[roomNo] || "",
  active: true
}));


const distributors = ["Siti", "Pavan", "Akash"];
const button = document.getElementById("runImport");
const log = document.getElementById("log");
let importing = false;

function write(text, kind = "") {
  const message = document.createElement("p");
  message.textContent = text;
  message.className = kind;
  log.appendChild(message);
}

function withTimeout(promise, milliseconds = 15000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Firebase did not respond. Check that Firestore Database is created and your internet connection is working.")), milliseconds)),
  ]);
}

async function importData() {
  if (importing) return;
  importing = true;
  button.disabled = true;
  log.innerHTML = "";
  write("Starting import… Please keep this page open.");
  try {
    for (let index = 0; index < rooms.length; index += 1) {
      const room = rooms[index];
      await withTimeout(setDoc(doc(collection(db, "rooms"), room.roomNo), room));
      if ((index + 1) % 5 === 0 || index === rooms.length - 1) {
        write(`Imported ${index + 1} of ${rooms.length} rooms…`);
      }
    }
    for (const name of distributors) {
      await withTimeout(setDoc(doc(collection(db, "distributors"), name), { name, active: true }));
    }
    write(`Success: imported ${rooms.length} rooms and ${distributors.length} distributors. You can now open the dashboard.`, "success");
  } catch (error) {
    console.error(error);
    write(`Import failed: ${error.message}`, "error");
    button.disabled = false;
  } finally {
    importing = false;
  }
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    write("Please sign in on the main page before importing.");
    button.disabled = true;
    return;
  }
  write("Signed in. Click Import data to add the rooms and distributors.");
  button.disabled = false;
  button.addEventListener("click", importData);
});
