// checkin.js - patient check-in page

// checkin.js = what HAPPENS on the check-in page (index.html).
// index.html is what's ON the page; this file makes it work:
// pain buttons, checking for blanks, sending the check-in, showing the code or an error.

// Grab the parts of the page we need
// The whole check-in form (name, date of birth, card, complaint, pain, Submit button)
const form = document.getElementById('checkin-form');

// The box where problems are shown (the red "Please enter your..." box you tested)
const errorBox = document.getElementById('error');

// ALL 10 pain buttons (1 to 10) at once, found by their shared class "pain-button"
const painButtons = document.querySelectorAll('.pain-button');

// Remembers which pain number the patient picked. Starts empty (nothing picked yet).
// "let" because it changes every time the patient clicks a different pain button.
let selectedPain = null;


// Show or hide the red error message
// SHOW: put the message in the red box, then make the box visible
function showError(message) {
    errorBox.textContent = message;// write the message (as plain text)
    errorBox.hidden = false;       // un-hide the box

}
// HIDE: make the red box invisible again (the old message stays inside, unseen)
function hideError() {
    errorBox.hidden = true;
}

// Pain buttons: select one at a time
// Go through all 10 pain buttons and give EACH one a click listener
painButtons.forEach(button => {
    // When THIS button is clicked..
    button.addEventListener('click', () => {
        // 1. Un-pick ALL 10 buttons first (clears the old choice)
        painButtons.forEach(b => b.setAttribute('aria-pressed', 'false'));
        // 2. Pick THIS button (the one the patient just clicked)
        button.setAttribute('aria-pressed', 'true');
        // 3. Remember which pain number the patient picked (1 to 10)
        selectedPain = Number(button.dataset.pain);
         // 4. Clear any old red error, since the patient is fixing things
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
     // For each blank answer, add a phrase to the list of missing things. 
     // Then show the list in the red box.
     //push means "add to the end of the array"
    if (!name) missing.push('your full name');
    if (!dob) missing.push('your date of birth');
    if (!card) missing.push('your health card number');
    if (!complaint) missing.push('your chief complaint');
    if (!selectedPain) missing.push('your pain level');
    // If the list has anything in it...
    // more than 0 things are missing, so show the red box 
    // and stop (nothing goes to the server)
    if (missing.length > 0) {
        showError('Please enter ' + missing.join(', ') + '.');
        return;
    }

    // 2. "fetch" is a modern way to send HTTP requests to the server and get a response back.
    // The server will check the info, add it to the database, and send back a 3-letter code.
    // post is the HTTP method for "create something new" (the patient in the database)
    //request goes to the server as JSON, and return as JSON with the patient's name and code.
    try {
        const response = await fetch('/api/patients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, dob, card, complaint, pain: selectedPain })
        });
        const data = await response.json();

        if (!response.ok) {
            // Show the SERVER's own error message in the red box
            // (for example, "Server error. Please try again." if the database can't be reached

            showError(data.error);
            return;
        }

        // 3. Hide the form and show the code
        // the checkin worked! Hide the whole form so the patient can't submit twice
        form.hidden = true;
        // Write the patient's name in the confirmation box (from the server's answer)
        document.getElementById('confirm-name').textContent = data.name;
        // Write their new 3-letter code in the confirmation box (from the server's answer)
        document.getElementById('confirm-code').textContent = data.code;
        // Show the confirmation box (it was hidden until now)
        document.getElementById('confirmation').hidden = false;
    } catch (err) {
        // The server couldn't be reached at all (not running, or no connection)
        showError('Could not reach the server. Please try again.');
    }
});