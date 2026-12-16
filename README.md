<p align="center">
  <img src="public/icons/IconSponsorBlocker256px.png" width="96" height="96" alt="空降助手 · 社区版" />
</p>

<h1 align="center">空降助手 · 社区版</h1>

<p align="center">
  看 B 站时自动跳过社区标注的赞助广告、片头片尾与三连提醒，支持倍速快进、按 UP 主设置固定片头片尾、一键撤销和本地镜像。
</p>

<p align="center">
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Chrome%20%E5%95%86%E5%BA%97-%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85-215e50?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome 应用商店" /></a>
  <a href="https://bsbc.pages.dev/fx"><img src="https://img.shields.io/badge/Firefox%20AMO-%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox 附加组件商店" /></a>
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Microsoft%20Edge-%E4%B8%80%E9%94%AE%E5%AE%89%E8%A3%85-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="Microsoft Edge" /></a>
  <a href="https://yingluom.github.io/r/"><img src="https://img.shields.io/badge/%E7%A6%BB%E7%BA%BF%20ZIP-Chrome%20%2F%20Edge%20%2F%20Firefox-316c60?style=flat-square" alt="离线安装包" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-486159?style=flat-square" alt="GPL-3.0" /></a>
</p>

<p align="center">
  <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="https://yingluom.github.io/">官网</a> ·
  <a href="https://bsbc.pages.dev/v">试播视频</a> ·
  <a href="https://yingluom.github.io/c/">社区数据</a> ·
  <a href="https://bsbc.pages.dev/s">贡献排行</a> ·
  <a href="https://yingluom.github.io/n/">节点测速</a> ·
  <a href="https://yingluom.github.io/u/">服务状态</a> ·
  <a href="https://bsbc.pages.dev/f">反馈问题</a>
</p>

---

## 1. 安装

| 浏览器 | 安装方式 | 说明与更新 |
| --- | --- | --- |
| **Chrome** | [**添加至 Chrome**][ch] | 商店自动更新；安装后刷新 B 站标签页即可。 |
| **Firefox** | [**添加至 Firefox**][fx] | 支持桌面 140+ 与 Android 142+，商店自动更新。 |
| **Edge** | [**Chrome 商店一键安装**][ch] · [Edge ZIP][release] | 桌面版 Edge 可直接从 Chrome 商店安装；也可在发布页下载 `Edge-*.zip`。 |
| **离线 ZIP** | [Chrome ZIP][chrome] · [全部版本][release] | 解压到固定目录加载；覆盖同目录并点「重新加载」升级，勿先卸载。 |

商店版由浏览器自动更新。GitHub 发布后，商店仍需审核。手动版可在设置里选择每天或每周检查，也可以关闭提醒。更新时请下载与原安装包对应的 Chrome 或 Edge ZIP。详见[兼容性说明][compat]。

