import { signup, login } from "../api.js";
import { saveSession } from "../session.js";

const signupForm = document.querySelector("#signup-form");
const loginForm = document.querySelector("#login-form");
const message = document.querySelector("#auth-message");

function showMessage(text) {
    message.textContent = text;
}

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(signupForm);

    try {
        showMessage("Creating your account...");

        const result = await signup({
            name: formData.get("name"),
            email: formData.get("email"),
            password: formData.get("password"),
            role: formData.get("role")
        });

        saveSession(result);

        showMessage("Account created successfully.");

        window.location.href =
            result.user.role === "organizer"
                ? "organizer.html"
                : "index.html";
    } catch (error) {
        showMessage(error.message);
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(loginForm);

    try {
        showMessage("Logging in...");

        const result = await login({
            email: formData.get("email"),
            password: formData.get("password")
        });

        saveSession(result);

        showMessage("Login successful.");

        window.location.href =
            result.user.role === "organizer"
                ? "organizer.html"
                : "index.html";
    } catch (error) {
        showMessage(error.message);
    }
});