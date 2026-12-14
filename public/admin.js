// admin.js - nurse's triage and queue page

const triageBody = document.getElementById('triage-body');
const queueBody = document.getElementById('queue-body');
const messageBox = document.getElementById('admin-message');

// ---------- Small helpers ----------

// Minutes -> "hh:mm", for example 470 -> "07:50"
// Turns a number of minutes into clock style so the nurse can read it at a glance.
// the time left before a patient sees a provider(remaining itme)
function toClock(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return String(hours).padStart(2, '0') + ':' + String(mins).padStart(2, '0');
}

// Arrival time -> local clock time, for example "19:55"
function formatTime(isoText) {
    return new Date(isoText).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Pain number -> colour class + word (same bands as the check-in page)
// Gives back TWO things as a pair:
//   1st = the colour name the style sheet uses (lowercase, for styles.css)
//   2nd = the word the nurse sees on the badge (capitalized)
function painBand(pain) {
    if (pain <= 3) return ['mild', 'Mild'];
    if (pain <= 6) return ['moderate', 'Moderate'];
    if (pain <= 8) return ['severe', 'Severe'];
    return ['worst', 'Worst'];
}

// Priority level -> colour class (1 = most urgent = red)
const levelClass = { 1: 'worst', 2: 'severe', 3: 'moderate' };

function showMessage(text) {
    messageBox.textContent = text;
}

// Shared "patient" and "pain" cells, used by both tables
function patientCell(p) {
    return '<td><strong>' + p.name + '</strong> · ' + p.age + ' yrs' +
        '<div class="patient-sub">' + p.chief_complaint + ' · ' + p.code + '</div></td>';
}
function painCell(p) {
    const [cls, word] = painBand(p.pain_level);
    return '<td><span class="badge ' + cls + '">' + p.pain_level + ' ' + word + '</span></td>';
}

// ---------- Load the queue and build both tables ----------

async function loadQueue() {
    try {
        const response = await fetch('/api/patients');
        const patients = await response.json();

        const waiting = patients.filter(p => p.priority_id === null);
        const queue = patients.filter(p => p.priority_id !== null);

        // Table 1: waiting for triage
        triageBody.innerHTML = waiting.length === 0
            ? '<tr><td colspan="4" class="empty">No new check-ins.</td></tr>'
            : waiting.map(p =>
                '<tr>' + patientCell(p) + painCell(p) +
                '<td>' + formatTime(p.arrival_time) + '</td>' +
                '<td><div class="triage-controls">' +
                    '<select id="level-' + p.patient_id + '" aria-label="Priority level for ' + p.name + '">' +
                        '<option value="">Level</option><option value="1">1</option><option value="2">2</option><option value="3">3</option>' +
                    '</select>' +
                    '<input id="hours-' + p.patient_id + '" type="number" min="0.5" max="48" step="0.5" placeholder="Hours" style="width:90px" aria-label="Estimated wait in hours for ' + p.name + '">' +
                    '<button type="button" class="btn-small" data-action="triage" data-id="' + p.patient_id + '">Save</button>' +
                '</div></td></tr>'
            ).join('');

        // Table 2: the queue, already in order from the server
        queueBody.innerHTML = queue.length === 0
            ? '<tr><td colspan="6" class="empty">The queue is empty.</td></tr>'
            : queue.map((p, i) => {
                const remaining = Number(p.remaining);
                const timeText = remaining > 0 ? toClock(remaining) : '<span class="due">Due now</span>';
                return '<tr><td>' + (i + 1) + '</td>' + patientCell(p) + painCell(p) +
                    '<td><span class="badge ' + levelClass[p.priority_id] + '">Level ' + p.priority_id + '</span></td>' +
                    '<td>' + timeText + '<div class="patient-sub">' +
                        '<button type="button" class="btn-small" data-action="minus" data-id="' + p.patient_id + '" aria-label="Remove 1 hour from estimate">−1h</button> ' +
                        '<button type="button" class="btn-small" data-action="plus" data-id="' + p.patient_id + '" aria-label="Add 1 hour to estimate">+1h</button>' +
                    '</div></td>' +
                    '<td>' +
                        '<button type="button" class="btn-small" data-action="up" data-id="' + p.patient_id + '" aria-label="Bump up">▲</button> ' +
                        '<button type="button" class="btn-small" data-action="down" data-id="' + p.patient_id + '" aria-label="Bump down">▼</button>' +
                        '<button type="button" class="btn-small btn-remove" data-action="seen" data-id="' + p.patient_id + '">Seen</button>' +
                    '</td></tr>';
            }).join('');
    } catch (err) {
        showMessage('Could not load the queue. Is the server running?');
    }
}


// Send a change to the server (used by Save, -1h/+1h, up/down, and Seen).
// url    = where to send it      (example: /api/patients/5/triage)
// method = what kind of request  (PUT to change, DELETE to remove)
// body   = the info to send      (example: { priority: 2, hours: 4 })
async function send(url, method, body) {
    const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error);
    }
}


// ONE listener for the whole page: it hears EVERY click, then works out which button was clicked.

document.addEventListener('click', async (event) => {
    // event.target = the exact thing the nurse clicked on
    // .closest(...) = start there and look UP until you find a matching button
    // 'button[data-action]' = only buttons that have an action tag (Save, ▲, ▼, +1h, −1h, Seen)
    // If none is found, button = null (nothing)
    const button = event.target.closest('button[data-action]');

    // No action button found? (dropdown, Hours box, text, empty space) -> stop and do nothing
    if (!button) return;

     // action = what to do (triage, up, down, plus, minus, seen)
    // id = which patient (example: 5)
    const action = button.dataset.action;
    const id = button.dataset.id;

    try {
        if (action === 'triage') {
            // Find THIS patient's Level box and read what the nurse picked (example: "2")
            const level = document.getElementById('level-' + id).value;
             // Find THIS patient's Hours box and read what the nurse typed (example: "4")
            const hours = document.getElementById('hours-' + id).value;
             // If either box is empty, tell the nurse and stop (nothing goes to the server)
            if (!level || !hours) {
                showMessage('Choose a level and enter the estimated wait in hours.');
                return;
            }
            // Send this patient's level and hours to the server's triage route, and WAIT for the answer.
            await send('/api/patients/' + id + '/triage', 'PUT', { priority: level, hours: hours });
            showMessage('Patient triaged.');
        }

        // Was it ▲ (up) or ▼ (down)? Both are handled here.
        if (action === 'up' || action === 'down') {
            await send('/api/patients/' + id + '/priority', 'PUT', { direction: action });
            showMessage('Priority updated.');
        }

        // Was it +1h (plus) or −1h (minus)? Both are handled here.
        if (action === 'plus' || action === 'minus') {
            await send('/api/patients/' + id + '/estimate', 'PUT', { minutes: action === 'plus' ? 60 : -60 });
            showMessage('Estimate updated.');
        }
// Was it Seen? Remove the patient from the queue.
        if (action === 'seen') {
            await send('/api/patients/' + id, 'DELETE');
            showMessage('Patient removed from the queue.');
        }
// After any change, reload the queue so the nurse sees the new order and times.
        loadQueue();
    } catch (err) {
        showMessage(err.message);
    }
});

// Refresh button, and load the queue when the page opens
document.getElementById('refresh').addEventListener('click', () => {
    showMessage('');
    loadQueue();
});

loadQueue();