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

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});