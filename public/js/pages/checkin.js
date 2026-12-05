import { checkInTicket } from "../api.js";

const form = document.querySelector("#checkin-form");
const message = document.querySelector("#message");
const startButton = document.querySelector("#start-scan");
const stopButton = document.querySelector("#stop-scan");
const video = document.querySelector("#camera-preview");

let cameraStream = null;
let scanning = false;
let detector = null;

async function startScanner() {
    if (!("BarcodeDetector" in window)) {
        message.textContent =
            "QR scanning is not supported by this browser. Please enter the ticket code manually.";
        return;
    }

    try {
        detector = new BarcodeDetector({
            formats: ["qr_code"]
        });

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" }
        });

        video.srcObject = cameraStream;
        await video.play();

        scanning = true;
        startButton.disabled = true;
        stopButton.disabled = false;

        scanFrame();
    } catch (error) {
        message.textContent =
            `Could not start camera: ${error.message}`;
        stopScanner();
    }
}

async function scanFrame() {
    if (!scanning) return;

    try {
        const codes = await detector.detect(video);

        if (codes.length > 0 && codes[0].rawValue) {
            form.elements.token.value = codes[0].rawValue;
            message.textContent =
                "Ticket QR code detected. Submit the form to check in.";
            stopScanner();
            return;
        }
    } catch {
        message.textContent = "Unable to read QR code. Try again.";
    }

    if (scanning) {
        requestAnimationFrame(scanFrame);
    }
}

function stopScanner() {
    scanning = false;

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    video.srcObject = null;
    startButton.disabled = false;
    stopButton.disabled = true;
}

startButton.addEventListener("click", startScanner);
stopButton.addEventListener("click", stopScanner);

form.addEventListener("submit", async event => {
    event.preventDefault();

    const eventId = form.elements.eventId.value.trim();
    const token = form.elements.token.value.trim();

    message.textContent = "Checking ticket...";

    try {
        const result = await checkInTicket({ eventId, token });

        message.textContent =
            `Check-in successful. Booking reference: ${result.reference}`;

        form.elements.token.value = "";
    } catch (error) {
        message.textContent = error.message;
    }
});

window.addEventListener("pagehide", stopScanner);