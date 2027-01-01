<picture>
  <source media="(prefers-color-scheme: dark)" srcset="Dopamine.full.dark.png">
  <img alt="Dopamine" src="Dopamine.full.png">
</picture>

# Dopamine

Dopamine is an elegant audio player which tries to make organizing and listening to music as simple and pretty as possible. This version is written using Electron, Angular and Typescript and works on Windows, Linux and Mac.

[![Get it from the Snap Store](https://snapcraft.io/static/images/badges/en/snap-store-black.svg)](https://snapcraft.io/dopamine)

[![Get it on FlatPark](https://flatpark.org/badges/get-it-on-flatpark.svg)](https://flatpark.org/apps/com.digimezzo.dopamine)

<a href='https://ko-fi.com/S6S11K63U' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://storage.ko-fi.com/cdn/kofi6.png?v=2' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>

Dopamine icons created by <a href="https://www.itssharl.ee/">Sharlee</a>.

[![Release](https://img.shields.io/github/release/digimezzo/dopamine.svg?style=flat-square&include_prereleases)](https://github.com/digimezzo/dopamine/releases/latest)
[![GitHub Workflow Status](https://img.shields.io/github/workflow/status/digimezzo/dopamine/Nightly%20builds?style=flat-square)](https://github.com/digimezzo/dopamine/actions/workflows/nightly.yml)
[![Issues](https://img.shields.io/github/issues/digimezzo/dopamine.svg?style=flat-square)](https://github.com/digimezzo/dopamine/issues)
[![Donate](https://img.shields.io/badge/Donate-PayPal-green.svg)](https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=MQALEWTEZ7HX8)

![Dopaminescreenshot.1](Dopamine.screenshot.1.png)

![Dopaminescreenshot 2](Dopamine.screenshot.2.png)

![Dopaminescreenshot 4](Dopamine.screenshot.4.png)

![Dopaminescreenshot 5](Dopamine.screenshot.5.png)

![Dopaminescreenshot 6](Dopamine.screenshot.6.png)

![Dopaminescreenshot 7](Dopamine.screenshot.7.png)

![Dopaminescreenshot 8](Dopamine.screenshot.8.png)

![Dopaminescreenshot 3](Dopamine.screenshot.3.png)

## Custom translations

Dopamine creates a `CustomTranslations` directory inside its application data directory, next to `Dopamine.db`. Add a JSON file there with a new language code (such as `xx.json`) to add a language, or with the code of a bundled language to override that language. The file in this directory takes precedence over the bundled one. You can start from one of the [bundled translations](src/assets/i18n). Earlier versions used a directory named `Translations`, which is no longer read. If you made your own translation there, move that file to `CustomTranslations`. Use the same flat key/value format; include `language-name-english` and `language-name-localized` to label a new language in the welcome and appearance language menus. For example:

```json
{
    "language-name-english": "Example language",
    "language-name-localized": "Example name",
    "welcome-to-dopamine": "Welcome!"
}
```

The menu discovers new files when opened. A user file with the same name as a bundled language overrides the strings it contains. Missing keys fall back to the bundled language, then to English. To test edits to a translation that is already selected, select another language, then switch back to reload the file.

## ALAC playback

Chromium can't play Apple Lossless (ALAC) audio, so Dopamine decodes ALAC `.m4a` and `.m4r` files itself. The decoded audio is kept in memory as WAV and handed to the audio players. AAC `.m4a` and `.m4r` files are played by Chromium directly.

The decoder is Dopamine's own TypeScript port of the decoder in [Apple's ALAC reference implementation](https://github.com/macosforge/alac), licensed under the [Apache License 2.0](src/app/services/playback/alac/LICENSE-APACHE). It is not an npm dependency. It lives in [src/app/services/playback/alac](src/app/services/playback/alac):

| File | Ported from |
| --- | --- |
| `alac-bit-reader.ts` | `ALACBitUtilities.c` |
| `alac-golomb.ts` | `ag_dec.c` |
| `alac-predictor.ts` | `dp_dec.c` |
| `alac-decoder.ts` | `ALACDecoder.cpp` and `matrix_dec.c` |

The MP4 reader, the WAV output and the integration with the players were written for Dopamine. The decoder tests compare its output with that of ffmpeg.

Mono, stereo and 5.1 files with 16, 20, 24 or 32 bits are supported.

## AIFF and CAF playback

Chromium can't open Apple's AIFF (`.aif`, `.aiff` and `.aifc`) and Core Audio Format (`.caf`) files, so Dopamine converts them to an in-memory WAV file, like ALAC. Both can contain uncompressed (PCM), IMA4, A-law and µ-law audio, and CAF files also ALAC and AAC-LC. Other formats inside these files, such as MACE, HE-AAC and Opus, are not supported. Tags are read, but can't be edited. The code lives in [src/app/services/playback/aiff-caf](src/app/services/playback/aiff-caf).

## Debugging

I recommend using JetBrains Rider or WebStorm to debug this project. The **.run** folder contains a debugging configuration **Debug renderer** that allows you to attach to the Dopamine instance that is started when running `npm start`. Most of the code runs in the Electron renderer. That is why only a renderer configuration is provided for now.

For implementation details, see [Collection indexing](docs/INDEXING.md) and [Rating backup](docs/RATING_BACKUP_IMPLEMENTATION.md).

## Build prerequisites

- rpm: required to build rpm package
- libarchive-tools: contains bsdtar, which is required to build pacman package.

**Build prerequisites on Ubuntu:**

- Install Node.js 22
- Install your IDE of choice (Rider, WebStorm, Visual Studio Code, ...)
- Install rpm (required to build rpm package) and libarchive-tools (contains bsdtar, which is required to build pacman package): `sudo apt install rpm libarchive-tools`

Follow the build instructions below to start or build Dopamine for your platform.

**Build prerequisites on Manjaro:**

- Install Node.js 22:
    - `yay -S nvm`
    - `nvm install 22`
- Install your IDE of choice (Rider, WebStorm, Visual Studio Code, ...)
- Install rpm (required to build rpm package): `sudo pacman -S rpm-tools`

Follow the build instructions below to start or build Dopamine for your platform.

**Build prerequisites on Windows:**

- Download and install Node.js 22 from https://nodejs.org (During the installation, select all features and check the box to install **Tools for Native Modules**).
- After the installation of Node.js, restart computer to ensure that npm is added to the path.
- Install your IDE of choice (Rider, WebStorm, Visual Studio Code, ...)
- Download the Dopamine source code
- Open the "dopamine" folder (the folder containing package.json) in your IDE

Follow the build instructions below to start or build Dopamine for your platform.

**Build prerequisites on MacOS:**

- Install Node.js 22 from https://nodejs.org (During the installation, select all features and check the box to install Tools for Native Modules).
- Make sure npm is accessible via the console
    - Press command + space and search for console
    - Write `npm --v` and press enter, this should give you the version number if npm is properly installed.
- Install your IDE of choice (Rider, WebStorm, Visual Studio Code, ...)
- Download the Dopamine source code
- Open the "dopamine" folder (the folder containing package.json) in your IDE

## Build instructions

Due to the native dependency better-sqlite3, this project cannot be built for all platforms on GNU/Linux. The GNU/Linux packages must be built on GNU/Linux, the Windows package must be built on Windows and the MacOS package must be built on MacOS.

```bash
$ git clone https://github.com/digimezzo/dopamine.git
$ cd dopamine
$ npm install                # Install dependencies
$ npm start                  # Start Dopamine
$ npm run electron:windows   # Build for Windows
$ npm run electron:linux     # Build for Linux
$ npm run electron:mac       # Build for Mac
```

## Pacman

### Installation

The pacman package can be installed using this command (replace x.y.z with the correct version number):

`sudo pacman -U Dopamine-x.y.z.pacman`

If you're getting an error concerning a missing package libappindicator-sharp, use this command to perform the installation instead (replace x.y.z with the correct version number):

`sudo pacman -U Dopamine-x.y.z.pacman --assume-installed libappindicator-sharp`

## Rpm

### Installation

The rpm package can be installed using this command (replace x.y.z with the correct version number):

`sudo dnf install Dopamine-x.y.z.rpm`

## Arch User Repository (AUR)

### Installation

Dopamine is available in the AUR as `dopamine-official`. So the installation is as simple as:

```
yay -S dopamine-official
```

> Note: the `dopamine` package in the AUR is not maintained by me. My package is `dopamine-official`.

## Snap Store

### Installation

Dopamine is available in the Snap store. So the installation is as simple as:

```
snap install dopamine
```

If you wish to install a manually downloaded snap package, the command is as follows (replace x.y.z with the correct version number):

```
snap install --dangerous Dopamine-x.y.z.snap
```

### Access to /media

I've added the `removable-media` plug to the Dopamine Snap configuration to allow access to `/media`. However, unlike the `home` plug, `removable-media` is not auto-connected by default. After installing your Dopamine snap, verify its connections:

```
snap connections dopamine
```

You should see:

```
removable-media  dopamine:removable-media  -  -
```

If it says `-`, it’s not connected yet. You'll have to connect it manually by running this command:

```
sudo snap connect dopamine:removable-media
```

Once you've done that, your Dopamine should be able to access `/media`.
