# SpeechMatch

## Requirements
### Software Requirements
- Installation of Visual Studio Code 1.115.0 (version 1.100+ and any future versions are recommended)
- Installation of GitHub Desktop (signed in with your GitHub account)
- Installation of Git (installed in your system)
- Installation of PostgreSQL version 17 or higher (version 18.3 recommended)

### Hardware Requirements
#### Mobile Device
- IOS 15.1 +
- Android 7.0 (API level 24 +)

- CPU: Multi-core processor (Apple A12 Bionic or newer for iOS; Snapdragon 730 or equivalent for Android)
- RAM: Minimum 4 GB
- Free Storage: At least 500 MB available
- Microphone: Functional built-in microphone

#### Computer/Laptop
- CPU: Multi-core processor (Intel i3 / Ryzen 3 or equivalent minimum)
- RAM: Minimum 8 GB
- Free Storage: At least 2 GB available
- Operating System: Windows 10+, MacOS, or Linux

## Part A: Cloning the SpeechMatch Repository and Opening it on Visual Studio Code

### Steps
1. Open GitHub Desktop.
2. Click File -> Clone Repository.
3. Select the URL tab.
4. Paste the SpeechMatch repository URL.
5. Choose a local path to save the project (for example, C:\Users\yourName\source\repos on Windows).
6. Click Clone.
7. In GitHub Desktop, click Open in Visual Studio Code.
	OR manually:
	- Open VS Code.
	- Click File -> Open Folder.
	- Select the cloned SpeechMatch folder.


## Part B: Getting Back-end Started

### Prerequisites

- pip
- Python 3.10+ installed and in PATH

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
On VS code, open an integrated terminal (PowerShell) in the root SpeechMatch project folder, and type:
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
 
1. Install dependencies.
   On VS code, on the SpeechMatch root directory PowerShell terminal, make sure myenv is activated (myenv\Scripts\Activate.ps1), then run:
```bash
pip install -r requirements.txt
```
2. Run to confirm successful installation:
```bash
pip list
```
The list will match those in requirements.txt. 
   
## Part C: Setting up the .env files

### Steps
On the SpeechMatch repository in VS Code, there are two main folders: frontend and backend. An .env file needs to
be created for both of them:

1. Right-click the backend folder, select New File, and name it .env. Press Enter and verify the file is created.
2. Right-click the frontend folder, select New File, and name it .env. Press Enter and verify the file is created.
3. Save both files.
4. Go back to the backend .env file, and add the SpeechMatch email and password (supplemented separate from this README due to security reasons).  
The format should be:  
```bash
MAIL_USER='SpeechMatch_Email'
MAIL_PASS='SpeechMatch_Email_Pass'
```
5. Save the file.  

Note: Leave both files as is for now even though the frontend .env is blank. New additions such as API keys and service URLs are outlined in Parts D-H.


## Part D: Setting up the database and Running the Backend for the First Time

### Goal
Install PostgreSQL, create the SpeechMatch database, run the schema from [schema.sql](schema.sql), and add backend DB configuration to [backend/.env](backend/.env).

### Prerequisites
- PostgreSQL 17+ (PostgreSQL 18.3 recommended)
- pgAdmin 4 (optional but recommended for GUI workflow)
- The project opened at the SpeechMatch root (same folder where [schema.sql](schema.sql) is located)

### Step 1: Install PostgreSQL
1. Install PostgreSQL from https://www.postgresql.org/download/
2. During installation, make sure:
	- `psql` command-line tools are installed.
	- You remember the username and password you set.
	- Default port is `5432` (recommended).
3. Optional: install pgAdmin 4 if you want a GUI.

### Step 2: Choose DB credentials (recommended values)
Use these values unless your machine already has a standard setup:
- DB name: desired_db_name (ex.speechmatch_db)
- DB user: your_PostgreSQL_username (your existing PostgreSQL admin username, default is usually postgres)
- DB password: your_postgres_password (your existing PostgreSQL admin password)
- DB host: localhost
- DB port: 5432

