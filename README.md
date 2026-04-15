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
