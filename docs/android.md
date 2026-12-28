# Android

## Get the APK

Open the [releases page](https://github.com/JoelLeupp/climbing-logbook/releases) on the phone, download
`climbing-logbook.apk` and open it. Android asks once whether you want to allow installing from that app.
It needs Android 8 or newer.

- **Releases** such as `v2.0.0` are the ones to share. The newest is always at
  [releases/latest](https://github.com/JoelLeupp/climbing-logbook/releases/latest).
- **Insider** pre-releases appear about ten minutes after every merge to `main`, once all tests pass.

Install a newer APK over the old one. Your climbs stay on the phone. Going back to an older APK only works
by uninstalling, so save a backup in the app first.

CI installs each APK in an emulator, logs a climb, takes a photo with the camera app, adds a video, records a trace with the screen off, restarts the app without a connection, updates it and
checks that everything is still there.

## Publish a release

Set `version` in `package.json` if it is not yet the new number. Then push a tag such as `v2.0.1`, or write
a release with a new tag on the releases page. CI tests that commit and attaches the APK.

## Connect it to your server

Choose **Create account** or **Log in** and enter the address of your server, such as
`logbook.example.com` or `192.168.1.20:8787`. Without a server, choose **Start without an account**. You can
still connect later, and your entries come along.

## Sign with your own key

Without a key of your own, every APK is signed with the test key in this repository. That key is public, so
anyone could sign an APK that Android accepts as an update. That is fine while you only install APKs from
your own GitHub page. Switch to a key of your own before you hand the app to others. With Docker running,
make one in an empty folder:

```bash
docker run --rm -it -v "${PWD}:/key" -w /key eclipse-temurin:21 sh -c "keytool -genkeypair -keystore logbook.jks -alias logbook -keyalg RSA -keysize 4096 -validity 14000 -dname CN=logbook && base64 logbook.jks > logbook.txt"
```

It asks for a new password. Keep `logbook.jks` and the password safe, and never commit
them: without them you can never publish an update again. Then add two secrets under **Settings > Secrets and variables > Actions** on GitHub:

- `KEYSTORE_BASE64`: the whole content of `logbook.txt`
- `KEYSTORE_PASSWORD`: the password you chose

From then on, releases and insider pre-releases are all signed with your key.

Android does not replace an app signed with one key by an app signed with another. When you switch, save a
backup in the app first, uninstall, install the new APK and load the backup.

## Build it yourself

With [Android Studio](https://developer.android.com/studio) installed:

```bash
npm run android:sync -w app
cd app/android && ./gradlew assembleDebug
```
