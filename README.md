# SpeechMatch

## Requirements
### Software Requirements
- Installation of Visual Studio Code 1.115.0 (version 1.100+ and any future versions are recommended)
- Installation of GitHub Desktop (signed in with your GitHub account)
- Installation of Git (installed in your system)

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
- Python 3.10+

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

1. Install dependencies.
```bash
pip install -r requirements.txt
```

2. Run the backend server.
```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```


## Part C: Setting up the .env files

### Steps
On the SpeechMatch repository in VS Code, there are two main folders: frontend and backend. An .env file needs to
be created for both of them.

1. Right-click the backend folder, select New File, and name it .env. Press Enter and verify the file is created.
2. Right-click the frontend folder, select New File, and name it .env. Press Enter and verify the file is created.
3. Save both files.

Note: Leave both files blank for now. New additions such as API keys and service URLs are outlined in Parts D-H.


## Part D: Setting up the database

### Goal
Install PostgreSQL, create the SpeechMatch database, run the schema from [schema.sql](schema.sql), and add backend DB configuration to [backend/.env](backend/.env).

### Prerequisites
- PostgreSQL 12+ (PostgreSQL 14+ recommended)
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
- DB name: `DB_NAME`
- DB user: `DB_USERNAME` (or your existing PostgreSQL admin user)
- DB password: `YOUR_PASSWORD`
- DB host: `HOST_NAME`
- DB port: `PORT_NAME`

### Step 3: Create the database
Open terminal and run:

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

```bash
psql -U postgres -d speechmatch_db -f schema.sql
```

This creates the full table structure, foreign keys, and indexes.

### Step 5: Verify table creation
Connect and list tables:

```bash
psql -U postgres -d speechmatch_db
```

Then run:

```sql
\dt
\q
```

You should see SpeechMatch tables such as `users`, `sessions`, `attempts`, and `reference_passages`.

### Step 6: Add DB settings to backend .env
Open [backend/.env](backend/.env) and add:

```ini
DATABASE_URL=URL_TO_DB
DB_HOST=HOST_NAME
DB_PORT=PORT_NAME
DB_NAME=DB_NAME
DB_USER=DB_USERNAME
DB_PASSWORD=YOUR_PASSWORD
```

If you used a different username, replace `postgres` in both `DATABASE_URL` and `DB_USER`.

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
4. After step 3, if any issues arise, type the command:
	```bash
	npx expo-doctor
	```
	press Enter and follow the prompts. This is a useful tool for frontend package or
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
9. Open Expo Go on your phone and scan the QR code.
10. If loading fails:
	- Verify the IPv4 address in [frontend/.env](frontend/.env).
	- Ensure both devices are on the same network.
	- If multiple IPv4 addresses appear, try the other active adapter IP.


## Part F: Setting up NGROK

ngrok gives the local SpeechMatch backend a temporary public HTTPS URL.  
For SpeechMatch, ngrok is only needed for the **Forgot Password** functionality.

This is required because the password reset email must contain a public backend URL. Without ngrok, the reset link may point to `localhost`, which only works on your own machine.

### Prerequisites

- The SpeechMatch backend is already running on port `8000`
- You have created a free ngrok account
- You have access to your ngrok auth token from the ngrok dashboard

### 1. Install ngrok

Use the official ngrok install method for your operating system.

#### Windows

Install from the Windows App Store, or download the agent from ngrok's download page.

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
3. Restart the backend

### 7. Test Forgot Password

1. Open the SpeechMatch app
2. Go to the Sign Up screen
3. Select Forgot Password
4. Enter an email address connected to a test account
5. Submit the forgot password request
6. Open the password reset email
7. Confirm that the reset link starts with the ngrok URL

Example:

```text
https://abc123.ngrok-free.app/...
```

### Notes

- ngrok is not required for normal local app testing
- ngrok is only needed for the Forgot Password flow because password reset links need a public backend URL
\section{Part G: Setting up OCR for English and Spanish}

SpeechMatch uses Tesseract OCR to extract text from uploaded images. This setup supports English (\texttt{eng}), Spanish (\texttt{spa}), and combined mode (\texttt{eng+spa}).

\subsection{Prerequisites}
Before setting up OCR, make sure:
\begin{itemize}
    \item Python dependencies for the backend are installed
    \item Tesseract OCR is installed on your machine
    \item The English and Spanish language data files are available
\end{itemize}

\subsection{1. Install Tesseract OCR}

