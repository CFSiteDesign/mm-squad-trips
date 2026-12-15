# Mac setup: build, simulate and install on the watch

This is for a MacBook Pro and the Instinct 3 AMOLED 50 mm (`instinct3amoled50mm`). It needs about 30 minutes the first time.

No computer? See `05-phone-install.md`: GitHub builds the face and you install it from your phone.

**You can't install a face from your phone over a cable.** A Garmin watch only takes a face in two ways:

- **USB from the Mac** (sideloading): the watch's charging cable into the Mac, then copy one file. This is the quickest way to test.
- **Connect IQ store beta**: upload the face to the store as a private beta, then install it from the Connect IQ app on your phone. The phone sends it over Bluetooth. Phone settings for the face only work this way.

## 1. Tools

1. **Java.** Run `java -version` in Terminal. If it says no Java runtime, install one:
   `brew install --cask temurin` (or download Temurin 17 or newer from adoptium.net).
2. **VS Code** (optional, but it gives error highlighting): install it, then the **Monkey C** extension by Garmin.

## 2. Connect IQ SDK

1. Sign in at developer.garmin.com > Connect IQ > SDK, and download the **SDK Manager** for Mac.
2. Open it. If macOS blocks it, right-click > Open.
3. In SDK Manager:
   - **SDK tab:** download the latest SDK and click **Use as Default**.
   - **Devices tab:** download **Instinct 3 AMOLED 50mm** (and 45mm, if you'll make a store package, which builds for both).

The SDK lands in `~/Library/Application Support/Garmin/ConnectIQ/Sdks/`. `build.sh` finds it there.

## 3. Developer key (once)

Every build is signed with your own key. Keep it safe. Losing it means a store app can't be updated.

```bash
mkdir -p ~/.garmin && cd ~/.garmin
openssl genrsa -out developer_key.pem 4096
openssl pkcs8 -topk8 -inform PEM -outform DER -in developer_key.pem -out developer_key.der -nocrypt
```

In VS Code, *Monkey C: Generate a Developer Key* does the same. If you use it, save the key to `~/.garmin/developer_key.der`, or set `GARMIN_KEY` to its path.

## 4. Build and try in the simulator

```bash
cd mm-squad-trips/garmin-surf-face
./build.sh sim          # builds bin/SurfFace.prg and opens it in the simulator
```

In the simulator:

- **Simulation menu (activity monitor / activity data):** set steps, step goal, calories and heart rate to check the numbers and the goal arc. Menu names vary between SDK versions.
- **Settings > Low Power Mode** (or the display mode setting): the always-on view.
- **File > View Screen Heat Map:** the burn-in check. Leave low power on for a few minutes first.
- **Settings > Time:** 12 h / 24 h.

**If the build fails:**

- Copy the error into Claude Code on the Mac (or back to this session). Errors name the file and line.
- A type-check error you can't fix quickly can be relaxed with `-l 0` added to the `monkeyc` line in `build.sh`.
- **Text sits too high or low** on the screen: the bitmap-font baseline assumption is off. Note which line and by how much.

## 5. Install on the watch (USB)

1. **Quit Garmin Express** completely, including its menu bar icon. It holds the watch's USB connection.
2. Install **OpenMTP** (free, openmtp.ganeshrvel.com, or `brew install --cask openmtp`). Macs can't open Garmin's MTP storage in Finder.
3. Plug the watch into the Mac with its charging cable. Open OpenMTP and choose the watch (right-hand pane).
4. Copy `bin/SurfFace.prg` into `GARMIN/APPS/`. To get the probe's log, also create an empty text file `GARMIN/APPS/LOGS/SurfProbe.txt`.
5. Unplug the watch. It may take a minute to install the face.
6. On the watch: hold **MENU/UP** > **Watch Face**, scroll to **Surf Face** and select it with **GPS/START-STOP**. Menu names vary a little by firmware.

**Change spot on the watch:** with the face selected, **Customize** (or the face's settings) > Spot. Press select to step through Playgrounds, Ceningan and Uluwatu.

**If it doesn't appear:**

- Check the file is in `GARMIN/APPS` and not a subfolder.
- Restart the watch.
- Look for `GARMIN/APPS/LOGS/CIQ_LOG.YML`, which names crashes.

To remove the face, delete the `.prg` from `GARMIN/APPS`.

## 6. Install through the phone (store beta)

Use this when you want phone settings, or to install without the Mac cable.

1. `./build.sh store` makes `bin/SurfFace.iq`.
2. At apps.garmin.com > Developer > Upload an app, choose **Beta app**. Upload the `.iq`.
3. Betas skip the public review, so it's usually ready within minutes. Open its store link while signed in, or the Connect IQ app on your phone, and install it. Only your account sees a beta.

## Probe (step 0 of the plan)

```bash
./build.sh probe        # bin/SurfProbe.prg
```

- Sideload it the same way, then select **SurfProbe** as the face.
- It shows a page of findings each minute, and writes them to `GARMIN/APPS/LOGS/SurfProbe.txt`.
- To test Dawn Patrol, install **Dawn Patrol Surf Tracking** from the Connect IQ store first. Its Garmin features need the Dawn Patrol iPhone app and a Soul Surfer subscription.

## Regenerating fonts and icons

You only need to do this after changing sizes or icons. Both scripts run in `garmin-surf-face/`:

```bash
node tools/make_icons.cjs      # needs Playwright: npm i -D playwright && npx playwright install chromium
python3 tools/make_assets.py   # needs Pillow: pip3 install pillow
```
