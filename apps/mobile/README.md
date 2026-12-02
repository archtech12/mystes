# STES Mobile (Expo / React Native)

Companion Android & iOS app for **STES 2.0 (SmartTrade Enterprise System)** by **Nurix Solutions**.

## Run Locally
```powershell
cd d:\user\SmartTrade\apps\mobile
npm install
npx expo start
```

1. On your **STES 2.0 Server PC**, go to **Settings → Deployment & LAN Server Control** and turn **LAN Server ON**.
2. Scan the QR code with **Expo Go** on your phone (connected to the same shop Wi-Fi).
3. Enter your Server URL (`http://<SERVER-LAN-IP>:8765`) and Pairing Token, then sign in with your STES username & PIN.