### Step 3: Create the database
Open any terminal (example: VS Code SpeechMatch root directory terminal) and run:

```bash
psql -U postgres
```

If you use a different PostgreSQL username, replace `postgres` with that username.

Inside the `psql` prompt:

```sql
CREATE DATABASE speechmatch_db;
\q
```

### Step 4: Run schema.sql to create all tables
From the SpeechMatch root directory (same folder as [schema.sql](schema.sql)):
If you use a different PostgreSQL username, replace `postgres` with that username.
```bash
psql -U postgres -d speechmatch_db -f schema.sql
```

This creates the full table structure, foreign keys, and indexes.

### Step 5: Verify table creation
Connect and list tables:
If you use a different PostgreSQL username, replace `postgres` with that username.
```bash
psql -U postgres -d speechmatch_db
```

Then run:

```sql
psql -U postgres -d speechmatch_db
\dt
\q
```

You should see SpeechMatch tables such as `users`, `sessions`, `attempts`, and `reference_passages`.

### Step 6: Add DB settings and refresh token settings to backend .env
Open [backend/.env](backend/.env) and add:

```bash
DB_HOST=localhost
DB_PORT=5432
DB_NAME=speechmatch_db
DB_USER=your_PostgreSQL_username (your existing PostgreSQL admin username, default is usually postgres)
DB_password=your_postgres_password (your existing PostgreSQL admin password)
```
and 

```bash
SECRET_KEY=your_secret_key
REFRESH_SECRET_KEY=your_refresh_secret_key
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
```
Note:   
SECRET_KEY: a long random string used to sign access tokens (ex. hd67a6fhkmgh383462ad887fd9ssssa99aa9)  
REFRESH_SECRET_KEY: a long random string used to sign refresh tokens  

### Step 7: Common issues and fixes
- `psql: command not found`
  - PostgreSQL tools are not installed or not added to PATH.
- `FATAL: role "postgres" does not exist`
  - Use the PostgreSQL username you created during installation.
- `FATAL: password authentication failed`
  - Re-enter the correct password used at PostgreSQL install time.
- `FATAL: database "speechmatch_db" does not exist`
  - Run Step 3 again to create the database first.
- `ERROR: relation ... already exists`
  - Schema was already applied; either keep as is or reset DB before re-running.

### Step 8: Running the backend
1. Close any old terminals and open a fresh terminal in the root directory of the VS code SpeechMatch project.
2. If your virtual environment is not activated, (myenv), activate it (in the root terminal):
```bash
myenv\Scripts\Activate.ps1
```
3. Run command to activate the backend (root terminal):
```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```
Note: Save this command. It should be ran everytime the application is being used.

## Part E: Setting up the frontend and Expo Go Application

Note:
- Frontend directory terminal actions do not require the Python virtual environment (myenv) to be active.
  While having it active will not affect functionality, it is not necessary. All frontend dependencies are
  managed using Node.js and npm.
- The backend server running is not required for initial Expo Go setup, but to access API requests,
  make sure the backend server is running and the backend virtual environment is activated (Part B).

### Frontend Setup Steps
1. Right-click the frontend folder in the VS Code SpeechMatch project.
2. Select Open in Integrated Terminal to open PowerShell in the frontend directory
	(or open a terminal from the root directory and navigate to frontend manually).
3. Type the command:
	```bash
	npm install
	```
	and press Enter to install all required frontend packages.
4. OPTIONAL: Fix Vulnerabilities (with caution)
   If npm install results in vulnerabilities mentioned on the terminal, you can choose to run this command
   but it could update package versions and introduce breaking changes. Only run this if you're confident.
   ```bash
   npm audit fix
   ```
