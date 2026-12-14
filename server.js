
// server.js - Hospital Triage web server
//"The browser sends a request, server.js checks it, asks PostgreSQL through the pool, 
// and sends back JSON with a status code. There are 7 routes covering check-in, 
// the wait check, the queue, and the nurse's controls."


// What this file does: This file sets up an Express server that connects to a PostgreSQL database
// (emergency_waitlist) and provides 7 API routes for the Hospital Triage app.
// It uses the pg module (a Pool) to manage the database connection and queries.
// It also serves the pages in the public folder (index.html, wait.html, admin.html).
// The server listens on port 3000 and responds with JSON data:
//   - Patients: check in (POST /api/patients) and check their wait (POST /api/wait)
//   - Nurse/Admin: view the queue (GET /api/patients), triage, bump priority up/down,
//     add/remove an hour, and remove a patient once seen (PUT / DELETE /api/patients/:id)


// Six sections of code in this file:
//
// 1. Setup: load tools (require('express'), require('pg')), create app + port,
//    middleware (express.json, express.static), and the pool (PostgreSQL connection details).
// 2. GET /api/patients: the queue for the Admin page (with age + minutes remaining).
// 3. makeCode + POST /api/patients: patient checks in and gets a unique 3-letter code.
// 4. POST /api/wait: patient enters name + code to see their time remaining.
// 5. Nurse routes: triage, bump priority up/down, add/remove an hour, remove when seen.
// 6. app.listen: start the server on port 3000.
//
// Every route follows the same pattern:
//   check input -> pool.query (borrows a connection, runs SQL, returns it) -> send JSON -> catch errors
const express = require('express');
const { Pool } = require('pg');


// Create the web server object and store it in "app".
const app = express();
// The port number the web server will listen on.
// Visit the app at http://localhost:3000
const port = 3000;

// Read JSON sent by the pages (needed for check-in, triage, and login)
app.use(express.json());

// Serve the pages in the public folder (index.html, admin.html, ...)
app.use(express.static('public'));

// Set up the database connection pool
// The Pool: gives connection details for PostgreSQL
// pool connects Node.js server to the PostgreSQL database using the specified host, port, user, password, and database name.
// pool gives a connection to each of the 7 /api routes; each route sends its SQL to the PostgreSQL database
// and returns the result as JSON.
// server used this password to log in to the database
const pool = new Pool({
    host: "127.0.0.1",                     // where PostgreSQL lives (my computer)
    port: "5432",                          // which door to knock on
    user: "postgres",                      // who's logging in
    password: process.env.DB_PASSWORD,     // the password, read from an environment variable (never pushed to GitHub)
    database: "emergency_waitlist"         // which database to use
});

// “The GET route at /api/patients sends the Admin page the full patient list, both waiting and triaged.
// The admin page then splits them into the triage list and the queue.”
app.get('/api/patients', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT *,
                    DATE_PART('year', AGE(date_of_birth)) AS age,
                    estimated_wait - FLOOR(EXTRACT(EPOCH FROM (LOCALTIMESTAMP - arrival_time)) / 60) AS remaining
             FROM patients
             ORDER BY priority_id ASC NULLS FIRST, arrival_time ASC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).send('Server error');
        console.error('Database error', err.stack);
    }
});

// Make a random 3-letter code, like "KQZ"
// The patient uses this code (with their name) on the wait page to see their time left.
function makeCode() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    // Start with an empty code and add letters to it
    let code = '';
    for (let i = 0; i < 3; i++) {
        // Pick a random letter and add it to the end of the code
        code += letters[Math.floor(Math.random() * letters.length)];
    }
    return code;
}

