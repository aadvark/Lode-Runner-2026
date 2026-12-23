# Publishing BULLION RUN 3D on Google Play

Everything that can live in the repository is ready:

| Ready in the repo | Where |
|---|---|
| Android app, targeting Android 16 (API 36) as Play requires | `android/` |
| Automatic build of a signed Play bundle (`.aab`) on every push to `main` | `.github/workflows/android.yml` |
| Version number that goes up with every build, as Play requires | the workflow passes the build number |
| Store listing text, icon, feature graphic and screenshots | `store/` (see `store/listing.md`) |
| Privacy policy page | https://aadvark.github.io/Lode-Runner-2026/privacy.html |
| Optional automatic upload to Play's internal testing track | the workflow's last step |

What's left must be done from **your** accounts, because it involves payment, identity checks and a
private signing key that should never pass through anyone else. Allow about an hour, plus Google's review time.

---

## 1. Create a Google Play developer account (one time)

1. Go to https://play.google.com/console/signup and sign in with the Google account that will own the app.
2. Choose **Yourself** (a personal account) unless you're publishing as a company.
3. Pay the one-time **US$25** registration fee and complete identity verification. Google may take a few days.

> **New personal accounts must test before going public.** Google requires a **closed test with at least
> 12 testers who stay opted in for 14 days in a row** before you can apply for production. Step 6 covers it.

## 2. Create your upload key (one time, on your PC)

The upload key proves future updates come from you. **Keep the file and passwords safe and private.** If
you lose them, Google can reset the upload key, but it takes a support request.

You need `keytool`, which comes with Java. If you have Android Studio it's already installed at
`C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`. Otherwise install a JDK (for example Temurin 17
from https://adoptium.net).

Open **PowerShell** in a private folder, such as your Documents folder, and run:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v `
  -keystore bullionrun-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

(If Java is on your PATH, plain `keytool -genkeypair ...` works too.)

- Choose a strong password when asked, and **use the same password for the key** if it asks separately.
- Answer the name and organisation questions however you like. They aren't shown on Play.

Then turn the key file into text for GitHub, and copy it to the clipboard:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\bullionrun-upload.jks")) | Set-Clipboard
```

**Never commit `bullionrun-upload.jks` to the repository.** Back it up somewhere private, such as a password
manager or an offline drive.

## 3. Give the key to GitHub Actions as secrets

In the repository on GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
Add these four:

| Secret name | Value |
|---|---|
| `UPLOAD_KEYSTORE_BASE64` | paste the clipboard text from step 2 |
| `UPLOAD_STORE_PASSWORD` | the password you chose |
| `UPLOAD_KEY_ALIAS` | `upload` |
| `UPLOAD_KEY_PASSWORD` | the same password |

Secrets are encrypted. They're never shown again, never printed in logs, and never in the code.

## 4. Build the Play bundle

Go to **Actions → Build Android app → Run workflow** (or just push to `main`). When it finishes (about 2
minutes), download the bundle from either place:

- the run's **Artifacts** section (`BullionRun3D-android-1.0.N`), or
- https://github.com/aadvark/Lode-Runner-2026/releases/latest/download/BullionRun3D.aab

The `.aab` is what Play wants. The `.apk` next to it is the sideload version.

## 5. Create the app in Play Console

1. **Play Console → Create app.** Name: `Bullion Run 3D: Dig & Escape`. Language: English. Choose **Game**,
   **Free**, then accept the declarations.
2. **Release → Testing → Internal testing → Create new release.**
   - When asked about app signing, choose **Use Play App Signing** (recommended). Google keeps the final
     signing key, and your upload key just proves uploads are yours.
   - Upload `BullionRun3D.aab`, add a release note such as "First release", then **Save** and **Review release**.
   - Add yourself as a tester (an email list) and install it from the opt-in link to check it on your phone.
3. Work through **Dashboard → Set up your app**, using the answers below.

### Answers for the "Set up your app" forms

| Form | Answer |
|---|---|
| **Privacy policy** | `https://aadvark.github.io/Lode-Runner-2026/privacy.html` |
| **App access** | All functionality is available without special access |
| **Ads** | No, the app does not contain ads |
| **Content rating** (IARC questionnaire) | Category: **Game**. Answer honestly. The only violence is cartoon robots getting stuck or crushed in holes and the miner losing a life on contact: non-realistic and not gory. No blood, sex, drugs, gambling, user chat, sharing of user content, location or purchases. This usually comes out as **Everyone / PEGI 3–7**. |
| **Target audience and content** | Choose **13 and over** (simplest). Including under-13s brings in Google's extra Families policy requirements. The app would meet them, since it has no ads or data collection, but there are more forms. |
| **News app** | No |
| **Data safety** | Does the app collect or share any required user data types? **No.** Is all data encrypted in transit? Not applicable, since there's no network use. You can add "Data stays on device". |
| **Government app / Financial features / Health** | No / None / None |
| **Store listing** | Copy everything from `store/listing.md`, and upload `store/icon-512.png`, `store/feature-graphic-1024x500.png` and the files in `store/screenshots/` |

## 6. Closed test, then production

1. **Release → Testing → Closed testing → Create track** (or use the default "Alpha"). Promote the internal
   release, or upload the same `.aab` again.
2. Add **at least 12 testers** by email (friends, family or colleagues with Android phones). Each one must
   **opt in** through the link and install the app, then **stay opted in for 14 days**.
3. After 14 days, **Dashboard → Apply for production** and answer Google's short questions about the test.
4. Once approved, **Release → Production → Create new release**, add the latest `.aab`, and roll out. Google's
   review usually takes from a few hours to a few days.

## 7. Updates

Push to `main`. The workflow builds a new `.aab` with a higher version number. Upload it to the track you want
in Play Console, or let the optional automation below do it.

### Optional: upload every build to Play automatically

After the **first** manual upload (Google requires the first one by hand):

1. In **Google Cloud Console** (https://console.cloud.google.com), create a project, enable the
   **Google Play Android Developer API**, then create a **service account** and download a **JSON key**.
2. In **Play Console → Users and permissions → Invite new users**, invite the service account's email and give
   it **Release to testing tracks** permission for this app.
3. Add the JSON file's full contents as a repository secret named **`PLAY_SERVICE_ACCOUNT_JSON`**.

From then on, every push to `main` uploads the new bundle to **Internal testing** as a **draft**. You review it
and press Release in Play Console, so nothing goes public without you.

---

**Package name:** `io.github.bullionrun3d`. This becomes permanent once uploaded to Play. Change it in
`android/app/build.gradle` (`applicationId`) **before** your first upload if you want a different one.
