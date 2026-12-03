// wait.js - patient checks their time remaining

const form = document.getElementById('wait-form');
const errorBox = document.getElementById('error');
const result = document.getElementById('result');

// Turn minutes into hh:mm, for example 470 -> "07:50"
function toClock(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
}

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
    result.hidden = true;
}

form.addEventListener('input', () => { errorBox.hidden = true; });

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const name = document.getElementById('name').value.trim();
    const code = document.getElementById('code').value.trim();

    // 1. Check the form
    if (!name || !code) {
        showError('Please enter your name and 3-letter code.');
        return;
    }
    if (!/^[A-Za-z]{3}$/.test(code)) {
        showError('Your code is 3 letters.');
        return;
    }

    // 2. Ask the server
    try {
        const response = await fetch('/api/wait', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, code })
        });
        const data = await response.json();

        if (!response.ok) {
            showError(data.error);
            return;
        }

        // 3. Show the answer
        document.getElementById('result-greeting').textContent = 'Hi ' + data.name + ' · ' + data.complaint;

        if (!data.triaged) {
            document.getElementById('result-time').textContent = '--:--';
            document.getElementById('result-label').textContent = 'Waiting for triage. A triage nurse will review your check-in shortly.';
        } else if (data.remaining === 0) {
            document.getElementById('result-time').textContent = '00:00';
            document.getElementById('result-label').textContent = 'You should be called soon. Please check with the triage desk.';
        } else {
            document.getElementById('result-time').textContent = toClock(data.remaining);
            document.getElementById('result-label').textContent = 'Time remaining before you see a healthcare provider (hours : minutes)';
        }

        errorBox.hidden = true;
        result.hidden = false;
    } catch (err) {
        showError('Could not reach the server. Please try again.');
    }
});