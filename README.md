# SpeechMatch

## 🛠️ Getting Back-end Started

### Prerequisites

- pip
- Python 3.10 +

### Create a Virtual Environment 
### MacOS/Linux

```bash
# Create virtual environment
python3 -m venv myenv

# Activate
source myenv/bin/activate

# Deactivate when done
deactivate
```

### Windows

```bash
# Create virtual environment
python -m venv myenv

# Activate (Command Prompt)
myenv\Scripts\activate.bat

# Activate (PowerShell)
myenv\Scripts\Activate.ps1

# Deactivate when done
deactivate
```

### Installation

1. Install dependencies
```bash
pip install -r requirements.txt
```

2. Run server (from the root directory)
```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

## 🗄️ Database Setup

### Database Overview

SpeechMatch uses a **PostgreSQL** relational database to store:
- **User data** - Authentication, profiles
- **Speech sessions** - Practice sessions and their metadata
- **Audio attempts** - User speech recordings and analysis
- **Speech analysis** - Phoneme alignment, GOP scores, pronunciation errors
- **Scoring results** - Detailed pronunciation evaluation and feedback
- **Reference materials** - Passage audio and linguistic models for different languages

### Prerequisites

- **PostgreSQL 12+** installed and running
- **psql** (PostgreSQL command-line client) or a PostgreSQL GUI tool (pgAdmin, DBeaver, etc.)
- Database connection credentials (host, port, username, password)

**Install PostgreSQL:**

**MacOS** (using Homebrew):
```bash
brew install postgresql
brew services start postgresql
```

**Windows** (using installer):
1. Download from https://www.postgresql.org/download/windows/
2. Run installer and follow setup instructions
3. Note the superuser password during installation

**Linux** (Ubuntu/Debian):
```bash
sudo apt-get update
sudo apt-get install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### Database Installation

#### Step 1: Create the SpeechMatch Database

1. Open a terminal and connect to PostgreSQL:

**MacOS/Linux:**
```bash
psql -U postgres
```

**Windows:**
```bash
psql -U postgres
```

*You will be prompted for the PostgreSQL password you set during installation.*

*Note: If you used a different username during PostgreSQL setup (not `postgres`), use that instead.*

2. Once connected, create the database:
```sql
CREATE DATABASE speechmatch_db;
```

3. Exit psql by typing:
```sql
\q
```

#### Step 2: Load the Database Schema

The `schema.sql` file is in the SpeechMatch root directory. Choose your method:

**Option A: Using psql (Recommended - Fastest)**

Run this command from the SpeechMatch root directory:

```bash
psql -U postgres -d speechmatch_db -f schema.sql
```

*You will be prompted for the PostgreSQL password.*

**Option B: Using a GUI Tool (pgAdmin / DBeaver)**

1. Open pgAdmin or DBeaver
2. Connect to PostgreSQL with your credentials
3. Select the `speechmatch_db` database
4. Open the Query Editor
5. Use "Execute Script" or "Open File" to run `schema.sql` from the root directory
6. Execute the script

#### Step 3: Verify Installation

Connect to the database and verify all tables were created:

```bash
psql -U postgres -d speechmatch_db
```

Inside psql, list all tables:
```sql
\dt
```

You should see 28 tables including `users`, `sessions`, `attempts`, `reference_passages`, etc.

Then exit:
```sql
\q
```

---

### Database Schema Overview

#### **User Management**
- `users` - User accounts, credentials, and profile information

#### **Sessions & Attempts**
- `sessions` - Speech practice sessions created by users
- `attempts` - Individual speech attempts within a session
- `upload_jobs` - Async job tracking for audio uploads and processing

#### **Reference Audio & Linguistic Analysis**
- `reference_passages` - Speech passages available for practice (English, Spanish)
- `reference_audio` - Audio files for reference passages
- `reference_alignment` - Phoneme sequence timing for reference audio
- `reference_phonemes` - Individual phoneme data with timestamps
- `reference_gop` - Goodness of Pronunciation (GOP) scores for reference
- `english_passage` - Language-specific config for English passages
- `spanish_passage` - Language-specific config for Spanish passages

