# Android

## Get the APK

Open the latest successful run under **Actions > CI** on GitHub and download **climbing-logbook-apk**.
Unzip it, copy the APK to the phone and open it. Android asks once whether you want to allow installing
from that app. It needs Android 8 or newer.

CI also installs each APK in an emulator, logs a climb, restarts the app without a connection and checks
that everything is still there.

## Connect it to your server

Choose **Create account** or **Log in** and enter the address of your server, such as
`logbook.example.com` or `192.168.1.20:8787`. Without a server, choose **Start without an account**. You can
still connect later, and your entries come along.

## Sign your own releases

The APK from CI is signed with the test key in this repository. That key is public, so anyone could sign an
APK that Android accepts as an update. That is fine while you only install APKs from your own GitHub page.
Before you hand the app to others, use a key of your own:

```bash
keytool -genkeypair -keystore logbook.jks -alias logbook -keyalg RSA -keysize 4096 -validity 14000
base64 -w0 logbook.jks
```

Keep the file and its password safe: without them you can never publish an update again. Then add two
secrets under **Settings > Secrets and variables > Actions** on GitHub:

- `KEYSTORE_BASE64`: the output of the second command
- `KEYSTORE_PASSWORD`: the password you chose

From then on, pushing a tag such as `v2.0.1` publishes a signed APK on the releases page.

Android does not replace an app signed with one key by an app signed with another. When you switch, save a
backup in the app first, uninstall, install the new APK and load the backup.

## Build it yourself

With [Android Studio](https://developer.android.com/studio) installed:

```bash
npm run android:sync -w app
cd app/android && ./gradlew assembleDebug
```
