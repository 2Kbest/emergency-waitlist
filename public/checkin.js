// checkin.js - patient check-in page

// Grab the parts of the page we need
const form = document.getElementById('checkin-form');
const errorBox = document.getElementById('error');
const painButtons = document.querySelectorAll('.pain-button');
let selectedPain = null;

// Show or hide the red error message
function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
}
function hideError() {
    errorBox.hidden = true;
}

// Pain buttons: select one at a time
painButtons.forEach(button => {
    button.addEventListener('click', () => {
        painButtons.forEach(b => b.setAttribute('aria-pressed', 'false'));
        button.setAttribute('aria-pressed', 'true');
        selectedPain = Number(button.dataset.pain);
        hideError();
    });
});

// Hide the error as soon as the patient changes anything
form.addEventListener('input', hideError);

// Submit: check the form, send it to the server, show the code
form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const name = document.getElementById('name').value.trim();
    const dob = document.getElementById('dob').value;
    const card = document.getElementById('card').value.trim();
    const complaint = document.getElementById('complaint').value;

    // 1. Check that nothing is missing
    const missing = [];
    if (!name) missing.push('your full name');
    if (!dob) missing.push('your date of birth');
    if (!card) missing.push('your health card number');
    if (!complaint) missing.push('your chief complaint');
    if (!selectedPain) missing.push('your pain level');
    if (missing.length > 0) {
        showError('Please enter ' + missing.join(', ') + '.');
        return;
    }

    // 2. Send the check-in to the server
    try {
        const response = await fetch('/api/patients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, dob, card, complaint, pain: selectedPain })
        });
        const data = await response.json();

        if (!response.ok) {
            showError(data.error);
            return;
        }

        // 3. Hide the form and show the code
        form.hidden = true;
        document.getElementById('confirm-name').textContent = data.name;
        document.getElementById('confirm-code').textContent = data.code;
        document.getElementById('confirmation').hidden = false;
    } catch (err) {
        showError('Could not reach the server. Please try again.');
    }
});