# FreeTube SilenceSkip

FreeTube SilenceSkip is an independent fork of [FreeTube](https://github.com/FreeTubeApp/FreeTube) for watching lectures, interviews and other videos with long pauses. It speeds up quiet passages and restores your playback speed when sound returns. It measures audio levels locally, so quiet speech and background noise can affect detection.

This branch keeps the v7 player controls and playback logic. It reuses audio buffers and reduces graph calculations. Battery savings have not been measured.

[Player controls](#player-controls) · [Reading the graph](#reading-the-graph) · [Build and test](#build-and-test) · [Original FreeTube documentation](#original-freetube-documentation) · [License](#license)

## Distribution status

This independent, AI-assisted fork builds Linux and Windows x64 packages from `main`. Version `0.26.1-skip.11` keeps the player from [01fa0e7](https://github.com/kahved/FreeTube-SilenceSkip/commit/01fa0e7cc74fb9ab35c414828d82a4f7cd3803c6). The new version format is `vX.Y.Z-skip.N`. Older builds that only recognize the former naming scheme require a manual upgrade.

[Build runs](https://github.com/kahved/FreeTube-SilenceSkip/actions/workflows/silenceskip.yml) · [Fork releases](https://github.com/kahved/FreeTube-SilenceSkip/releases) · [Privacy and verification](SECURITY.md) · [Changelog](CHANGELOG.md)

A release requires a successful Linux and Windows build, verified attestations and manual testing of both platforms. The workflow creates candidate artifacts only. The maintainer publishes the exact tested files and checksum lists manually after review.

## What changed in the code?

[Compare the fork with the original FreeTube snapshot](https://github.com/kahved/FreeTube-SilenceSkip/compare/44a95d82feaa29721946d5cfb4ffec750292f5f3...main). This comparison follows main. Use the commit link in a specific build report for a fixed comparison.

| Area | Changes and source |
| --- | --- |
| Playback | [Player integration](src/renderer/components/FtShakaVideoPlayer/FtShakaVideoPlayer.vue) attaches the monitor and restores speed when playback stops. The [controller](src/renderer/helpers/silence/controller.js) checks the active track and buffered range before seeking. |
| Audio analysis | [Live monitoring](src/renderer/helpers/silence/monitor.js) measures the playback track. A [worker](src/renderer/helpers/silence/worker.js) decodes supported DASH audio. The [DASH helper](src/renderer/helpers/player/utils.js) handles missing MIME types. |
| Controls | The [toolbar menu](src/renderer/components/FtShakaVideoPlayer/SilenceMenu.vue) changes [saved preferences](src/renderer/store/modules/settings.js). The [graph](src/renderer/components/FtShakaVideoPlayer/SilenceGraph.vue) distinguishes playback speed changes from confirmed jumps. English and Turkish labels are included. |
| Installation | [Packaging](_scripts/build-silenceskip.mjs) gives the fork its own artifacts. The [desktop app](src/main/index.js) leaves the standard FreeTube protocol handler in place. |
| Updates | [Release checks](src/renderer/helpers/silence/releases.js) and [download links](src/renderer/views/About/About.vue) point to this fork. The [app](src/renderer/App.vue) displays release notes as plain text. |
| Distribution | The [workflow](.github/workflows/silenceskip.yml) runs tests, builds four packages, checks SHA-256 and verifies the signed provenance bundle against the workflow, main branch and source commit. |

## Check a download

Open a successful [main build](https://github.com/kahved/FreeTube-SilenceSkip/actions/workflows/silenceskip.yml?query=branch%3Amain). The run summary lists the exact source commit, changes from upstream, SHA-256 values and signed record. Linux artifacts contain an AppImage and DEB. Windows artifacts contain setup and portable executables. Extract the ZIP before comparing hashes.

A GitHub Actions attestation records which workflow produced the files. GitHub does not review or approve the application through this process. See [verification commands](SECURITY.md#verify-a-candidate).

## Getting started

Use the **FreeTube SilenceSkip** Linux x86-64 AppImage built from this branch. Official FreeTube downloads do not include these controls. SilenceSkip uses a separate application profile from standard FreeTube. Other SilenceSkip builds can share this profile.

1. Make the AppImage executable in your file manager and launch it.
2. Play a recorded video with sound enabled. Open the waveform button in the video player toolbar.
3. Enable **Skip silence**. Leave direct jumping off while you tune the threshold.
4. Watch a pause followed by speech. If quiet words speed up, lower the threshold toward −50 dBFS. If background noise keeps the player at normal speed, raise it gradually.

## Player controls

| Control | Default | What it changes |
| --- | --- | --- |
| Skip silence | Off | Enables automatic playback changes. Opening the panel alone lets you inspect the signal. |
| Silence threshold | −35 dBFS | Levels below this line count as quiet. |
| Minimum silence duration | 300 ms | Shorter pauses are ignored. Live analysis waits for this much uninterrupted quiet before accelerating. |
| Playback speed during silence | 4× | Target speed during a quiet passage. Normal playback resumes when sound returns. |
| Jump over pre-analyzed silence | Off | Seeks across a confirmed quiet range when the destination is buffered and seeking is available. |

## Reading the graph

The white line marks the current playback position. The graph spans three seconds on each side, with **60 bars of 100 ms** each. Each bar shows the peak measured level in that interval. The level readout follows the latest sample. The yellow line shows the threshold.

- Blue bars are below the threshold. Green bars are at or above it.
- Orange marks a confirmed jump. Purple marks accelerated playback.
- Dark placeholders indicate missing data. They do not count as silence.

### When preview is unavailable

Legacy playback uses live measurement. The right side may stay empty because future audio is unavailable. In v7, live detection needs an above-threshold sample after startup or a reset. An initially silent video can therefore stay at normal speed until the first audible passage.

DASH can provide lookahead when compatible WebM/Opus or MP4/AAC audio segments are available. Direct jumps require this analysis. Live streams are excluded. This branch does not make additional Legacy preview downloads.

## Build and test

The Linux build was tested with Node.js 24 and pnpm 11. Run these commands from a terminal with Git installed.

```sh
git clone --branch main https://github.com/kahved/FreeTube-SilenceSkip.git
cd FreeTube-SilenceSkip
pnpm install --frozen-lockfile
node --test tests/silence.test.mjs tests/release.test.mjs
pnpm run pack
node _scripts/build-silenceskip.mjs
```

Linux produces an AppImage and DEB. On Windows the same script builds an installer and a portable executable. Packages are written to `build/`. The [silence helpers](src/renderer/helpers/silence/) handle measurement and playback decisions. The [player components](src/renderer/components/FtShakaVideoPlayer/) contain the controls and graph. See the [tests](tests/silence.test.mjs) for expected behavior.

For a SilenceSkip-specific bug, include the build version, playback format, threshold, minimum duration and a timestamp that reproduces the problem. Report fork-specific problems to the fork maintainer. The issue, download and donation links below belong to the upstream project.

## Original FreeTube documentation

The following sections describe the original FreeTube application, supported platforms, project resources and license.

<p align="center">
 <img alt="" src="/_icons/logoColor.svg" width=500 align="center">
</p>

FreeTube is an open source desktop YouTube player built with privacy in mind.
Use YouTube without advertisements and prevent Google from tracking you with their cookies and JavaScript.
Available for Windows (10 and later), Mac (macOS 13 and later) & Linux thanks to Electron.

<p align="center"><a href="https://github.com/FreeTubeApp/FreeTube/releases">Download FreeTube</a></p>
<p align="center">
  <a href="https://github.com/FreeTubeApp/FreeTube/actions/workflows/build.yml">
    <img alt='Build status' src="https://github.com/FreeTubeApp/FreeTube/actions/workflows/build.yml/badge.svg?branch=development" />
  </a>
  <a href="https://hosted.weblate.org/engage/free-tube/">
    <img src="https://hosted.weblate.org/widgets/free-tube/-/svg-badge.svg" alt="Translation status" />
  </a>
</p>

<hr>
<p align="center"><a href="#screenshots">Screenshots</a> &bull; <a href="#how-does-it-work">How does it work?</a> &bull; <a href="#features">Features</a> &bull; <a href="#download-links">Download Links</a> &bull; <a href="#contributing">Contributing</a> &bull; <a href="#localization">Localization</a> &bull; <a href="#contact">Contact</a> &bull; <a href="#donate">Donate</a> &bull; <a href="#license">License</a></p>
<p align="center"><a href="https://freetubeapp.io/">Website</a> &bull; <a href="https://docs.freetubeapp.io/">Documentation</a> &bull; <a href="https://docs.freetubeapp.io/faq/">FAQ</a> &bull; <a href="https://github.com/FreeTubeApp/FreeTube/discussions">Discussions</a></p>
<hr>

> [!NOTE] 
> FreeTube is currently in Beta. While it should work well for most users, there are still bugs and missing features that need to be addressed.
>
> If you have an idea or if you found a bug, please submit a [GitHub issue](https://github.com/FreeTubeApp/FreeTube/issues/new/choose) so that we can track it.  Please [search the existing issues](https://github.com/FreeTubeApp/FreeTube/issues?q=is%3Aissue+sort%3Arelevance-desc) before submitting to prevent duplicates!

## Screenshots
| The main FreeTube window                                                                         |
|--------------------------------------------------------------------------------------------------|
| ![](https://raw.githubusercontent.com/FreeTubeApp/FreeTubeApp.io/master/src/images/FreeTube1.png)|

| Watching a video                                                                                 |
|--------------------------------------------------------------------------------------------------|
| ![](https://raw.githubusercontent.com/FreeTubeApp/FreeTubeApp.io/master/src/images/FreeTube2.png)|

| Settings                                                                                         |
|--------------------------------------------------------------------------------------------------|
| ![](https://raw.githubusercontent.com/FreeTubeApp/FreeTubeApp.io/master/src/images/FreeTube3.png)|

## How does it work?
FreeTube uses a built in extractor to grab and serve data / videos. The [Invidious API](https://github.com/iv-org/invidious) can also optionally be used. FreeTube does not use any official APIs to obtain data. While YouTube can still see your video requests, it can no
longer track you using cookies or JavaScript. Your subscriptions, playlists and history are stored locally on your computer and never sent out.

> [!IMPORTANT]  
> Using a VPN or Tor is highly recommended to hide your IP while using FreeTube.

## Features
* Watch videos without ads
* Use YouTube without Google tracking you using cookies and JavaScript
* Two extractor APIs to choose from (Built in or Invidious)
* Subscribe to channels without an account
* Connect to an externally setup proxy such as Tor
* View and search your local subscriptions, playlists and history
* Organize your subscriptions into "Profiles" to create a more focused feed
* Export & import subscriptions
* YouTube Trending
* YouTube Chapters
* Most popular videos page based on the set Invidious instance
* SponsorBlock
* DeArrow
* Open videos from your browser directly into FreeTube (with extension)
* Watch videos using an external player
* Full Theme support
* Make a screenshot of a video
* Multiple windows
* Mini Player (Picture-in-Picture)
* Keyboard shortcuts
* Option to show only family friendly content
* Show/hide functionality or elements within the app using the distraction free settings
* View channel posts

### Browser Extensions
The following extensions open YouTube links directly in FreeTube:

- [LibRedirect](https://libredirect.manerakai.com/)
- [RedirectTube](https://github.com/MStankiewiczOfficial/RedirectTube)

LibRedirect automatically redirect YouTube links to FreeTube.
> [!IMPORTANT]
> To ensure proper functionality, select FreeTube as Frontend in the Services settings of the extension.

RedirectTube, doesn’t automatically open YouTube links in FreeTube (although this feature can be enabled in the settings). Instead, it adds buttons to the toolbar and context menu, which you can click to open videos in FreeTube manually.

- Download LibRedirect from [Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/libredirect/) (for Firefox based-browsers) or [developer's website](https://libredirect.manerakai.com/download_chromium.html) (for Chrome and Chromium-based browsers).

- Download RedirectTube from [Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/redirecttube/) (for Firefox based-browsers) or [Chrome Web Store](https://chromewebstore.google.com/detail/redirecttube/jpbaggklodpddjcadlebabhiopjkjfjh) (for Chrome and Chromium-based browsers).

> [!NOTE]
> These extensions do not work on Linux portable builds!
>
> If you have issues with the extension working with FreeTube, please create an issue in this repository instead of the extension repository.

## Download Links
### Official Downloads

> [!CAUTION]
> FreeTube is only supported on Windows 10 and later, macOS 13 and above, and various Linux distributions. Installing it on unsupported systems may result in unexpected issues.

* [GitHub Releases](https://github.com/FreeTubeApp/FreeTube/releases)

* [FreeTube Website](https://freetubeapp.io/#download)

* Flatpak on Flathub: [Download](https://flathub.org/apps/details/io.freetubeapp.FreeTube) and [Source Code](https://github.com/flathub/io.freetubeapp.FreeTube)

#### Automated Builds (Nightly / Weekly)
> [!WARNING]
> Use these builds at your own risk. These are pre-release versions and are only intended for people that want to test changes early and are willing to accept that things could break from one build to another. 

Builds are automatically created from changes to our development branch via [GitHub Actions](https://github.com/FreeTubeApp/FreeTube/actions?query=workflow%3ABuild).

The first build with a green check mark is the latest build.  

> [!IMPORTANT]
> You will need to have a GitHub account to download these builds.

### Projects maintained by individual FreeTube team members
* Homebrew FreeTube (Apple Silicon only): [Install](https://github.com/PikachuEXE/homebrew-FreeTube)

* FreeTubeAndroid (FreeTube port for Android and PWA): [Download](https://github.com/MarmadileManteater/FreeTubeAndroid/releases) and [Source Code](https://github.com/MarmadileManteater/FreeTubeAndroid)

> [!IMPORTANT]
> These projects are related to FreeTube and are maintained by individual members of the FreeTube team. While they are not part of the main FreeTube project, they may be useful to FreeTube users. There may be issues when using these projects compared to the official builds. Any issues specific to these builds should be reported to their respective maintainers. Make sure you always try an [official download](https://github.com/freetubeapp/freetube/#official-downloads) before reporting your issue to us!

## Contributing
Thank you very much to the [People and Projects](https://docs.freetubeapp.io/credits/) that make FreeTube possible!

If you like to get your hands dirty and want to contribute, we would love to
have your help.  Send a pull request and someone will review your code. 

> [!IMPORTANT]
> Please follow the [Contribution Guidelines](https://github.com/FreeTubeApp/FreeTube/blob/development/CONTRIBUTING.md) before sending your pull request.

## Localization
<a href="https://hosted.weblate.org/engage/free-tube/">
<img src="https://hosted.weblate.org/widgets/free-tube/-/287x66-grey.png" alt="Translation status" />
</a>

We are actively looking for translations!  We use [Weblate](https://hosted.weblate.org/engage/free-tube/) to make it easy for translators to get involved.  Click on the badge above to learn how to get involved.

For the Linux Flatpak, the desktop entry comment string can be translated at our [Flatpak repository](https://github.com/flathub/io.freetubeapp.FreeTube/blob/master/io.freetubeapp.FreeTube.desktop).

## Contact
If you ever have any questions, feel free to ask it on our [Discussions](https://github.com/FreeTubeApp/FreeTube/discussions) page.  Alternatively, you can join our [Matrix Space](https://matrix.to/#/#freetubeapp:matrix.org).  

> [!IMPORTANT]
> Don't forget to check out the [rules](https://docs.freetubeapp.io/community/matrix/) before joining.

## Donate
If you enjoy using FreeTube, you're welcome to leave a donation using the following method.  

* Bitcoin Address: `1Lih7Ho5gnxb1CwPD4o59ss78pwo2T91eS`

While your donations are much appreciated, only donate if you really want to.  Donations are used for keeping the website up and running and eventual code signing costs. 

> [!TIP]
> If you are using the Invidious API then we recommend that you donate to the instance that you use. You can also donate to the [Invidious team](https://invidious.io/donate/) or the [Local API developer](https://github.com/sponsors/LuanRT).

## License
[![GNU AGPLv3 Image](https://www.gnu.org/graphics/agplv3-155x51.png)](https://www.gnu.org/licenses/agpl-3.0.html)  

FreeTube is Free Software: You can use, study share and improve it at your
will. Specifically you can redistribute and/or modify it under the terms of the
[GNU Affero General Public License](https://www.gnu.org/licenses/agpl-3.0.html) as
published by the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.  
