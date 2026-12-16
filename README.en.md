<p align="center">
  <img src="public/icons/IconSponsorBlocker256px.png" width="96" height="96" alt="BilibiliSponsorBlock Community" />
</p>

<h1 align="center">BilibiliSponsorBlock · Community</h1>

<p align="center">
  Automatically skip community-marked sponsors, intros, outros, and interaction prompts on Bilibili, with fast-forward playback, per-uploader intro/outro rules, one-click undo, and local mirror support.
</p>

<p align="center">
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Chrome%20Store-Install-215e50?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Web Store" /></a>
  <a href="https://bsbc.pages.dev/fx"><img src="https://img.shields.io/badge/Firefox%20AMO-Install-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox Add-ons" /></a>
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Microsoft%20Edge-Install-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="Microsoft Edge" /></a>
  <a href="https://yingluom.github.io/r/"><img src="https://img.shields.io/badge/Offline%20ZIP-Chrome%20%2F%20Edge%20%2F%20Firefox-316c60?style=flat-square" alt="Offline ZIPs" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-486159?style=flat-square" alt="GPL-3.0" /></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>English</b> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://yingluom.github.io/en/">Website</a> ·
  <a href="https://bsbc.pages.dev/v">Demo</a> ·
  <a href="https://yingluom.github.io/en/c/">Stats</a> ·
  <a href="https://bsbc.pages.dev/s">Leaderboard</a> ·
  <a href="https://yingluom.github.io/en/n/">Speedtest</a> ·
  <a href="https://yingluom.github.io/en/u/">Status</a> ·
  <a href="https://bsbc.pages.dev/f">Report Issue</a>
</p>

---

## 1. Install

| Browser | Install | Updates & Notes |
| --- | --- | --- |
| **Chrome** | [**Add to Chrome**][ch] | Store updates automatically; refresh Bilibili tabs after installing. |
| **Firefox** | [**Add to Firefox**][fx] | Works on Firefox Desktop 140+ and Android 142+, auto-updated. |
| **Edge** | [**Install via Chrome Store**][ch] · [Edge ZIP][release] | Desktop Edge installs directly from the Chrome Store, or use `Edge-*.zip` from Releases. |
| **Offline ZIP** | [Chrome ZIP][chrome] · [Releases][release] | Extract to a fixed folder and load unpacked; overwrite and click **Reload** to update without uninstalling. |

Browsers update store installations after the store reviews each release. For manual installs, choose daily or weekly checks in Settings, or turn reminders off. Download the Chrome or Edge ZIP that matches your original package. See [Compatibility][compat].