5. OPTIONAL: If any issues ever occur using npm install or npm audit fix, run this:
	```bash
	npx expo-doctor
	```
	press Enter and follow the prompts. This is a useful diagnostic tool for frontend package or
	configuration issues.

### Expo Go Setup Steps
1. Make sure both your phone and your machine are connected to the same Wi-Fi network.
2. Open [frontend/.env](frontend/.env) and add:
	`EXPO_PUBLIC_API_URL=http://<your-local-ip>:8000`
3. To find your IP, open Command Prompt on Windows and run:
	```bash
	ipconfig
	```
	(Use `ifconfig` on Mac terminal.)
4. Look for the IPv4 Address under your active network.
5. Replace `<your-local-ip>` in [frontend/.env](frontend/.env) with your IPv4 address and save.
	Example:
	`EXPO_PUBLIC_API_URL=http://192.168.1.130:8000`
6. On your mobile device, install Expo Go from the App Store/Google Play Store.
7. In the frontend terminal, start the Expo development server:
	```bash
	npx expo start
	```
8. If terminal says "using development build", press `s` to switch to "using Expo Go" mode.
9. Open the camera on your phone and scan the QR code. Click the link to be navigated to the expo go app. If it asks
   how would you like to open the app, press expo go, not development build. Wait for it to load.
11. If loading fails:
	- Verify the IPv4 address in [frontend/.env](frontend/.env).
	- Ensure both devices are on the same network.
	- If multiple IPv4 addresses appear, try the other active adapter IP.

## Part F: Setting up NGROK

ngrok gives the local SpeechMatch backend a temporary public HTTPS URL.  
For SpeechMatch, ngrok is only needed for the **Forgot Password** functionality.

This is required because the password reset email must contain a public backend URL. Without ngrok, the reset link may point to `localhost`, which only works on your own machine.

### Prerequisites