#### **User Attempt Analysis**
- `attempt_alignment` - Phoneme alignment for user's spoken attempt
- `attempt_phonemes` - Individual phoneme data from user's attempt
- `attempt_gop` - GOP scores calculated for user's attempt
- `attempt_errors` - Pronunciation errors detected in attempt

#### **Scoring & Evaluation**
- `final_scoring` - Overall pronunciation scores and word-by-word analysis (Kaldi-based)
- `final_scoring_words` - Detailed per-word results from Kaldi scoring
- `final_scoring_azure` - Overall pronunciation scores using Azure Speech API
- `final_scoring_words_2` - Detailed per-word results from Azure scoring
- `evaluation_jobs` - Async job tracking for scoring operations

#### **Error Tracking**
- `error_types` - Predefined error categories (substitution, deletion, insertion, etc.)

#### **Reference Azure Analysis**
- `reference_azure` - Azure Speech API results for reference passages

---

### Key Tables Description

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| **users** | User authentication & profiles | id, email, pass, first_name, last_name, is_verified |
| **sessions** | Speech practice sessions | id, user_id, score, start_time, end_time, language_code |
| **attempts** | Individual speech recordings | id, session_id, user_id, score, user_audio_path, attempt_number |
| **reference_passages** | Available passages to practice | id, passage_text, language, title, difficulty |
| **attempt_alignment** | Phoneme timing from user's speech | id, attempt_id, phoneme_sequence, alignment_timestamps |
| **reference_alignment** | Phoneme timing from reference audio | id, reference_passage_id, phoneme_sequence, alignment_timestamps |
| **attempt_gop** | Goodness of Pronunciation scores | id, attempt_id, gop_scores_jsonb, feature_matrix_jsonb |
| **final_scoring** | Complete pronunciation evaluation | id, attempt_id, overall_accuracy, correct_words, mispronounced_words |
| **attempt_errors** | Detected pronunciation errors | id, attempt_id, error_type_id, phoneme_index, timestamp_seconds |
| **error_types** | Error categories | id, code, error_name |

---

### Troubleshooting

#### "psql: command not found"
- PostgreSQL is not installed or not in your system PATH
- **Solution:** Install PostgreSQL, or add it to your PATH environment variable

#### "FATAL: role 'postgres' does not exist"
- The default postgres user wasn't created during installation, or you used a different username
- **Solution:** Reinstall PostgreSQL, ensure the superuser account is created, or use your custom username instead of `postgres` in all commands

#### "FATAL: password authentication failed"
- Wrong password entered for the PostgreSQL user
- **Solution:** Verify the password you set during PostgreSQL installation. If forgotten, you may need to reset it or reinstall PostgreSQL

#### "FATAL: database 'speechmatch_db' does not exist"
- The database hasn't been created yet
- **Solution:** Follow **Step 1** above to create the database first

#### "ERROR: relation 'table_name' already exists"
- Tables already exist in the database
- **Solution:** Drop all tables first with `DROP SCHEMA public CASCADE; CREATE SCHEMA public;` then re-run the script

#### "ERROR: permission denied for schema public"
- User lacks permissions to create objects
- **Solution:** Run as a superuser or grant necessary privileges to your user account

#### "connection refused" or "could not connect to server"
- PostgreSQL service is not running
- **Solution:** Ensure PostgreSQL is started:
  - **MacOS:** `brew services start postgresql`
  - **Windows:** Open Services and start PostgreSQL Service
  - **Linux:** `sudo systemctl start postgresql`

#### "SQLSTATE[08006]: Connection refused"
- Backend cannot connect to the database
- **Solution:** Verify connection credentials in `backend/.env` or database config file match your PostgreSQL setup

---

### Connection Configuration

Create a `.env` file in the `backend/` directory with your database credentials:

```ini
# backend/.env
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/speechmatch_db

# Or use individual settings:
DB_HOST=localhost
DB_PORT=5432
DB_NAME=speechmatch_db
DB_USER=postgres
DB_PASSWORD=your_password
```

**Important:**
- Replace `postgres` with your PostgreSQL username if you used a different one during installation
- Replace `your_password` with the password you set during PostgreSQL setup
- Ensure `.env` is in the `backend/` folder (same level as `main.py`)
- Never commit `.env` to version control (it's typically in `.gitignore`)