> **Adapted Third-Party Clients**: [yzhao-iop/PiliPlus](https://github.com/yzhao-iop/PiliPlus) (mobile / Flutter) is independently maintained by a community contributor and integrates with the community backend (not an official build of this repository).

---

## 2. UI & Features

> **Development preview after 1.0.7.3** — Select the magnifying glass in Settings and search for “offline”, “connections” or “shortcuts”. Use ↑ ↓ to select, Enter to jump and Esc to close. Searches stay on your device. Offline imports show how many duplicates were removed. If a row is invalid, the extension identifies the first affected line and keeps your previous data.

Try the [sample marked video][demo] (starts at `0:47`, skips around `0:51` → `1:05`) or watch the [demo recording][demo-mp4] ([local MP4](docs/media/demo.mp4)).

- **Skip Notice**: Shows category, **Unskip (`Enter`)**, pauseable countdown, vote/edit controls, and **Hide**; overlapping notices stack cleanly.
  [![Player skip notice](docs/media/skip-notice.png)](docs/media/skip-notice.png)
- **Popup & Per-Uploader Rules**: Inspect video segments or expand **UP Intro / Outro** to skip a channel's fixed intro/outro seconds (saved locally, never sent to telemetry).
  <p><img src="docs/media/popup.png" alt="Extension popup and per-uploader intro/outro bar" width="340" /></p>
- **Settings** lets you choose how to handle each segment category, change timeline colors, manage creator rules and allowlists, and link reuploads.
  [![Extension settings](docs/media/settings.png)](docs/media/settings.png)
- [Community data](https://yingluom.github.io/en/c/) shows today's activity and all-time totals. Pick 7 or 14 days and choose **Export daily CSV** to save submissions, submitters, skips and minutes saved. Missing days have blank cells.
- [Service status](https://yingluom.github.io/en/u/) shows your connection alongside the last 48 server checks. [Speedtest][speedtest] contacts the default local mirror only when you select it.
  [![Project website](docs/media/website.png)](docs/media/website.png)

---

## 3. Node Speedtest & Local Mirror

- Import the [anonymous snapshot][archive] (389,978 segments) under **Settings → Experimental → Cache management**. It is used during outages and rate limits. An empty response from the live service takes precedence.
- **Speedtest & Batch Import**: Measure node latency at [Speedtest][speedtest], or paste multiple URLs / a `.json` feed under **Settings → Advanced → Server Nodes**.
- **Local / NAS Read-Only Mirror**: Download the [anonymous snapshot][archive] and run `python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip"` (add `--host 0.0.0.0 --port 8765` for LAN/NAS and point primary server to `http://<LAN-IP>:8765/readonly`). See [docs/local-mirror.md][mirror].

---

## 4. Troubleshooting & Privacy

- **Firefox submission errors.** For 403, enable community contributions in the popup. Older releases can report 502 even after authorization. Update to 1.0.7.3 or later and reload the video page.
- **Keep settings backups private.** They can include your community identity and local name. Only share anonymous segment data.
- **Still seeing the old ZIP version?** Open **Details** at `chrome://extensions` or `edge://extensions`. Overwrite the loaded folder containing `manifest.json`, select **Reload**, then refresh open Bilibili tabs.
- **Submissions dropped to zero after a move?** Keep the installation that still shows your contributions. Version 1.0.6 saved the community identity in the `OtherData` file, outside the main config. From 1.0.7 onward you can also export a fresh main config from the original installation. Back up the destination first, then import in the matching section.
- **Privacy**: Lookups send only BV ID and video part; local UP rules and the 1-hour offline cache never leave your device; skip counts send only segment IDs and can be disabled. See [Privacy][privacy].

### Restore just your identity or skip totals

The source branch adds **Settings → Backup → Move to another device**. If your version lacks this panel, use the steps above.

1. Export your identity on the original device. Save a separate backup of the destination, then choose **Check backup file**. You can also check older `OtherData` or `Config` files locally.
2. Use the same community server on both devices. Compare the file’s identity code with the original device, then select **Restore identity only**. Both installations can now refresh the same submissions, skips by others and time saved for others. Separate identities cannot be merged.
3. Your own skip totals come from browser settings. **Restore skip totals only** replaces them with the values in a main config after confirmation. The dedicated identity file omits these totals.

A nickname, comparison code or legacy user ID cannot recover a missing identity. Never post backup files or their contents in issues.

---

## 5. Build & Credits

Requires **Node.js 20+** (and Python 3 for mirror tests):

```sh
npm ci && npm run build:chrome && npm test
```

Built upon [hanydd/BilibiliSponsorBlock](https://github.com/hanydd/BilibiliSponsorBlock) and [SponsorBlock](https://github.com/ajayyy/SponsorBlock), independently maintained by the community.
[GPL-3.0](LICENSE) · [Worker License](worker/LICENSE) · [Data License](https://bsbc.pages.dev/l) · [Roadmap](ROADMAP.md) · [Compatibility](COMPATIBILITY.md)

[ch]: https://bsbc.pages.dev/ch
[fx]: https://bsbc.pages.dev/fx
[release]: https://github.com/yingluom/BilibiliSponsorBlock/releases
[chrome]: https://yingluom.github.io/d/
[demo]: https://bsbc.pages.dev/v
[demo-mp4]: https://yingluom.github.io/demo.mp4
[speedtest]: https://yingluom.github.io/en/n/
[archive]: https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-2026-12-12
[mirror]: https://bsbc.pages.dev/m
[compat]: https://bsbc.pages.dev/k
[privacy]: https://yingluom.github.io/en/privacy/
