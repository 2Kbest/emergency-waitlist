// wait.js - patient checks their time remaining


// The form: Full name box, 3-letter code box, and the "Check my wait" button
const form = document.getElementById('wait-form');
// The red box for problems (example: "We couldn't find a check-in with that name and code...")
const errorBox = document.getElementById('error');
// The white result box: "Hi Rob King · Fever", the big clock, and the message under it
const result = document.getElementById('result');

// Turn minutes into hh:mm, for example 470 -> "07:50"
// Turns a number of minutes into clock style so the nurse can read it at a glance.
// the time left before a patient sees a provider(remaining time)
function toClock(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
}

// SHOW: put the message in the red box, then make the box visible
function showError(message) {
    errorBox.textContent = message;// write the message (as plain text)
    errorBox.hidden = false;// un-hide the box
    //"When there's an error, wait.js hides the result box,
    // and shows the red message instead, 
    // so the patient never sees an old wait time next to an error."
    result.hidden = true;
}

//This one line clears the red box as soon as the patient starts typing
form.addEventListener('input', () => { errorBox.hidden = true; });

// When the patient clicks "Check my wait" (or presses Enter in a box)...
form.addEventListener('submit', async (event) => {

    // so wait.js can check the info(patient's name and code) and ask the server instead
    event.preventDefault();
    
    // Read what the patient typed in the Full name box, and cut off extra spaces at the start and end
    const name = document.getElementById('name').value.trim();
    // Read what the patient typed in the 3-letter code box, and cut off extra spaces too
    const code = document.getElementById('code').value.trim();

    // 1. Check the form
    if (!name || !code) {
        showError('Please enter your name and 3-letter code.');
        return;
    }
    // Check the code is EXACTLY 3 LETTERS before asking the server.
    // The pattern /^[A-Za-z]{3}$/ means: from start to end, 
    // exactly 3 letters (capitals or not), nothing else.
    if (!/^[A-Za-z]{3}$/.test(code)) {
        showError('Your code must be exactly 3 letters.');
        return;
    }

    // 2. Ask the server
    try {
        // Send the name and code to the server's wait route (POST /api/wait) and wait for the answer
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
        // Top line of the result box: "Hi Jake Paul" · Fever" (name + complaint from the server)
        document.getElementById('result-greeting').textContent = 'Hi ' + data.name + ' · ' + data.complaint;

         // STATE 1: the nurse hasn't triaged them yet -> no clock to show
        if (!data.triaged) {
            document.getElementById('result-time').textContent = '--:--';
            document.getElementById('result-label').textContent = 'Waiting for triage. A triage nurse will review your check-in shortly.';
            
        // STATE 2: the nurse triaged them, but the patient is next in line -> show "00:00" and a message
        } else if (data.remaining === 0) {
            document.getElementById('result-time').textContent = '00:00';
            document.getElementById('result-label').textContent = 'You should be called soon. Please check with the triage desk.';

        // STATE 3: the nurse triaged them, and the patient has to wait -> show the clock and a message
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