\textbf{Windows (Recommended)}\\
Download the installer from:
\url{https://github.com/UB-Mannheim/tesseract/wiki}

\begin{enumerate}
    \item Run the installer.
    \item Make sure \textbf{Add Tesseract to PATH} is checked.
    \item Make sure the installer includes \textbf{Spanish language data}.
    \item Install Tesseract to the default directory shown below.
\end{enumerate}

\begin{verbatim}
C:\Program Files\Tesseract-OCR
\end{verbatim}

\textbf{macOS}
\begin{verbatim}
brew install tesseract
brew install tesseract-lang
\end{verbatim}

\textbf{Linux (Ubuntu)}
\begin{verbatim}
sudo apt update
sudo apt install tesseract-ocr
sudo apt install tesseract-ocr-spa
\end{verbatim}

\subsection{2. Verify Tesseract Installation}

Run the following command in a terminal:

\begin{verbatim}
tesseract --version
\end{verbatim}

If Tesseract is installed correctly, a version number should be displayed.

\subsection{3. Verify Installed OCR Languages}

Run:

\begin{verbatim}
tesseract --list-langs
\end{verbatim}

Expected output should include:

\begin{verbatim}
eng
spa
\end{verbatim}

\subsection{4. Manually Download Language Files if Needed}

If \texttt{eng} or \texttt{spa} does not appear in the installed language list, download the trained data files manually.

Spanish trained data:
\url{https://github.com/tesseract-ocr/tessdata/blob/main/spa.traineddata}

English trained data:
\url{https://github.com/tesseract-ocr/tessdata/blob/main/eng.traineddata}

\subsection{5. Place the Language Files in the Correct Folder}

If the files were downloaded manually, place them in the Tesseract \texttt{tessdata} folder.

\textbf{Windows}
\begin{verbatim}
C:\Program Files\Tesseract-OCR\tessdata\
\end{verbatim}

\textbf{Common macOS/Linux locations}
\begin{verbatim}
/usr/local/Cellar/tesseract/.../tessdata/
/usr/share/tesseract-ocr/4.00/tessdata/
\end{verbatim}

\subsection{6. Set \texttt{TESSDATA\_PREFIX} if Needed}

If Tesseract cannot find the language files, set the tessdata path manually.

\textbf{Windows}
\begin{verbatim}
setx TESSDATA_PREFIX "C:\Program Files\Tesseract-OCR\tessdata"
\end{verbatim}

\textbf{macOS/Linux}
\begin{verbatim}
export TESSDATA_PREFIX=/usr/local/Cellar/tesseract/.../tessdata
\end{verbatim}

\subsection{7. Install Backend OCR Dependencies}

Inside the backend virtual environment, run:

\begin{verbatim}
pip install pytesseract opencv-python numpy python-dotenv
\end{verbatim}

\subsection{8. Test OCR Locally}

Use these commands to verify that OCR works for English, Spanish, and combined mode:

\begin{verbatim}
tesseract sample.png output -l eng
tesseract sample.png output -l spa
tesseract sample.png output -l eng+spa
\end{verbatim}

\subsection{9. OCR Environment Configuration}

Add the following OCR settings to the backend \texttt{.env} file:

\begin{verbatim}
TESSERACT_CMD=
TESSDATA_PREFIX=
OCR_DEFAULT_LANG=eng
OCR_ALLOWED_LANGS=eng,spa,eng+spa
\end{verbatim}

\textbf{Windows example}

\begin{verbatim}
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
TESSDATA_PREFIX=C:\Program Files\Tesseract-OCR\tessdata
OCR_DEFAULT_LANG=eng
OCR_ALLOWED_LANGS=eng,spa,eng+spa
\end{verbatim}

\subsection{10. Common Issues}

\begin{itemize}
    \item \textbf{Tesseract is not recognized as a command} \\
    Tesseract was not added to PATH during installation. Reinstall it or add it manually.

    \item \textbf{Error opening data file \texttt{spa.traineddata}} \\
    The Spanish language file is missing or placed in the wrong folder.

    \item \textbf{English works but Spanish does not} \\
    Run \texttt{tesseract --list-langs} and confirm that \texttt{spa} is listed.

    \item \textbf{Backend cannot locate Tesseract} \\
    Set \texttt{TESSERACT\_CMD} explicitly in the backend \texttt{.env} file.

    \item \textbf{Backend cannot locate tessdata} \\
    Set \texttt{TESSDATA\_PREFIX} explicitly in the backend \texttt{.env} file.
\end{itemize}

\subsection{11. Final Verification}

Run the following commands one last time:

\begin{verbatim}
tesseract --list-langs
tesseract sample.png output -l eng
tesseract sample.png output -l spa
\end{verbatim}

If both English and Spanish OCR run successfully, then OCR is fully configured for SpeechMatch.


## Part H: Setting up Azure Speech Services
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
12. If it worked, if you start from step 1-4, and check role assignments from the IAM section, all selected members should be there.

## Part I: Recommended Summary Steps for Running the SpeechMatch Application
