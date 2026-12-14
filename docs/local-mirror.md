# 在本机查询历史跳过标注

想用自己的电脑提供历史片段查询，可以将匿名标注包加载到本机服务。扩展按 BV 号和分 P 的 CID 取回区间，时间轴与跳过规则仍由扩展处理。服务绑定到 `127.0.0.1`，没有公网地址、注册或自动同步步骤。B 站视频本身仍需正常联网播放。

## 在扩展里直接使用

只需要在断网或限流时继续跳过已有片段，可以在扩展设置的「实验功能 → 缓存管理」直接导入匿名 ZIP。无需启动本机服务。社区服务正常返回空列表时，以线上结果为准。

## 启动服务

1. 下载本仓库源码以及[匿名标注发行包](https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-2026-12-12)中的 `public-skip-segments-2026-12-12.zip`，保留 ZIP 原样。
2. 在包含 `scripts`、`worker` 的仓库根目录打开终端，用 Python 3 启动服务。将最后一个参数换成 ZIP 的实际路径。

   ```sh
   python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip"
   ```

3. 终端显示 `389978 segments ready` 后，将 **`http://127.0.0.1:8765/readonly`** 填入扩展的「设置 → 其他 → 服务器节点」首选服务器，保存并允许访问本机地址。关闭测试服务器开关，刷新视频页。
4. 可在浏览器打开 [就绪状态](http://127.0.0.1:8765/readonly/api/ready) 或[节点统计](http://127.0.0.1:8765/readonly/api/stats)。[示例分 P](http://127.0.0.1:8765/readonly/api/segments?bv=BV1111wBbE2a&cid=33644743260) 包含从 127.066 秒到 163.881 秒的赞助区间。也可以直接在[在线节点测速页](https://bsbc.pages.dev/n/)检测本机节点延迟。如果端口被占用，启动时加 `--port 8766`，并将扩展地址改为相同端口。

停止服务时按 **Ctrl+C**。要恢复联网贡献，使用首选服务器旁的「重置」，然后刷新视频页。

## 局域网 / NAS 与第三方客户端

- 如需在同一局域网或 NAS 上为多台设备提供只读查询，可传入 `--host 0.0.0.0`（例如 `python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip" --host 0.0.0.0 --port 8765`），客户端填写 `http://<NAS局域网IP>:8765/readonly`。仅建议在可信内网使用。浏览器还需允许访问该地址。Firefox 版的自定义节点仅开放 HTTPS，需为镜像配置 HTTPS，或直接在扩展中导入 ZIP。
- 服务同时兼容 `/readonly/api/...` 与根路径 `/api/...`（含 `/api/ready`、`/api/stats`、`/api/segments?bv=...&cid=...` 以及按 4 位 SHA-256 前缀查询的 `/api/skipSegments/<prefix>`），方便各类客户端接入。

## 数据与支持范围

- 启动时验证 ZIP 的 SHA-256，再用仓库内的数据库结构建立内存索引。支持 2026-12-12（389,978 条）与 2026-11-22（389,835 条）两份匿名发行包，按文件内容识别版本。服务只读取 BV、CID、起止时间与分类。关闭进程即释放索引，重启时重新读取 ZIP。
- 快照有的分 P 会返回对应片段，未收录的分 P 返回空列表。本机服务支持读取、就绪检查、汇总计数、前缀查询和许可查询；提交、投票、搬运绑定及社区统计需使用社区服务器。
- 数据由 BilibiliSponsorBlock / 小电视空降助手及其社区贡献者提供，按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 分发。发行包附来源说明和校验文件。本机服务的 `/readonly/license` 也可查看署名及来源。

## Local setup / 本機使用 / ローカルでの利用

**English.** Download the anonymous snapshot ZIP linked above. From the project root, run the Python command in step 2 (add `--host 0.0.0.0` for LAN/NAS sharing). Set your extension’s primary server to `http://127.0.0.1:8765/readonly` (or your LAN IP), save, and refresh the video tab. Supports `/api/ready`, `/api/stats`, `/api/segments`, and `/api/skipSegments/<prefix>`. You can also test latency on the [speedtest page](https://bsbc.pages.dev/en/n/). To submit or vote, reset the primary server.

**繁體中文。** 從上方發行頁下載匿名標註 ZIP，在專案根目錄執行步驟 2 的 Python 指令（區域網路或 NAS 可加 `--host 0.0.0.0`）。將擴充功能的首選伺服器設為 `http://127.0.0.1:8765/readonly`，儲存後重新整理影片分頁，亦可於[節點測速頁](https://bsbc.pages.dev/zh-TW/n/)實測延遲。支援 `/api/ready`、`/api/stats`、`/api/segments` 與 `/api/skipSegments/<prefix>`；如需提交或投票，請重設首選伺服器。

**日本語。** 上記の配布ページから匿名データの ZIP を取得し、プロジェクトのルートで手順 2 のコマンドを実行します（LAN / NAS 共有時は `--host 0.0.0.0` を指定）。拡張機能の優先サーバーに `http://127.0.0.1:8765/readonly` を設定し、保存後に動画タブを更新してください。[ノード速度測定](https://bsbc.pages.dev/ja/n/)からも応答時間を確認できます。`/api/ready`、`/api/stats`、`/api/segments`、`/api/skipSegments/<prefix>` に対応しています。投稿・投票する場合は優先サーバーをリセットしてください。
