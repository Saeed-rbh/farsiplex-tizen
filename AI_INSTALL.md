# Install FarsiPlex with an AI assistant

This guide is for an AI assistant helping someone install this repository's community app on their own Samsung Tizen TV. The app requires Tizen 6.5 or later. Version 2.9.2 passed browser and package checks. The last verified physical installation was 2.9.1 on a Samsung QN55Q82BAFXZC. Catalog and playback availability depend on upstream providers.

The assistant needs terminal access on the user's computer. The user operates TV settings and completes Samsung account and certificate dialogs.

## A prompt users can copy

> Install FarsiPlex from https://github.com/Saeed-rbh/farsiplex-tizen on my Samsung TV. Read AI_INSTALL.md first. Inspect this computer for Tizen Studio and existing signing profiles, help me enable Developer Mode, and connect to the TV. Build using my Samsung TV certificate, install the widget, and launch FarsiPlex. Preserve my viewing history when updating. Carry out the terminal steps yourself and guide me through TV settings and sign-in steps. Report the actual installation and launch results.

## 1. Inspect the computer

Determine the operating system and find Git, SDB, and the Tizen CLI. Common SDK locations include the user's tizen-studio directory and their chosen SDK installation folder. On Windows, the tools usually end in .exe or .bat. Run the executables through their full paths when necessary.

Run these read-only setup checks.

```sh
sdb devices
tizen security-profiles list
```

If the SDK is missing, guide the user through installing Tizen Studio's Web Application Development tools, Samsung TV Extension, and Samsung Certificate Extension. Use an existing SDK and signing profile when available. Node.js and Playwright support browser tests, while packaging this static web app uses the Tizen CLI. [Samsung SDK setup](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html)

Obtain the TV's current local IP from its network settings or an existing verified connection. Determine this computer's current LAN IPv4 address on the interface that reaches the TV. Explain which address belongs to which device. When guiding the Host PC IP step, give only the computer’s address as the value to type. Keep the TV’s address for the SDB command on the computer. Both addresses can change between installations.

If multiple TVs or profiles are available, ask which target and profile to use. Keep certificate files and passwords on the user's computer. The user completes Samsung sign-in and private certificate entry in the SDK's local dialogs.

## 2. Guide the TV setup

On the TV, open Smart Hub → Apps → App Settings. Some models use the Apps panel itself. Enter `12345` with the remote or number keypad. Enable Developer Mode, enter the **computer's LAN IP** in Host PC IP, press OK to save, and restart the TV. Wait for networking to return. Both devices must share a reachable local network. [Samsung TV setup](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html)

Connect using the **TV's IP**.

```sh
sdb connect TV_IP:26101
sdb devices
```

Substitute the actual address before running commands. Check both the printed connection result and the device list. Some SDB versions return exit code `0` even when they print `failed to connect`. Continue only when the intended TV appears with state `device`. Match the TV model and use the listed serial, such as `TV_IP:26101`, for installation.

If SDB fails, compare the **saved Host PC IP** with the computer’s current LAN address. A router can reassign either device’s address. On supported models, including the tested Q82B, a read-only request to `http://TV_IP:8001/api/v2/` can expose `developerMode` and `developerIP` under `device`. Check only the intended TV. Keep the full response private because it can contain device identifiers. If the values are missing, use the Developer Mode screen on the TV.

When the saved IP differs, guide the user to update Host PC IP, confirm with OK and restart the TV. Recheck both addresses and reconnect with SDB. An open network port alone cannot confirm developer access. If the addresses match but SDB still fails, check for other connected targets before restarting the local SDB server, since a restart interrupts active sessions.

## 3. Prepare signing

For a new source installation, use Tools → Certificate Manager → Samsung → TV. The user signs in to Samsung and includes the target TV's DUID in the distributor certificate. Device Manager may expose **Permit to install applications** for the connected TV. Note the resulting profile name. [Samsung certificate setup](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)

For updates, reuse the original author certificate. Samsung requires the same author identity for an update. Uninstalling can erase viewing history and favorites, so obtain the user's agreement before using uninstall as a recovery step. [Samsung update signing requirements](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)

GitHub release assets include the maintainer's signed widget and a checksum. Acceptance on another TV depends on certificate authorization. If a downloaded widget is rejected, build from source using the user's own authorized profile. When an existing installation has a different author, explain that update conflict before changing or removing it.

## 4. Build, install, and launch

Clone into a suitable folder, or use the user's existing checkout.

```sh
git clone https://github.com/Saeed-rbh/farsiplex-tizen.git
cd farsiplex-tizen
bash build.sh YOUR_CERTIFICATE_PROFILE
```

The build produces `dist/FarsiPlex.wgt`. It accepts `TIZEN_CLI` when the executable is outside PATH.

```sh
TIZEN_CLI="/path/to/tizen-studio/tools/ide/bin/tizen" \
  bash build.sh YOUR_CERTIFICATE_PROFILE
```

Install and launch using the connected serial. Substitute the actual TV IP and certificate profile in every command.

```sh
tizen install -s TV_IP:26101 -n FarsiPlex.wgt -- dist
tizen run -s TV_IP:26101 -p FarsiPlex1.FarsiPlex
```

On Windows without Bash, run equivalent packaging commands from the repository root. Create the output directory first.

```powershell
New-Item -ItemType Directory -Force dist
tizen package -t wgt -s YOUR_CERTIFICATE_PROFILE -o dist -- app
tizen install -s TV_IP:26101 -n FarsiPlex.wgt -- dist
tizen run -s TV_IP:26101 -p FarsiPlex1.FarsiPlex
```

For a downloaded release widget, place the `.wgt` and `SHA256SUMS.txt` from the same release in one folder. In that folder, run `shasum -a 256 --check SHA256SUMS.txt` on macOS or `sha256sum --check SHA256SUMS.txt` on Linux. On Windows, run `Get-FileHash -Algorithm SHA256` with the widget path and compare the digest with `SHA256SUMS.txt`. Stop if the hashes differ. Once verified, substitute the widget’s exact filename and directory in the installation command.

## 5. Verify and guide the user

Wait for installation success, then wait for the launch result. Confirm the application ID is `FarsiPlex1.FarsiPlex`. When the TV supports it, check `http://TV_IP:8001/api/v2/applications/FarsiPlex1.FarsiPlex` for the installed `version` and the `running` and `visible` flags. These flags cannot verify playback. Report the version and distinguish installer/launcher confirmation from on-screen playback testing.

Guide the user through the home screen, search, and playback. For a quick search check, try the same title in English and Persian (for example, `Antik` and `آنتیک`). Press Down past the last keyboard row, then OK. Open a result, select **Source**, and try **Find this title on…**. Availability varies by catalog. Confirm that Back restores the results and then the query. Explain the remote controls in the README. For playback failures, try another listed quality or source while retaining saved progress.

For installation failures, record the actual error and repair that stage. Common causes are a disconnected target, a distributor certificate missing this TV's DUID, installation permission, and an author mismatch. Retry installation and launch after repair. If a physical action is needed, identify that action and resume after the user completes it.
