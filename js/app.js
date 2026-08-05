/*=============================
TODAY'S DATE
=============================*/

const dateInput = document.getElementById("dispatchDate");

if(dateInput){

    const today = new Date();

    const year = today.getFullYear();

    const month = String(today.getMonth()+1).padStart(2,'0');

    const day = String(today.getDate()).padStart(2,'0');

    dateInput.value = `${year}-${month}-${day}`;

}
// ===========================
// SHOW / HIDE PASSWORD
// ===========================

const eyeBtn = document.querySelector(".eye-btn");
const password = document.getElementById("password");

if (eyeBtn && password) {
    eyeBtn.addEventListener("click", () => {

        if (password.type === "password") {
            password.type = "text";
            eyeBtn.innerHTML = '<i class="fa-solid fa-eye-slash"></i>';
        } else {
            password.type = "password";
            eyeBtn.innerHTML = '<i class="fa-solid fa-eye"></i>';
        }

    });
}

// ===========================
// SEARCH BUTTON
// ===========================

const searchBtn = document.querySelector(".search-btn");

if (searchBtn) {

    searchBtn.addEventListener("click", () => {

        const room = document.getElementById("roomNumber").value;
        const date = document.getElementById("dispatchDate").value;

        if (room === "") {

            alert("Please select a room number.");

            return;

        }

        if (date === "") {

            alert("Please select a newspaper date.");

            return;

        }

        const roomId = room.replace(/\s*-\s*/g, "-").replace(/\s+/g, "");
        window.location.href = `room-status.html?room=${encodeURIComponent(roomId)}&date=${encodeURIComponent(date)}`;

    });

}

const loginBtn = document.querySelector(".login-btn");

// ===========================
// ENTER KEY SUPPORT
// ===========================

document.addEventListener("keydown", function (e) {

    if (e.key === "Enter") {

        if (document.activeElement.id === "username" ||
            document.activeElement.id === "password") {

            loginBtn.click();

        } else {

            searchBtn.click();

        }

    }

});
