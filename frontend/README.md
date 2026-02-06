# Frontend setup

## Prereqs
- Install **Node.js (LTS)**

Verify:
```bash
node -v
npm -v
````

## Install deps

Run these commands in the **frontend folder that contains `package.json`**:

```bash
npm install
```

## Run (Expo)

```bash
npx expo start
```

## Common fixes

### “npm is not recognized”

* Node isn’t installed (or terminal wasn’t restarted). Install Node LTS, then reopen terminal.

### PowerShell: “running scripts is disabled”

Run PowerShell as your user:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Then rerun `npm install`.
