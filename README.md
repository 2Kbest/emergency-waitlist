# Hospital Triage App

An emergency room triage application that helps staff and patients understand wait times. Patients check themselves in and can check how much time remains before they see a healthcare provider. The triage nurse (administrator) sets each patient's priority level and estimated wait, and manages the queue.

**Built with:** HTML, CSS, JavaScript (client), Node.js, Express, and PostgreSQL.

## How It Works

1. A **patient** checks in with their name, date of birth, health card number, chief complaint, and pain level. The app saves their arrival time and gives them a **3-letter code**.
2. The **triage nurse** sees the new check-in and sets a **priority level** (1 is the most urgent) and an **estimated wait** in hours.
3. The patient logs in with their **name and code** to see the **time remaining** before they see a healthcare provider: the estimated wait minus the time they have already waited.

The queue is sorted by **priority level first**, then by **arrival time**, so the longest-waiting patient goes first within the same level.

## Project Structure

```
emergency-waitlist/
├── server.js          Express server and API routes
├── package.json       Project details and packages (express, pg)
├── .gitignore         Keeps node_modules out of Git
└── public/
    ├── index.html     Patient check-in page
    ├── checkin.js
    ├── wait.html      Patient "check my wait" page
    ├── wait.js
    ├── admin.html     Triage nurse page
    ├── admin.js
    └── styles.css     Design system (fonts, colours, components)
```

---

## Developer Guide: Set Up and Run Locally

### 1. Install the tools
- [Node.js](https://nodejs.org/) (includes npm)
- [PostgreSQL](https://www.postgresql.org/download/) with pgAdmin 4. Remember the password you choose for the `postgres` user.

### 2. Get the code
```
git clone https://github.com/2Kbest/emergency-waitlist.git
cd emergency-waitlist
npm install
```

### 3. Create the database
In pgAdmin, right-click **Databases** → **Create** → **Database…** and name it `emergency_waitlist`.

### 4. Create the tables
Right-click `emergency_waitlist` → **Query Tool**, then run:

```sql
CREATE TABLE PRIORITIES (
    priority_id SERIAL PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    approximate_time INT NOT NULL
);

CREATE TABLE ROOMS (
    room_id SERIAL PRIMARY KEY,
    doctor_assigned VARCHAR(255) NOT NULL,
    status BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE PATIENTS (
    patient_id SERIAL PRIMARY KEY,
    code VARCHAR(3) UNIQUE NOT NULL,
    card_number VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    date_of_birth DATE NOT NULL,
    chief_complaint VARCHAR(255) NOT NULL,
    pain_level INT NOT NULL CHECK (pain_level BETWEEN 1 AND 10),
    arrival_time TIMESTAMP NOT NULL DEFAULT NOW(),
    estimated_wait INT,
    priority_id INT,
    room_id INT,
    FOREIGN KEY (priority_id) REFERENCES PRIORITIES(priority_id),
    FOREIGN KEY (room_id) REFERENCES ROOMS(room_id)
);

INSERT INTO PRIORITIES (description, approximate_time) VALUES
('High', 15), ('Medium', 30), ('Low', 45);

INSERT INTO ROOMS (doctor_assigned, status) VALUES
('Dr. Smith', FALSE), ('Dr. Jones', TRUE), ('Dr. Brown', FALSE);
```

PRIORITIES must contain levels 1, 2, and 3, because the app uses them as the priority levels.

### 5. Set the database password
The password is read from an environment variable, so it is never stored in the code.

**Windows (PowerShell):**
```
$env:DB_PASSWORD='YourPostgresPassword'
```
**macOS / Linux:**
```
export DB_PASSWORD='YourPostgresPassword'
```
Run this in the same terminal you start the server from.

### 6. Start the server
```
node server.js
```
You should see `Server running on port 3000`.

### 7. Open the app
| Page | Address |
|---|---|
| Patient check-in | http://localhost:3000 |
| Patient: check my wait | http://localhost:3000/wait.html |
| Triage nurse (admin) | http://localhost:3000/admin.html |

The server connects to PostgreSQL at `127.0.0.1`, port `5432`, as user `postgres`. These settings are in `server.js`.

---

## User Guide: Patient

### Check in
1. Open http://localhost:3000.
2. Enter your **full name**, **date of birth**, and **health card number**.
3. Choose your **chief complaint** from the list (it's grouped by body area, so pick the closest match).
4. Tap your **pain level** from 1 (mild) to 10 (worst). The selected button gets a blue outline.
5. Select **Submit check-in**.
6. You'll see your **3-letter code**. Keep it, because you need it to check your wait.

If something is missing, a red message tells you what to fill in.

### Check my wait
1. Open http://localhost:3000/wait.html (or select **Check my wait** after checking in).
2. Enter your **full name** and your **3-letter code**, then select **Check my wait**.
3. You'll see one of these:

| You see | Meaning |
|---|---|
| `--:--` Waiting for triage | A nurse hasn't reviewed your check-in yet. Check back in a few minutes. |
| `07:50` Time remaining | About 7 hours and 50 minutes until you see a healthcare provider (hours : minutes). |
| `00:00` You should be called soon | Your estimated time has passed. Please check with the triage desk. |
| "We couldn't find a check-in…" | The name or code doesn't match, or you've already been called. |

The time remaining is the nurse's estimate minus the time you've already waited, so it goes down each time you check. It can change if the nurse updates your estimate or priority.

---

## User Guide: Triage Nurse (Admin)

Open http://localhost:3000/admin.html. The page has two tables.

### Waiting for triage
New check-ins appear here, with their age, chief complaint, code, pain level, and arrival time.

To triage a patient:
1. Choose a **level**: 1 (most urgent), 2, or 3.
2. Enter the **estimated wait in hours** (for example, `12` or `1.5`).
3. Select **Save**. The patient moves into the Queue.

Base the level on the patient's severity, not only their complaint. For example, a child and a healthy adult with the same broken arm can have different levels.

### Queue
Triaged patients appear in order: **level 1 first**, then by **arrival time**.

| Button | What it does |
|---|---|
| **▲** | Bump the patient up one level (more urgent) |
| **▼** | Bump the patient down one level (less urgent) |
| **+1h / −1h** | Add or remove an hour from the estimated wait (never below 30 minutes) |
| **Seen** | The patient has seen a provider. Removes them from the queue |
| **Refresh** | Reload the list, for example after new check-ins |

**Remaining** shows the time left as hours : minutes. **Due now** (in red) means the estimate has passed.

---

## API Routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/patients` | Full list for the admin page, in queue order, with age and minutes remaining |
| POST | `/api/patients` | Patient check-in; returns the 3-letter code |
| POST | `/api/wait` | Patient checks their wait with name + code |
| PUT | `/api/patients/:id/triage` | Set the priority level and estimated wait |
| PUT | `/api/patients/:id/priority` | Bump a patient up or down one level |
| PUT | `/api/patients/:id/estimate` | Add or remove one hour from the estimate |
| DELETE | `/api/patients/:id` | Remove a patient who has been seen |

All database queries use placeholders (`$1`, `$2`, …) to prevent SQL injection.

---

## Notes and Future Improvements

- **Patient sign-in** uses name + a unique 3-letter code generated by the app.
- **Staff login:** the admin page has no login in this version. A real deployment would need staff accounts so only triage nurses can open it.
- **Patient records:** symptom history and medications were left out to keep the app focused on wait times and to avoid storing sensitive health information it doesn't need.
- **Automatic refresh:** the admin page could refresh on its own as new patients check in.