- The SpeechMatch backend is already running on port `8000`
- You have created a free ngrok account (https://dashboard.ngrok.com/signup)
- You have access to your ngrok auth token from the ngrok dashboard (sign in and see lefthand side panel "Your Authtoken")

### 1. Install ngrok

Use the official ngrok install method for your operating system.

#### Windows

Install from the Microsoft App Store, or download the agent from ngrok's download page.

After installation, open PowerShell and verify:

```bash
ngrok help
```

#### macOS

```bash
brew install ngrok
ngrok help
```

### 2. Connect ngrok to your account

In any terminal, run:

```bash
ngrok config add-authtoken YOUR_NGROK_AUTHTOKEN
```

Replace `YOUR_NGROK_AUTHTOKEN` with the token from your ngrok dashboard.

### 3. Start the SpeechMatch backend

From the project root, make sure the backend is running:

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

### 4. Start an ngrok tunnel to the backend

In a new terminal window, run:

```bash
ngrok http 8000
```

ngrok will generate a public forwarding URL similar to:

```text
https://abc123.ngrok-free.app
```

Copy the `https` URL.

### 5. Update the backend `.env`

Open `backend/.env` and set:

```env
PUBLIC_BACKEND_URL=https://your-ngrok-url
```

Example:

```env
PUBLIC_BACKEND_URL=https://abc123.ngrok-free.app
```

This is required so SpeechMatch can generate a public password reset link in the forgot password email.

### 6. Restart everything

After updating the backend `.env` file:

1. Stop the backend server
3. Restart the backend in the root terminal (uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload)
4. Open a seperate terminal in the frontend directory and run expo go (npx expo start  Note: press s after to switch to expo go if its in expo dev mode)


Note for steps 7 + 8: Whenever email verification or forgot password functions are in use, ngrok needs to also be running in a seperate terminal (ngrok http 8000)

### 7. Test email verification
1. Open the SpeechMatch app.
2. Go to the Sign Up screen.
3. Sign up with an account, then check the respective email to verify.
4. The first time the email is verified you will be brought to another page by ngrok and will have to click visit website to verify the email.
5. If it works, you should also be able to log in with the now verified account.

### 8. Test Forgot Password
1. Open the SpeechMatch app.
2. Select Forgot Password.
3. Enter the verified email address connected to a test account.
4. Submit the forgot password request.
5. Open the password reset email.
6. Confirm that the reset link starts with the ngrok URL.

Example:

```text
https://abc123.ngrok-free.app/...
```

### Notes

- ngrok is not required for normal local app testing
- ngrok is only needed for the Forgot Password flow because password reset links need a public backend URL

## Part G: Setting up OCR for English and Spanish
SpeechMatch uses Tesseract OCR to extract text from uploaded images. This setup supports:
- English (`eng`)
- Spanish (`spa`)
- Combined mode (`eng+spa`)
---

## Prerequisites

Before setting up OCR, make sure:
- Python backend dependencies are installed
- Tesseract OCR is installed
- English and Spanish language data files are available

---

## 1. Install Tesseract OCR

### Windows (Recommended)
Download the latest installer (v5.5.0):
https://github.com/UB-Mannheim/tesseract/wiki

Steps:
1. Run installer
2. Select English as the language
3. Select I Agree to the terms and conditions
4. Select install for anyone on this computer
5. If add to PATH is shown, check it. If not, do steps 9-13. In both cases continue at step 14 (Step 14 is important).
6. On the choose components screen with all the check boxes, click the '+' sign
   next to additional language data. Scroll down to Spanish and check the box.
7. Include **Spanish language data**
8. Install to:

```
C:\Program Files\Tesseract-OCR
```
8. Finish the istaller steps by going next and hitting install.
9. To add tesseract to PATH, press the windows key and search environment variables.
10. Click edit system environment variables.
11. Under system veriables, find: Path. Click edit.
12. Click new, and paste the installed directory: C:\Program Files\Tesseract-OCR
13. Click ok on all environment variable windows.
14. Restart all terminals and restart VS Code (IMPORTANT).
15. Open VS code again, open any terminal and run commands to verify installation:
```bash
tesseract --version
```
you should see information about tesseract. If not, you haven't restarted VS code or need to set tesseract to PATH.
16. If step 15 works, confirm tesseract languages:
```bash
tesseract --list-langs
```
you should see eng and spa. Ignore osd if that appears as well.

Note: OCR for both English and Spanish should work after this point, for both languages. The camera option isn't so accurate,
but downloading an image of text and using that is a lot more accurate. Passage text may have to be adjusted for small errors.

-For testing, common issues, or more information on OCR, see below sections. A .env tesseract configuration is not necessary. 

## 2. Download Language Files (if missing)

If `eng` or `spa` is missing:

Spanish:
https://github.com/tesseract-ocr/tessdata/blob/main/spa.traineddata

English:
https://github.com/tesseract-ocr/tessdata/blob/main/eng.traineddata

---

## 3. Place Language Files

### Windows
```
C:\Program Files\Tesseract-OCR\tessdata\
```

### macOS/Linux
```
/usr/local/Cellar/tesseract/.../tessdata/
/usr/share/tesseract-ocr/4.00/tessdata/
```

---

## 4. (Optional) Configure Tesseract Paths

In most cases, you **DO NOT need this step**.

Your backend already:
- auto-detects `tesseract.exe` using PATH
- falls back to common install locations
- reads `.env` if provided

### When should this be used?
Only if:
- backend logs show Tesseract not found
- or languages fail to load

### Recommended -> Option A — Set in `.env` 

```
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
TESSDATA_PREFIX=C:\Program Files\Tesseract-OCR\tessdata
```

### Option B — Temporary system variable

#### Windows (PowerShell)
```
setx TESSDATA_PREFIX "C:\Program Files\Tesseract-OCR\tessdata"
```

#### macOS/Linux
```
export TESSDATA_PREFIX=/usr/local/Cellar/tesseract/.../tessdata
```
Use this only if auto-detection fails.
---

## 7. Install Backend Dependencies

Run inside your backend environment(VENV):

```
pip install pytesseract opencv-python numpy python-dotenv
```

---

## 8. Test OCR

Run from **any directory that contains an image**:

```
tesseract sample.png output -l eng
tesseract sample.png output -l spa
tesseract sample.png output -l eng+spa
```

---

## 9. Backend Environment Configuration

Add to `.env`:

```
TESSERACT_CMD=
TESSDATA_PREFIX=
OCR_DEFAULT_LANG=eng
OCR_ALLOWED_LANGS=eng,spa,eng+spa
```

### Windows Example
```
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
TESSDATA_PREFIX=C:\Program Files\Tesseract-OCR\tessdata
OCR_DEFAULT_LANG=eng
OCR_ALLOWED_LANGS=eng,spa,eng+spa
```

---

## 10. Where OCR Gets Triggered (Backend Logs)

OCR runs when hitting:

```
POST /ocr
POST /ocr/{lang}
```

### Example Logs

```
OCR requested: lang=eng filename=image.png bytes=123456
OCR success: route=/ocr lang=eng filename=image.png text_len=248 duration_ms=93.4
```

Failures:
```
OCR rejected: unsupported lang=fra filename=image.png allowed=eng,eng+spa,spa
OCR failed: lang=spa filename=image.png duration_ms=101.2
```

---

## 11. Common Issues

- **tesseract not recognized**
  - Tesseract was not added to PATH during installation.

  ### Fix (Windows)
  1. Open **Start Menu → search "Environment Variables"**
  2. Click **Edit the system environment variables**
  3. Click **Environment Variables**
  4. Under **System variables**, find and select `Path`, then click **Edit**
  5. Click **New** and add:
     ```
     C:\Program Files\Tesseract-OCR
     ```
  6. Click OK on all windows
  7. Restart your terminal (Command Prompt / PowerShell)

- **missing spa.traineddata**
  - File is not in the `tessdata` folder:
    ```
    C:\Program Files\Tesseract-OCR\tessdata\
    ```

- **English works, Spanish doesn't**
  - Run:
    ```
    tesseract --list-langs
    ```

- **backend cannot find Tesseract**
  - Set in `.env`:
    ```
    TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
    ```

- **backend cannot find tessdata**
  - Set in `.env`:
    ```
    TESSDATA_PREFIX=C:\Program Files\Tesseract-OCR\tessdata
    ```

## 12. Final Verification

```
tesseract --list-langs
tesseract sample.png output -l eng
tesseract sample.png output -l spa
```

If both work → OCR is fully configured.
---
## Part H: Setting up FFmpeg - Audio Preprocessing 
### Steps 
1. Go to the site: https://www.gyan.dev/ffmpeg/builds/
2. Under "Release builds," click:
   ffmpeg-release-essentials.zip
   Download it.
3. Go to your downloads folder -> right click the zip -> extract all (in the downloads folder is fine)
4. Open another tab in file explorer, and navigate to C:\
5. Right click to add a new folder in C:\ called "Tools"
6. Inside Tools, create a foolder named: "ffmpeg". Double click to enter that folder.
7. Go back to downloads in the other tab on file explorer, and double click on
   the extracted folder "ffmpeg-7.0-essentials_build". You should be navigated to the
   "bin" folder.  Note: If it says version 8.1 instead of 7.0, that works too. 
8. Right click the bin folder, click copy, then paste it into C:\Tools\ffmpeg in the other tab.
9. Final result should be C:\Tools\ffmpeg\bin\ffmpeg.exe  (and two other executables within bin)
10. To add ffmpeg to PATH, search environment variables from the windows bar.
11. Click edit the system environment variables.
12. Click environment variables. 
13. Under user variables find Path then select it and click edit.
14. Add a new one:  C:\Tools\ffmpeg\bin
15. Click ok on every window. 
16. Close all terminals, restart VS code, and then open a terminal and type
```bash
ffmpeg -version
```
If it was installed and added to PATH, you should see version information. If it does not work for any reason,
uploading a custom passage will fail and you will get an ffmpeg error.

## Part I: Setting up Azure Speech Services
### Setting up free one year Azure Student Subscription 
1. Go to https://azure.microsoft.com/en-us/free/students
2. Click on Start free.
3. Enter School email, birthday, and address.
4. After the application is complete, you will be navigated to the Azure Portal, and
   you will be able to see that you have $100 free credits a month for a whole year.
5. Sign out and sign back into the Azure portal to prevent bugs in the next step.

### Create Speech Resource and API Key
1. In the upper lefthand side of the Azure portal (after first logging in), click the hamburger menu.
2. Click the plus sign to Create a resource.
3. In the search bar, search Azure Speech.
4. The first option box that comes up should be "Speech Microsoft Azure Service". On the buttom of the box
   it says create with a drop down arrow next to it. Click it then click the speech drop down option.
5. If you slected it from the right place it should bring you to a form with fields like subscription,
   resource group, region, name, and pricing tier.
6. The "Subscription" field should be autofilled with a name like "Azure for Students". If it's not, sign out
   and sign back in, and repeat steps 1-5.
7. Under resource group, select Create New, and name it something like "speechmatch-service" or whatever you prefer.
8. Under name, name it something that makes sense like "speechmatch-azure-speech".
9. Under pricing tier, select Standard S0. This is uses your credits based off of audio hour ($1 per hour) and it
   can handle larger loads faster if the project is no longer being ran locally. It is hard to use up all the credits in one month.
10. Click Review + Create and wait for it to finish loading.
11. Click Create and wait for it to load.
12. Click go to resource, click on the resource again, and you should see they API keys.
13. Paste Key 1 into your backend .env file. Also paste the region into your file too. You should have something like:  
    AZURE_KEY=<your-key>  
	AZURE_REGION=eastus  
	Each person using the service must add it to their .env

### Grant teammates access to Azure services
1. Give other teammates the .env information you get from following the previous steps.
2. Click on the three line hamburger menu again on the uper left corner of the Azure Portal.
3. Click All resources.
4. Under the speechmatch azure speech resource (or what you decided to name it), click on Access control (IAM).
5. Under grant access to this resource, click Add role assignment.
6. It will bring you to all the roles. You will currently be under Job function roles. Select Priveledged Administrator roles.
7. Select contributor. You should see the whole row highlighted in grey.
8. Then on the top in between "Role" and "Review + assign", click Members.
9. Click select members, then on the right hand side, one by one, type the email of the person you want to add and select them
   until you add everyone you want. Leave everything else the same, and click select when you are done. 
11. Click Review + assign. Click it again.
12. If it worked, if you start from step 1-4, and check role assignments from the IAM section, all selected members should be there.'
13. Teammates should also be able to access the azure portal with their school email and use the Azure resource.


## Part J: Recommended Summary Steps for Running the SpeechMatch Application
Each time you want full access to the SpeechMatch Application:
1. Run backend:
   Open a Powershell terminal in the root directory of the SpeechMatch project and run:
   ```bash
   uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
   ```
2. Run Expo Go app:
   Open a Powershell terminal in the frontend directory of the SpeechMatch project and run:
   ```bash
   npx expo start
   ```
   You may need to press 's' right after each time to switch it to expo go mode (check the mode in the terminal).
3. NGROK for when using email verification and reset password features:
   Open any seperate terminal, example, Windows powershell, and run:
   ```bash
   ngrok http 8000
   ```
Notes:     
1. For easier access to the database and database related changes, Pg Admin 4 is available and preinstalled with PostgreSQL.
2. Expo Go also gives access to Android Mode. If you set up an Android emulator you can run it on there to test UI differences.
It's not recommended for testing audio evaluation due to bugs. 

