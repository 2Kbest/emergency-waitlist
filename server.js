// server.js - Hospital Triage web server
const express = require('express');
const { Pool } = require('pg');

const app = express();
const port = 3000;

// Read JSON sent by the pages (needed for check-in, triage, and login)
app.use(express.json());

// Serve the pages in the public folder (index.html, admin.html, ...)
app.use(express.static('public'));

// Connection settings for PostgreSQL (same as Lab 12)
const pool = new Pool({
    host: "127.0.0.1",
    port: "5432",
    user: "postgres",
    password: process.env.DB_PASSWORD,
    database: "emergency_waitlist"
});

// GET /api/patients - the full queue for the Admin page
// Not triaged yet first, then by priority level, then by arrival time
app.get('/api/patients', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM patients ORDER BY priority_id ASC NULLS FIRST, arrival_time ASC'
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).send('Server error');
        console.error('Database error', err.stack);
    }
});

// Make a random 3-letter code, like "KQZ"
function makeCode() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let code = '';
    for (let i = 0; i < 3; i++) {
        code += letters[Math.floor(Math.random() * letters.length)];
    }
    return code;
}

// POST /api/patients - a patient checks in
app.post('/api/patients', async (req, res) => {
    const { name, dob, card, complaint, pain } = req.body;

    // 1. Check the data
    if (!name || !dob || !card || !complaint || !pain) {
        return res.status(400).json({ error: 'Please fill in every field.' });
    }
    const painLevel = Number(pain);
    if (!Number.isInteger(painLevel) || painLevel < 1 || painLevel > 10) {
        return res.status(400).json({ error: 'Pain level must be between 1 and 10.' });
    }

    try {
        // 2. Make a code that no other patient has
        let code = makeCode();
        let taken = await pool.query('SELECT 1 FROM patients WHERE code = $1', [code]);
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
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "We couldn't find a check-in with that name and code. If you've already been called, please see the triage desk." });
        }

        const patient = result.rows[0];

        // Not triaged yet: no estimate to count down from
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

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});