> **已适配第三方客户端**：由社区贡献者独立维护的 [yzhao-iop/PiliPlus](https://github.com/yzhao-iop/PiliPlus)（移动端 / Flutter）已接入社区版接口（非本仓库官方构建）。

---

## 2. 界面与功能

> **开发分支预览**（1.0.7.3 之后）　点设置页的放大镜，输入「离线」「测速」或「快捷键」。用 ↑ ↓ 选择，按 Enter 跳转，Esc 关闭。搜索只在本机进行。导入离线包后可查看去重数量，格式错误时会标出首个问题行并保留旧数据。

安装后可打开[试播示例视频][demo]（`0:47` 起播，约 `0:51` 自动跳至 `1:05`），或查看[操作录屏][demo-mp4]（[本地文件](docs/media/demo.mp4)）。

- **跳过提示条**：显示分类、撤销跳过（`Enter`）、倒计时、赞/踩/微调与「不再显示」，重叠片段自动堆叠。
  [![播放器跳过提示条](docs/media/skip-notice.png)](docs/media/skip-notice.png)
- **弹窗与 UP 主片头/片尾**：查看当前视频片段，展开「UP 片头 / 片尾」可为当前 UP 主设置固定跳过的片头、片尾秒数（仅存本地，不上报统计）。
  <p><img src="docs/media/popup.png" alt="扩展弹窗与 UP 主片头片尾快捷设置" width="340" /></p>
- **设置页**可按片段类型选择自动跳过、倍速播放或手动跳过，调整进度条颜色，管理 UP 主规则、白名单和搬运绑定。
  [![扩展设置页](docs/media/settings.png)](docs/media/settings.png)
- [社区数据](https://yingluom.github.io/c/)可查看今日和累计数据。选择 7 天或 14 天，点击「导出每日数据 CSV」即可保存每天的提交片段、提交者、跳过次数和节省分钟。未采集的日期留空。
- [服务状态](https://yingluom.github.io/u/)区分本机网络和最近 48 次服务端自检。[测速页][speedtest]勾选本机镜像后才会访问默认本地端口。
  [![项目官网](docs/media/website.png)](docs/media/website.png)

---

## 3. 节点测速与本地镜像

- 在「设置 → 实验功能 → 缓存管理」导入[匿名快照][archive]（389,978 条）。断网或限流时自动使用。在线查询明确返回空列表时，按线上结果处理。
- **节点测速与批量导入**：在[测速页][speedtest]实测延迟，或在「设置 → 其他 → 服务器节点」粘贴多行 URL / `.json` 清单批量导入并一键切换。
- **本地 / NAS 只读镜像**：下载[匿名标注快照][archive]并在仓库根目录运行 `python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip"`；局域网共享加 `--host 0.0.0.0 --port 8765`，在首选服务器填入 `http://<局域网IP>:8765/readonly`。详见[本机镜像说明][mirror]。

---

## 4. 常见问题与隐私

- **Firefox 提交失败**。403 时先在弹窗启用社区贡献。旧版即使授权也可能误报 502，升级到 1.0.7.3 或更新版本后刷新视频页再试。
- **请勿分享设置备份**。备份可包含社区身份和本地昵称。需要共享标注时，只分享匿名数据包。
- **覆盖 ZIP 后版本号没变？** 打开 `chrome://extensions` 或 `edge://extensions`，在「详细信息」核对加载目录。覆盖包含 `manifest.json` 的那一层，点「重新加载」，再刷新已打开的 B 站页面。
- **换设备后提交数变成 0？** 先保留仍能显示贡献的那份扩展。1.0.6 的主配置文件不含社区身份，请在原设备「备份/恢复 → 导入/导出所有其他数据」保存 `OtherData` 文件。1.0.7 起也可以从保有原身份的设备重新导出主配置。先备份目标设备，再在对应栏目导入。
- **隐私说明**：查询仅传 BV 号和分 P；本地 UP 主规则与断网 1 小时分 P 缓存不上报；跳过计数仅发片段编号且可在设置关闭。详见[隐私说明][privacy]。

### 只迁移社区身份或跳过记录

当前源码新增「设置 → 备份/恢复 → 跨设备迁移」。如果安装的版本还没有这个入口，请按上面的步骤操作。

1. 在原设备选择「导出社区身份」。在目标设备先备份自己的身份，再点「检查备份文件」。也可以直接检查旧版的 `OtherData` 或 `Config` 文件。检查只在本机进行。
2. 确认两端使用同一社区服务器，核对文件与原设备的身份核对码，再点「仅恢复社区身份」。刷新后，提交数、帮助他人跳过次数和节省时间来自同一份服务器记录。不同身份的贡献不会合并。
3. 「您已跳过」来自浏览器里的观看记录。需要时从主配置选择「仅恢复跳过记录」，确认新旧数值后覆盖，不会累加。专用身份文件不含这项记录。

如果只剩不含社区身份的备份，昵称、核对码和旧版用户 ID 都无法找回原贡献。请勿把备份文件或其中的内容发到 Issue。

---

## 5. 构建与致谢

需 **Node.js 20+**（镜像单测需 Python 3）：

```sh
npm ci && npm run build:chrome && npm test
```

基于 [hanydd/BilibiliSponsorBlock](https://github.com/hanydd/BilibiliSponsorBlock) 与 [SponsorBlock](https://github.com/ajayyy/SponsorBlock) 开发，按独立社区版维护。
[GPL-3.0](LICENSE) · [服务端协议](worker/LICENSE) · [数据许可](https://bsbc.pages.dev/l) · [维护清单](ROADMAP.md) · [兼容性](COMPATIBILITY.md)

[ch]: https://bsbc.pages.dev/ch
[fx]: https://bsbc.pages.dev/fx
[release]: https://github.com/yingluom/BilibiliSponsorBlock/releases
[chrome]: https://yingluom.github.io/d/
[demo]: https://bsbc.pages.dev/v
[demo-mp4]: https://yingluom.github.io/demo.mp4
[speedtest]: https://yingluom.github.io/n/
[archive]: https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-2026-12-12
[mirror]: https://bsbc.pages.dev/m
[compat]: https://bsbc.pages.dev/k
[privacy]: https://yingluom.github.io/p/