// POST /api/patients - a patient checks in
// When the patient clicks "Check in" on index.html, this part saves them.
app.post('/api/patients', async (req, res) => {
    const { name, dob, card, complaint, pain } = req.body;

    // 1. Check the data
    if (!name || !dob || !card || !complaint || !pain) {
        return res.status(400).json({ error: 'Please fill in every field.' });
    }
    // If pain isn't a whole number, or is below 1, or above 10, stop and tell the page.
    // (The page only offers 1-10, but the server double-checks in case someone skips the page.)
    const painLevel = Number(pain);
    if (!Number.isInteger(painLevel) || painLevel < 1 || painLevel > 10) {
        return res.status(400).json({ error: 'Pain level must be between 1 and 10.' });
    }

    try {
        // 2. Make a code that no other patient has
        // Make a code and ask the database if anyone already has it
        let code = makeCode();
        let taken = await pool.query('SELECT 1 FROM patients WHERE code = $1', [code]);
        // If it's taken, keep making new codes until we find a free one
        while (taken.rows.length > 0) {
            code = makeCode();
            taken = await pool.query('SELECT 1 FROM patients WHERE code = $1', [code]);
        }

        // 3. Save the patient (arrival_time fills itself with NOW())
        await pool.query(
            'INSERT INTO patients (code, card_number, name, date_of_birth, chief_complaint, pain_level) VALUES ($1, $2, $3, $4, $5, $6)',
            [code, card, name, dob, complaint, painLevel]
        );

        // 4. Send the code back to the page
        res.status(201).json({ name: name, code: code });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});

// POST /api/wait - a patient checks their wait with name + code
// When the patient types their name + code on wait.html and clicks the button,
// the page sends a POST request to /api/wait, and this route handles it.
app.post('/api/wait', async (req, res) => {
    const { name, code } = req.body;

    if (!name || !code) {
        return res.status(400).json({ error: 'Please enter your name and 3-letter code.' });
    }

    try {
        // Find the patient, and let PostgreSQL work out the minutes remaining:
        // estimated_wait - (minutes since arrival)
        const result = await pool.query(
            `SELECT name, chief_complaint, estimated_wait,
                    estimated_wait - FLOOR(EXTRACT(EPOCH FROM (LOCALTIMESTAMP - arrival_time)) / 60) AS remaining
             FROM patients
             WHERE LOWER(name) = LOWER($1) AND code = UPPER($2)`,
            [name.trim(), code.trim()]
        );

        // No match: wrong name or code, or the patient was already called
        // If the database found zero patients with that name + code...
        // '=== 0' means the array of rows is empty, so the patient wasn't found.
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "We couldn't find a check-in with that name and code. If you've already been called, please see the triage desk." });
        }

        const patient = result.rows[0];

        // Not triaged yet: no estimate to count down from
        // If the nurse hasn't given this patient an estimate time yet (the box is empty)...
        if (patient.estimated_wait === null) {
            return res.json({ name: patient.name, complaint: patient.chief_complaint, triaged: false });
        }

        // Triaged: send the minutes remaining (never below 0)
        res.json({
            name: patient.name,
            complaint: patient.chief_complaint,
            triaged: true,
            remaining: Math.max(0, Number(patient.remaining))
        });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});
// PUT /api/patients/:id/triage - nurse sets priority level + estimated wait
// PUT = change a patient who already exists (fill in their two empty boxes).
// When the nurse picks a level and hours for a patient on admin.html and clicks Triage, this route runs
// Which patient? The number comes from the web address (example: /api/patients/5/triage -> 5)
app.put('/api/patients/:id/triage', async (req, res) => {
    const id = Number(req.params.id);
    const priority = Number(req.body.priority);
    const hours = Number(req.body.hours);

    if (![1, 2, 3].includes(priority)) {
        return res.status(400).json({ error: 'Choose a priority level from 1 to 3.' });
    }
    if (!(hours >= 0.5 && hours <= 48)) {
        return res.status(400).json({ error: 'Enter an estimate between 0.5 and 48 hours.' });
    }

    try {
        await pool.query(
            'UPDATE patients SET priority_id = $1, estimated_wait = $2 WHERE patient_id = $3',
            [priority, Math.round(hours * 60), id]
        );
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});

//This is the bump ▲ ▼ route
// PUT /api/patients/:id/priority - bump up (-1) or down (+1), kept between 1 and 3
app.put('/api/patients/:id/priority', async (req, res) => {
    const id = Number(req.params.id);
    const change = req.body.direction === 'up' ? -1 : 1;

    try {
        await pool.query(
            'UPDATE patients SET priority_id = GREATEST(1, LEAST(3, priority_id + $1)) WHERE patient_id = $2 AND priority_id IS NOT NULL',
            [change, id]
        );
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});

// PUT /api/patients/:id/estimate - add or remove an hour (never below 30 minutes)
app.put('/api/patients/:id/estimate', async (req, res) => {
    const id = Number(req.params.id);
    const change = Number(req.body.minutes) === -60 ? -60 : 60;

    try {
        await pool.query(
            'UPDATE patients SET estimated_wait = GREATEST(30, estimated_wait + $1) WHERE patient_id = $2 AND estimated_wait IS NOT NULL',
            [change, id]
        );
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});

// DELETE /api/patients/:id - patient was seen by a provider, remove from the queue
// When the nurse clicks "Seen" next to a patient on admin.html, this route runs.
// DELETE = remove something completely.
app.delete('/api/patients/:id', async (req, res) => {
    const id = Number(req.params.id);

    try {
        await pool.query('DELETE FROM patients WHERE patient_id = $1', [id]);
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: 'Server error. Please try again.' });
        console.error('Database error', err.stack);
    }
});

// Start the server: open port 3000 and wait for requests from the browser.
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});