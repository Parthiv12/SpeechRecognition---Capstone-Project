# SpeechMatch
## Part A: Cloning the SpeechMatch Repository and Opening it on Visual Studio Code

### Prerequisites 
- Installation of Visual Studio Code 1.115.0 (version 1.100+ and any future versions are recommended)
- Installation of GitHub Desktop (signed in with your GitHub account)
- Installation of Git (installed in your system)

### Steps
1. Open Github Desktop
2. Click File -> Clone Repository
3. Select the URL tab
4. Paste the SpeechMatch repository URL 
5. Choose a local path to save the project (e.g., C:\Users\yourName\source\repos on Windows)
6. Click Clone
7. In Github Desktop, click "Open in Visual Studio Code"
   OR manually:
   - Open VS code
   - Click File -> Open Folder
   - Select the cloned SpeechMatch folder


## Part B: 🛠️ Getting Back-end Started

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

2. Run the backend server 
```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```


## Part C: Setting up the .env files 

### Steps
On the SpeechMatch repository on VS code, there are two main folders: frontend and backend. An .env file needs to 
be created for both of them.

1. Right click the backend folder, select New File, and name it: ".env" . Press enter. Verify the file is created.
2. Right click the frontend folder, select New File, and name it: ".env" . Press enter. Verify the file is created.
3. Don't forget to save.
   
Note: Leave both files blank for now, new additions such as API keys and service URLs will outlined in Parts D - H. 


## Part D: Setting up the database

Parthiv: 
Put the information here, and make sure to guide them on what to add to the backend .env
outlined steps ideas:
1. Installing postgresql , include version numbers
2. Setting up database username and password, recommended db username, paste in .env
3. Opening PgAdmin
4. Putting in query for table creations
5. Pasting any other db related information in .env

## Part E: Setting up the frontend and Expo Go Application

Note:   
-Frontend directory terminal actions do not require the Python virtual environment (myenv) to be active.
While having it active will not affect functionality, it is not necessary. All frontend dependencies are
managed using Node.js and npm.   
-The backend server running is not required for initial expo go set up, but to have acccess to API requests,
make sure the backend server is running and the backend virtual environment is activated (Part B).  

### Frontend Set Up Steps
1. Right click on the the frontend folder on the VS code SpeechMatch Project. 
2. Select Open In Integrated Terminal to open up the PowerShell window in the frontend directory
   (or open a terminal from the root directory and navigate to the frontend directory manually).
3. Type the command:
   ```bash
   npm install
   ```
   and press enter to install all required frontend packages.
4. After step 3, if any issues arise, type the command:
   ```bash
   npx expo-doctor
   ```
   press enter and follow the prompt it gives. This is a useful tool for any frontend package or
   configuration issues.

### Expo Go Set Up Steps
1. Make sure that both your phone, and your machine that the project is open on,
   are connected to the same wifi network. Verify in device settings.
2. Open the .env file inside the frontend folder, and add the following line:
   EXPO_PUBLIC_API_URL=http://<your-local-ip>:8000
3. To find the ip, open the Command Prompt from your Windows machine and type:
   ```bash
   ipconfig
   ```
   (Note: ifconfig for Mac terminal)
5. Press Enter and look for the IPv4 Address under your active network.    
6. Replace the <your-local-ip> section with your IPv4 address and save the .env.
   Example: EXPO_PUBLIC_API_URL=http://192.168.1.130:8000
7. On your mobile device, go to the App Store/Google Play Store, and install Expo Go.    
8. In the frontend PowerShell terminal, start the expo Expo go development server:
   ```bash
   npx expo start
   ```
10. Press Enter. If it says "using development build", on the terminal, you will need to press 's'
   to switch it to "using Expo Go" mode each time you run npx expo start. 
11. Open the Expo Go app on your phone and scan the QR code on your device. (Note: This is typically
   only required the first time on each device).
12. Wait for the Expo Go app to load on your phone for the first time. If it fails to load:
    - Verify the IPv4 address in the frontend .env file
    - Ensure both devices are connected to the same network
    - Double check you used the right IPv4 address, sometimes there can be more than one of them
      on the command prompt. Try changing the IPv4 on the .env to the another one, saving, and
      resarting Expo Go again.


## Part F: Setting up NGROK


## Part G: Setting up OCR for English and Spanish 


## Part H: Setting up Azure Speech Services


## Part I: Recommended Summary Steps for Running the SpeechMatch Application 

