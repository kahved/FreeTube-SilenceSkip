# FreeTube SilenceSkip + Tabs

> [!NOTE]
> **AI-assisted development** — [kahved](https://github.com/kahved) maintains this fork. OpenAI’s ChatGPT and Codex generated and revised substantial parts of the SilenceSkip and Tabs code, tests, and build workflows. This disclosure covers the changes made in this fork.

[Download](https://github.com/kahved/FreeTube-SilenceSkip-Tabs/releases/latest) · [All code changes](https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main) · [Build from source](#build-from-source) · [Builds](https://github.com/kahved/FreeTube-SilenceSkip-Tabs/actions/workflows/silenceskip.yml) · [Verify downloads](SECURITY.md#verify-a-candidate)

Browse in **[Tabs](#tabs-experimental)** while a video plays, and use **[SilenceSkip](#silenceskip)** to speed through quiet pauses automatically.

### Tabs (experimental)

![Tab bar illustration showing audio playing in a background tab, an active search tab and the new tab button](docs/tabs.svg)

Keep a video playing in one tab while you search or browse a channel in another. Starting a second video pauses the first. Each tab has its own navigation history.

| Action | Mouse or keyboard |
| --- | --- |
| Open a tab | **+** or **Ctrl+T** |
| Open a link in the background | Middle-click or **Ctrl+click** an internal link |
| Switch tabs | **Ctrl+Tab** or **Ctrl+Shift+Tab** |
| Close or reopen a tab | **×** or **Ctrl+W** to close, **Ctrl+Shift+T** to reopen |
| Organize tabs | Drag to reorder or right-click for more actions |

On macOS, use Command for the letter shortcuts.

<details>
<summary>Memory, session restore and privacy</summary>

Up to 20 tabs can stay open. Unvisited pages load on first selection. Inactive pages without playback unload after 15 minutes and reload when selected.

When watch and search history are both enabled, the app saves open page addresses, scroll offsets and playback positions locally for the next launch. Disabling either history clears the saved tab session.

</details>

### SilenceSkip

![Example video in Shaka Player with the SilenceSkip toolbar button, audio graph, threshold, minimum duration, speed and jump controls](docs/silence-player.png)

**Skip silence** is on by default for new profiles. Open the **waveform button** in the player toolbar to turn it off or adjust the settings. **Mute during speed-up** is optional and starts off. The panel shows estimated time saved for this playback and across sessions. Turn on **Auto threshold** to adapt to the audio, or leave it off for manual control.

### What changed?

- [Tabs](src/renderer/tabs/) — manages the tab bar, navigation history and session restore.
- [Player menu](src/renderer/components/FtShakaVideoPlayer/SilenceMenu.vue) — adds a level graph and controls for the threshold, minimum pause and speed.
- [Audio analysis](src/renderer/helpers/silence/) — detects quiet passages locally and can jump over pre-analyzed silence.
- [Packaging](_scripts/build-silenceskip.mjs) — builds a separate app for Linux and Windows.

### Tabs and SilenceSkip file map

<details>
<summary><strong>51 files</strong> · 33 added · 18 modified</summary>

Compared with [FreeTube at `3aa69f1`](https://github.com/FreeTubeApp/FreeTube/tree/3aa69f164441bb432d7410b0e27b81e2119bb0ac). Unchanged files are omitted.

🔵 **Added** · 🟧 **Modified**

Expand a folder and select a filename to view its source on `main`. **Diff** shows how a modified file differs from FreeTube. [View all changes](https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main).

<ul>
<li><details><summary><strong>.github/workflows/</strong> (2)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/.github/workflows/silenceskip.yml"><code>silenceskip.yml</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/.github/workflows/upstream-check.yml"><code>upstream-check.yml</code></a></li>
</ul>
</details></li>
<li><details><summary><strong>_scripts/</strong> (3)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/_scripts/build-silenceskip.mjs"><code>build-silenceskip.mjs</code></a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/_scripts/ebuilder.config.mjs"><code>ebuilder.config.mjs</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-53bf028a60ad88cf600094808de277ef11cac5661f936fbab0590b6c1544d8df">Diff</a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/_scripts/upstream-check.mjs"><code>upstream-check.mjs</code></a></li>
</ul>
</details></li>
<li><details><summary><strong>docs/</strong> (3)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/docs/silence-player.png"><code>silence-player.png</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/docs/silence-skip.svg"><code>silence-skip.svg</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/docs/tabs.svg"><code>tabs.svg</code></a></li>
</ul>
</details></li>
<li><details><summary><strong>src/</strong> (32)</summary>
<ul>
<li><details><summary><strong>main/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/main/index.js"><code>index.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-f4ca67281c6be819c2166841d7631ffd5316d4c3a3b40e01a512c4113a537b2c">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>renderer/</strong> (31)</summary>
<ul>
<li><details><summary><strong>components/</strong> (7)</summary>
<ul>
<li><details><summary><strong>FtShakaVideoPlayer/</strong> (6)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/FtShakaVideoPlayer.css"><code>FtShakaVideoPlayer.css</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-e777e01816436c2d6b3db13f462968037dc25fc9eda34ed3ab6af66d01fbe487">Diff</a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/FtShakaVideoPlayer.vue"><code>FtShakaVideoPlayer.vue</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-4708562f09a1793465c3555180b53f2c72781f06906916be74c679f55cf23922">Diff</a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/SilenceGraph.css"><code>SilenceGraph.css</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/SilenceGraph.vue"><code>SilenceGraph.vue</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/SilenceMenu.css"><code>SilenceMenu.css</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/FtShakaVideoPlayer/SilenceMenu.vue"><code>SilenceMenu.vue</code></a></li>
</ul>
</details></li>
<li><details><summary><strong>TopNav/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/components/TopNav/TopNav.vue"><code>TopNav.vue</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-6a950248a3dd1d354d7388d5071f93419f6a3f9420e2b8dbb9fcfba79e72938d">Diff</a></li>
</ul>
</details></li>
</ul>
</details></li>
<li><details><summary><strong>helpers/</strong> (12)</summary>
<ul>
<li><details><summary><strong>api/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/api/local.js"><code>local.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-1aca19457989280a5e13502e407ffcdf56d19e2f218256e5ab0c7487d5a73f39">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>player/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/player/utils.js"><code>utils.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-d0581b34e6c8a2346dee760597f6b637c9c264209e63665156e4479336e81a3d">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>silence/</strong> (10)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/aac.js"><code>aac.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/buffer.js"><code>buffer.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/controller.js"><code>controller.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/detector.js"><code>detector.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/metrics.js"><code>metrics.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/monitor.js"><code>monitor.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/releases.js"><code>releases.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/timeline.js"><code>timeline.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/track.js"><code>track.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/helpers/silence/worker.js"><code>worker.js</code></a></li>
</ul>
</details></li>
</ul>
</details></li>
<li><details><summary><strong>store/modules/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/store/modules/settings.js"><code>settings.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-ef55248451a73d0a2680edeb9d5bbd8a6d0a3deaa89406c100d29fef7a45e497">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>tabs/</strong> (6)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/TabPane.vue"><code>TabPane.vue</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/Workspace.css"><code>Workspace.css</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/Workspace.vue"><code>Workspace.vue</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/navigation.js"><code>navigation.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/session.js"><code>session.js</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/tabs/workspace.js"><code>workspace.js</code></a></li>
</ul>
</details></li>
<li><details><summary><strong>views/</strong> (3)</summary>
<ul>
<li><details><summary><strong>About/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/views/About/About.vue"><code>About.vue</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-9c4eaa0c7dbd86efdb4cf53bc82be3946b27ea7abb95593f5ddb2869f760b34d">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>Settings/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/views/Settings/Settings.vue"><code>Settings.vue</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-6782f8d5850ed5cb466383517b9a2c7c77734345658106eb79bc72b7566276b6">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>Watch/</strong> (1)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/views/Watch/Watch.js"><code>Watch.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-74bc367e2058e8d53834d9259bb5ac7d1daa4a57f30e9a3e465d0e31855dba7e">Diff</a></li>
</ul>
</details></li>
</ul>
</details></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/App.vue"><code>App.vue</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-ced5b2ce0d644f14fe87ef3e1da631789e049b0d092e6c7343ab1dbc6386ed48">Diff</a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/src/renderer/main.js"><code>main.js</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-43327789717151c5eebf012234fc09eb7ebc33e2f54128b1e0029d465d35a58f">Diff</a></li>
</ul>
</details></li>
</ul>
</details></li>
<li><details><summary><strong>static/locales/</strong> (2)</summary>
<ul>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/static/locales/en-US.yaml"><code>en-US.yaml</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-4eaadcc25bfbd7ab1ba912e36d5e1bcbab346cab59546a970df7546d5fb7a145">Diff</a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/static/locales/tr.yaml"><code>tr.yaml</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-fec1e36675244df55633b06011a7f901117cfebe9d526707583f9e2352a6f376">Diff</a></li>
</ul>
</details></li>
<li><details><summary><strong>tests/</strong> (4)</summary>
<ul>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/tests/release.test.mjs"><code>release.test.mjs</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/tests/silence.test.mjs"><code>silence.test.mjs</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/tests/tabs.test.mjs"><code>tabs.test.mjs</code></a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/tests/upstream-check.test.mjs"><code>upstream-check.test.mjs</code></a></li>
</ul>
</details></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/CHANGELOG.md"><code>CHANGELOG.md</code></a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/README.md"><code>README.md</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-b335630551682c19a781afebcf4d07bf978fb1f8ac04c6bf87428ed5106870f5">Diff</a></li>
<li>🔵 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/SECURITY.md"><code>SECURITY.md</code></a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/eslint.config.mjs"><code>eslint.config.mjs</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-9601a8f6c734c2001be34a2361f76946d19a39a709b5e8c624a2a5a0aade05f2">Diff</a></li>
<li>🟧 <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/blob/main/package.json"><code>package.json</code></a> · <a href="https://github.com/kahved/FreeTube-SilenceSkip-Tabs/compare/3aa69f164441bb432d7410b0e27b81e2119bb0ac...main#diff-7ae45ad102eab3b6d7e7896acd08c427a9b25b346470d7bc6507b6481575d519">Diff</a></li>
</ul>

</details>

### Build from source

Package filenames show the FreeTube version first and the SkipTabs revision second, for example `FreeTube-0.26.1-SkipTabs-18-amd64.deb`.

<details>
<summary><strong>Build on Linux or Windows, or use GitHub Actions in your fork</strong></summary>

Use Git, Node.js 24.23.0 and pnpm 11.29.1 on an x64 machine to match [the build workflow](.github/workflows/silenceskip.yml).

```sh
git clone https://github.com/kahved/FreeTube-SilenceSkip-Tabs.git
cd FreeTube-SilenceSkip-Tabs
```

Stay on `main` for the latest changes. To build a specific release, run `git switch --detach v0.26.1-skip.16` (replace the tag as needed) before installing dependencies.

```sh
pnpm install --frozen-lockfile
pnpm exec eslint "tests/**/*.mjs"
node --test "tests/**/*.test.mjs"
pnpm run build:silenceskip
```

On older tags such as `v0.26.1-skip.15`, replace the last command with these two steps.

```sh
pnpm run pack
node _scripts/build-silenceskip.mjs
```

| Build host | Files in `build/` |
| --- | --- |
| Windows x64 | Portable ZIP |
| Linux x86_64 | AppImage and Debian package |

**Build both platforms in your fork** — Enable Actions, open **Actions → SilenceSkip verification → Run workflow**, select `main` and leave **Publish** unchecked. Download the two `packages-*` artifacts from the completed run. Publishing and release attestations are restricted to the maintainer’s repository.

</details>

---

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
