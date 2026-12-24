# FarsiPlex for Samsung TV

Browse Persian movies and series from your sofa with an unofficial FarsiPlex app for Samsung Tizen TVs. Discover titles, follow series, save favorites, and pick up where you left off using your TV remote.

The interface combines FarsiPlex blue accents, dark gradient backgrounds, large artwork, and clear focus indicators. A compact navigation rail keeps browsing close at hand, while title pages bring the synopsis, episodes, resume action, and source choices together.

**Source version 2.9.3** · **Samsung Tizen 6.5+** · [Download 2.9.3](https://github.com/Saeed-rbh/farsiplex-tizen/releases/tag/v2.9.3) · [Installation guide](#install-it-on-your-tv) · [Install with an AI assistant](AI_INSTALL.md)

## A look at the interface

![Discover screen with continue-watching cards, series posters, and the compact navigation rail](docs/screenshots/discover.png)

*Discover brings continue watching, followed-series updates, movies, and TV shows into artwork-led shelves.*

![Series detail screen with synopsis, resume action, follow and save buttons, and episode list](docs/screenshots/series-details.png)

*Title pages keep playback actions and episode browsing together over a cinematic backdrop.*

<details>
<summary>See the navigation menu</summary>

![Expanded navigation menu over the Discover screen](docs/screenshots/navigation.png)

</details>

<details>
<summary>See the Persian and English search keyboards</summary>

![Persian keyboard with آنتیک entered and Search focused](docs/screenshots/search-fa.png)

![English keyboard with antik entered and Search focused](docs/screenshots/search-en.png)

</details>

These browser previews show the search keyboards in 2.9.2 and the main interface in 2.8.0. The examples use sample viewing progress.

## What you can do

- **Discover movies and series.** Browse separate catalogs and horizontal shelves, or search for a title.
- **Continue watching.** Resume from saved progress and see how much of an episode remains.
- **Follow series and save titles.** Keep favorites together and find new episodes from followed shows.
- **Browse episodes.** Open a series, choose an episode, and access episode options during playback.
- **Choose a source and quality.** Use the available provider and video-quality choices for each title.
- **Control playback with the remote.** Pause, resume, seek, and open the episode picker without a keyboard.

Catalog listings, sources, qualities, and playback availability depend on upstream services. This is a community project and is not an official FarsiPlex or Samsung app.

## Movie playback and episode lookup in 2.9.3

- **Farsiland movies.** If the player returns incomplete links, the app checks the matching movie in FarsiPlex’s public player directory. It accepts only a Farsiland-hosted video at the requested quality. The selected source stays on Farsiland.
- **Episode lookup.** If the other provider has no verified match, the dialog names that provider and moves focus back to the current source. Press OK to continue there.

All 43 browser regression programs passed on Chromium 85. All eight quality options across *Allergy*, *Antik* and *Tehran Kenaret* returned MP4 headers from Farsiland. A Samsung TV confirmed that 2.9.3 was running and visible after the update. Actual video playback on the TV remains unverified.

## Search and source switching in 2.9.2

**Search both catalogs.** Press Play/Pause while browsing and choose **Search**. Select **فارسی** or **English** on the bottom row to switch keyboards. Move down past the last row of letters and numbers to highlight **Search**, then press **OK**. Press **Back** to edit your query.

- Type `Antik`, `آنتیک`, or `انتیک` to find the same film. The keyboard includes `آ` and a half-space key. Search recognizes Arabic and Persian variants of `ک` and `ی`.
- Matching copies from FarsiPlex and Farsiland share one result. The movie and series named *Taxi* stay separate, as do films with different listed years.

**Find an open title on the other source.** Open a movie or series, select **Source**, and choose the provider labeled **Find this title on…**. For an episode, choose **Find this episode on…**. The app checks the title and type, compares dates, and matches the season and episode. If it cannot verify a match, it leaves you on the original source. Press **Back** to cancel a lookup.

All 42 browser regression programs passed on Chromium 85 and Chrome 159. Separate browser checks using the signed widget and live catalog data covered 11 search cases and 16 source lookups on each browser. These checks stopped before video playback. A Samsung TV later confirmed installation and launch of 2.9.2.

## Fixes in 2.9.1

- **Search and browsing.** Keep available results when one provider goes offline. A retry can recover a missing page. Refresh discards outdated responses and checks that replacement pages match the category.
- **Remote navigation.** Back restores the selected title, even after a refresh. Right stays on the same home row. Holding Left respects the four-column Continue Watching grid.
- **Saved titles and history.** A series stays saved while its episodes are unavailable. Moved links retain their saved state. Large watch histories are indexed for quick access.
- **Playback.** Stop keeps the last confirmed position during a pending seek. Server changes preserve rewinds and pause state. Back cancels a pending movie request.
- **Motion.** The closing episode picker keeps its scroll position. Enabling reduced motion clears old backdrop layers.

All 39 browser regression programs passed on Chromium 85 and on Chrome 159. The Chrome run used files extracted from the signed widget. Separate layout and performance checks passed on Chromium 85. Player tests use a simulated Samsung AVPlay interface. A Samsung QN55Q82BAFXZC accepted the update over 2.9.0 and reported 2.9.1 running and visible after launch.

## Resilient browsing in 2.9.0

- **Automatic route recovery:** try verified catalog routes, then inspect the provider’s current navigation when those addresses stop working.
- **Independent sources:** a broken homepage or provider no longer blocks healthy movie and series catalogs. Discover can be assembled from those catalogs.
- **Saved catalog:** retain the last successful browsing snapshot across restarts and outages. Saved results are labeled when fresh data is unavailable; an empty or degraded refresh does not erase them.
- **Route updates without reinstalling:** the app checks this repository’s [route configuration](config/routes.json) in the background, retains valid settings locally, and continues with built-in routes if GitHub is unavailable.
- **Restricted configuration:** updates contain catalog paths only, on the existing HTTPS provider origins. They cannot load executable code, introduce a new provider, or change playback credentials.

See [route maintenance](docs/route-maintenance.md) for updating URL settings.

Version 2.9.0 passed 28 browser regression programs on Chromium 85, including complete and partial outages, changed navigation, remote configuration validation, restart persistence, and playback regressions. Installation and launch on the Samsung QN55Q82BAFXZC are checked separately from on-screen playback.

Saved listings do not guarantee playback during a provider outage. A major HTML or player redesign can still require an app update.

## The current UI

Version 2.8.0 refines the card layout, spacing, typography, and motion:

- Portrait shelves use 200×300 posters; movie and series catalogs use seven columns with consistent spacing.
- Landscape continue-watching cards combine gradient captions with inset progress bars.
- Vazirmatn typography uses distinct heading, caption, and metadata weights for reading across a room.
- Rounded focus rings, restrained shadows, and blue gradient controls make remote selection easy to track.
- Carousels move as one strip and preserve their visual position when navigation reverses. Artwork fades in; reduced motion uses immediate navigation.
- Menus, popups, and player controls share the same visual treatment. The Samsung Home icon uses the minimal logo without lettering.

The design takes structural inspiration from 30nama while keeping FarsiPlex colors and branding.

Version 2.8.0 passed all 24 browser regression programs on Chromium 85 and 13 production-screen checks. It was installed and launched successfully on a Samsung QN55Q82BAFXZC on November 22, 2026. These checks did not measure physical-TV animation smoothness or verify end-to-end playback.

## Choose how to install

| Method | Where to start |
|---|---|
| Ask an AI assistant to handle terminal steps and guide TV setup | [AI installation guide](AI_INSTALL.md) |
| Build and sign the app for your own TV | [Step-by-step setup below](#install-it-on-your-tv) |
| Download the signed widget and checksum | [Version 2.9.3 release](https://github.com/Saeed-rbh/farsiplex-tizen/releases/tag/v2.9.3) |

Download [FarsiPlex-2.9.3-Glass-SIGNED.wgt](https://github.com/Saeed-rbh/farsiplex-tizen/releases/download/v2.9.3/FarsiPlex-2.9.3-Glass-SIGNED.wgt) and [SHA256SUMS.txt](https://github.com/Saeed-rbh/farsiplex-tizen/releases/download/v2.9.3/SHA256SUMS.txt) to the same folder. Verify the download from that folder before you install it.

| System | Command | Expected result |
|---|---|---|
| macOS | `shasum -a 256 --check SHA256SUMS.txt` | `OK` |
| Linux | `sha256sum --check SHA256SUMS.txt` | `OK` |
| Windows PowerShell | `Get-FileHash .\FarsiPlex-2.9.3-Glass-SIGNED.wgt -Algorithm SHA256` | Hash matches `SHA256SUMS.txt` |

Stop if verification fails. If your TV rejects the distributor certificate, build from source with your own Samsung TV certificate. Reuse the original author certificate when updating an existing installation to preserve viewing history and saved titles.

## Ask your AI assistant to install it

Give an AI assistant with terminal access this prompt.

> Install FarsiPlex from https://github.com/Saeed-rbh/farsiplex-tizen on my Samsung TV. Read AI_INSTALL.md, inspect my Tizen Studio setup and signing profiles, guide me through Developer Mode, then build, install and launch the app. Use my actual network addresses and preserve viewing history during updates.

The [AI installation guide](AI_INSTALL.md) explains the terminal steps the assistant can perform, the TV and sign-in steps that need the user, certificate requirements, and connection recovery.

## Install it on your TV

### 1. Set up Tizen Studio

Install Tizen Studio on your computer. In Package Manager, install the Web Application Development tools, the Samsung TV Extension, and the Samsung Certificate Extension. Connect the computer and TV to the same local network. [Samsung TV SDK setup](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html)

Download this repository with **Code → Download ZIP**, then extract it. If you have Git, you can also run:

```sh
git clone https://github.com/Saeed-rbh/farsiplex-tizen.git
cd farsiplex-tizen
```

### 2. Enable Developer Mode and connect the TV

1. Open **Apps** from the TV's Smart Hub and enter **12345** with the remote or on-screen keypad. Depending on the model, you may need to open **Apps Settings** first.
2. Set **Developer Mode** to **On**, enter your **computer's local IP address** in **Host PC IP**, select **OK**, and restart the TV.
3. In Tizen Studio, open **Tools → Device Manager → Remote Device Manager**. Add the **TV's IP address**, keep the default port **26101**, and turn the connection on.
4. In a terminal, run `sdb devices` and note the connected TV's name in the last column. If `sdb` is missing from your PATH, use the executable in the SDK's `tools` directory.

[Samsung's TV connection guide](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html)

### 3. Create a signing profile

In Tizen Studio, open **Tools → Certificate Manager**. Create a **Samsung → TV** profile, sign in to your Samsung account, and include your connected TV's device ID (DUID) in the distributor certificate. Give the profile a name such as `farsiplex-tv`. Keep a backup of your author certificate for future updates. [Samsung's certificate guide](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)

### 4. Build and install

Run these commands from the extracted or cloned project folder. Replace `TV_TARGET` with the name shown by `sdb devices`, and replace `farsiplex-tv` if you chose a different certificate profile name.

```sh
bash build.sh farsiplex-tv
tizen install -n FarsiPlex.wgt -t TV_TARGET -- dist
tizen run -p FarsiPlex1.FarsiPlex -t TV_TARGET
```

If the terminal cannot find `tizen`, add the SDK's `tools/ide/bin` directory to your PATH. The build script also accepts the full executable path in `TIZEN_CLI`.

If you use Windows without Bash, open Command Prompt or PowerShell in the `app` folder and run the Tizen CLI directly:

```powershell
tizen package -t wgt -s farsiplex-tv -- .
tizen install -n FarsiPlex.wgt -t TV_TARGET -- .
tizen run -p FarsiPlex1.FarsiPlex -t TV_TARGET
```

### Troubleshooting

- **The TV is missing from Device Manager.** Confirm the TV and computer are on the same network, Developer Mode has your computer's IP address, and the TV has restarted. Both addresses can change. If your computer’s address changed, save its new address in **Host PC IP** and restart the TV. If the TV’s address changed, update the connection in Device Manager. Run `sdb devices` and confirm the TV appears with state `device` before installing.
- **The TV rejects the package.** Confirm you signed with a Samsung TV profile that includes this TV's DUID. In Device Manager, right-click the connected TV and select **Permit to install applications** if that option appears. Rebuild the widget after changing certificates.
- **An existing install rejects the update.** Updates need the same author certificate as the previous installation. Reuse that certificate if you want to preserve viewing history and favorites. Uninstalling the app can erase that data.

## Remote controls

| Control | Action |
|---|---|
| Arrows and OK | Browse and open focused items |
| Down from the last keyboard row, then OK | Submit a search |
| Up from the keyboard controls | Return to the last letter or number |
| Return / Back | Close a popup, return to the previous screen, or open exit confirmation |
| Play/Pause while browsing | Open or close the navigation menu |
| OK or Play/Pause during playback | Toggle playback |
| Left / Right during playback | Seek 10 seconds |
| Up during episode playback | Open the episode picker |
| Down during playback | Focus playback controls |
| Stop | Close playback and return to browsing |

## Run the browser regression tests

With Node.js 20 or later, run:

```sh
npm ci
npx playwright install chromium
npm test
```

Set `CHROME_PATH` to a Chromium executable to test against a specific browser. The browser suite uses mocked providers and Samsung playback APIs. Check actual playback and remote behavior on the target TV.

App code is licensed under [MIT](LICENSE.txt). The bundled Vazirmatn font has its [own license](app/fonts/OFL.txt). Brand assets are outside the app code license.
