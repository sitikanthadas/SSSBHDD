import { auth } from "./firebase.js";

import {
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";

const loginBtn = document.querySelector(".login-btn");

loginBtn.addEventListener("click", async () => {

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();

    if (!username || !password) {
        alert("Please enter username and password.");
        return;
    }

    try {

        await signInWithEmailAndPassword(
            auth,
            username,
            password
        );

        window.location.href = "admin.html";

    } catch (error) {

        alert(error.message);

    }

});