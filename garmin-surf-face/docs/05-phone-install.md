# Install from your phone (no computer)

GitHub builds the face in the cloud. You upload the result to Garmin's Connect IQ store as a private beta, and the Connect IQ app on your phone sends it to the watch over Bluetooth. Everything below works in your phone's browser.

## Once: let GitHub build it (about 10 minutes)

1. **Make a spare Garmin account** at garmin.com, with an email you don't use for your watch and without two-step verification.
   - The build signs in with it only to download Garmin's free SDK and the Instinct 3 device files.
   - Use a spare account because the build uses a community download tool, and the tool can't get past two-step verification.
2. **Add two secrets on GitHub.** In the browser, open github.com/CFSiteDesign/mm-squad-trips. Use *Desktop site* if the Settings tab is missing. Go to **Settings > Secrets and variables > Actions > New repository secret**:
   - `GARMIN_USERNAME`: the spare account's email.
   - `GARMIN_PASSWORD`: its password.

   GitHub hides secret values in logs and doesn't give them to pull requests from forks.
3. **Start a build:** **Actions > Garmin watch face build > Run workflow**, on branch `claude/garmin-instinct-surf-face-g37yz5`. It also runs by itself whenever the face changes.

## Each time: install the build

4. **Download the build.** When the run shows a green tick (about 5 minutes), open it and download **surf-face-build** at the bottom. On iPhone, tap the zip in Files to unzip it.
5. **Upload to Garmin as a beta.**
   - Go to apps.garmin.com and sign in with your **main** Garmin account (the one your watch uses).
   - Open the developer area (*Upload an app*) and accept the developer agreement if asked.
   - Choose **Beta app** and upload **SurfFace.iq**. Betas are visible only to you and skip Garmin's public review.
6. **Install it.** Open the beta's store page on your phone while signed in, and choose **Install**. It goes to the watch through the Connect IQ app (or Garmin Connect) at the next sync.
7. **Pick the face on the watch:** hold **MENU/UP** > **Watch Face** > **Surf Face**.

**Updating:** if the store refuses a new upload of the same beta, delete the old beta first and upload again. This happens because each build without a saved key is signed with a new throwaway key. To stop it, save a permanent key as the secret `CIQ_DEVELOPER_KEY`: the base64 of `developer_key.der`, made as in `04-mac-setup.md` step 3. You'll need a computer, or a terminal app with `openssl` (Termux on Android).

## Android only: copy by cable instead

With a USB-C OTG adapter and the watch's charging cable, an MTP file manager app on Android can copy **SurfFace.prg** into the watch's `GARMIN/APPS` folder. It's unofficial and doesn't work with every phone; the store beta is the reliable way. iPhones can't do this.

## If the build fails

- **"Garmin login missing":** the secrets in step 2 aren't set, or their names are misspelt.
- **Fails at "Download the SDK":** check the spare account's password, and that it has no two-step verification.
- **Fails at "Build the face":** a code error. The errors show on the pull request, so Claude can read them and fix the code. Then run the build again.
