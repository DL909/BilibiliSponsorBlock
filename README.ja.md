<p align="center">
  <img src="public/icons/IconSponsorBlocker256px.png" width="96" height="96" alt="空降助手 コミュニティ版" />
</p>

<h1 align="center">空降助手 · コミュニティ版</h1>

<p align="center">
  Bilibili のスポンサー区間・OP/ED・フォロー促しをコミュニティ情報で自動スキップ。倍速再生、投稿者別の固定 OP/ED、ワンクリック取り消し、ローカルミラーに対応。
</p>

<p align="center">
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Chrome%20%E3%82%B9%E3%83%88%E3%82%A2-%E3%82%A4%E3%83%B3%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AB-215e50?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome ウェブストア" /></a>
  <a href="https://bsbc.pages.dev/fx"><img src="https://img.shields.io/badge/Firefox%20AMO-%E3%82%A4%E3%83%B3%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AB-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox Add-ons" /></a>
  <a href="https://bsbc.pages.dev/ch"><img src="https://img.shields.io/badge/Microsoft%20Edge-%E3%82%A4%E3%83%B3%E3%82%B9%E3%83%88%E3%83%BC%E3%83%AB-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="Microsoft Edge" /></a>
  <a href="https://yingluom.github.io/r/"><img src="https://img.shields.io/badge/%E3%82%AA%E3%83%95%E3%83%A9%E3%82%A4%E3%83%B3%20ZIP-Chrome%20%2F%20Edge%20%2F%20Firefox-316c60?style=flat-square" alt="オフライン ZIP" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-486159?style=flat-square" alt="GPL-3.0" /></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.en.md">English</a> · <b>日本語</b>
</p>

<p align="center">
  <a href="https://yingluom.github.io/ja/">公式サイト</a> ·
  <a href="https://bsbc.pages.dev/v">動作デモ</a> ·
  <a href="https://yingluom.github.io/ja/c/">統計</a> ·
  <a href="https://bsbc.pages.dev/s">ランキング</a> ·
  <a href="https://yingluom.github.io/ja/n/">速度測定</a> ·
  <a href="https://yingluom.github.io/ja/u/">稼働状況</a> ·
  <a href="https://bsbc.pages.dev/f">不具合報告</a>
</p>

---

## 1. インストール

| ブラウザー | インストール | 更新と補足 |
| --- | --- | --- |
| **Chrome** | [**Chrome に追加**][ch] | ストア自動更新。導入後に Bilibili タブを再読み込みしてください。 |
| **Firefox** | [**Firefox に追加**][fx] | デスクトップ 140+ / Android 142+ 対応・自動更新。 |
| **Edge** | [**Chrome ストアから導入**][ch] · [Edge ZIP][release] | デスクトップ版 Edge は Chrome ストアから導入可。[Releases][release] に `Edge-*.zip` もあります。 |
| **オフライン ZIP** | [Chrome ZIP][chrome] · [全リリース][release] | 固定フォルダーへ展開して読み込み。更新時は削除せず同フォルダーに上書きして「再読み込み」。 |

ストア版は各ストアでの審査後にブラウザーが自動更新します。手動 ZIP 版では更新確認の頻度を毎日・毎週・オフから選べます。更新時は最初に導入したパッケージに合わせて Chrome 用または Edge 用の ZIP を選んでください。[互換性一覧][compat]もご覧ください。

> **連携済みサードパーティ製クライアント**：コミュニティ貢献者が独自に保守している [yzhao-iop/PiliPlus](https://github.com/yzhao-iop/PiliPlus)（モバイル / Flutter）がコミュニティ版 API に対応しています（本リポジトリの公式ビルドではありません）。

---

## 2. 画面と機能

> **開発版プレビュー**（1.0.7.3 より後の変更）　設定画面の虫眼鏡から「オフライン」「接続先」「ショートカット」などを検索できます。↑ ↓ で選択し、Enter で移動、Esc で閉じます。検索は端末内で完結します。オフラインデータの取り込み後は除外した重複件数が表示されます。形式に誤りがある場合は最初のエラー行を表示し、以前のデータを保持します。

[サンプル動画][demo]（`0:47` から再生し、`0:51` 付近で `1:05` へスキップ）や[操作動画][demo-mp4]（[ローカル MP4](docs/media/demo.mp4)）で動作を確認できます。

- **スキップ通知カード**：分類・取り消し（`Enter`）・一時停止可能なカウントダウン・評価／微調整・非表示を集約し、重複区間も重ねて表示します。
  [![スキップ通知カード](docs/media/skip-notice.png)](docs/media/skip-notice.png)
- **ポップアップ＆投稿者別 OP/ED**：区間一覧の確認に加え、「OP / ED ルール」から現在の投稿者の固定スキップ秒数を設定できます（端末内のみ保存、統計へは未送信）。
  <p><img src="docs/media/popup.png" alt="拡張機能ポップアップと投稿者別 OP/ED 設定" width="340" /></p>
- **設定画面**ではカテゴリごとの自動スキップや倍速再生、タイムラインの色を変更できます。投稿者別のルール、許可リスト、転載動画の関連付けも管理できます。
  [![設定画面](docs/media/settings.png)](docs/media/settings.png)
- [コミュニティ統計](https://yingluom.github.io/ja/c/) で本日分と累計を確認できます。7 日または 14 日を選び「日別 CSV を保存」を押すと、日ごとの投稿区間数、投稿者数、スキップ数、節約時間（分）を保存できます。未集計日は空欄です。
- [稼働状況](https://yingluom.github.io/ja/u/) では端末からの接続結果と直近 48 回のサーバー点検結果を別々に表示します。[速度測定][speedtest] で既定のローカルミラーに接続するのは、チェックを入れたときだけです。
  [![公式サイト](docs/media/website.png)](docs/media/website.png)

---

## 3. ノード速度測定とローカルミラー

- 「設定 → 実験機能 → キャッシュ管理」で[匿名スナップショット][archive]（389,978 件）を読み込めます。通信障害やアクセス制限の際に自動で利用します。サーバーが該当区間なしと回答した場合は、その結果を優先します。
- **速度測定と一括取り込み**：[速度測定ページ][speedtest]で遅延を計測、または「設定 → 詳細 → サーバーノード」に複数 URL や `.json` リストを貼り付けて一括追加・切替できます。
- **ローカル / NAS 読み取り専用ミラー**：[匿名スナップショット][archive]を取得し、`python scripts/local_mirror.py "public-skip-segments-2026-12-12.zip"` を実行（LAN 共有時は `--host 0.0.0.0 --port 8765` を付け、優先サーバーに `http://<LAN_IP>:8765/readonly` を指定）。詳細は[ローカルミラー説明書][mirror]をご覧ください。

---

## 4. よくある質問とプライバシー

- **Firefox で投稿できない場合**。403 が表示されたらポップアップで投稿を許可してください。許可後も旧版では 502 が表示されることがあります。1.0.7.3 以降に更新して動画ページを再読み込みしてください。
- **設定のバックアップは公開しないでください。** コミュニティ ID や端末内のニックネームが含まれる場合があります。区間の共有には匿名データをお使いください。
- **ZIP を上書きしてもバージョンが変わらない場合**は、`chrome://extensions` または `edge://extensions` の「詳細」で読み込み元を確認してください。`manifest.json` が入っているフォルダーを上書きし、「再読み込み」を押してから、開いている Bilibili タブを更新します。
- **移行後に投稿数が 0 になった場合**　貢献記録が表示されている拡張機能は残してください。1.0.6 のメイン設定にはコミュニティ ID が含まれません。元の端末で「その他のデータ」から `OtherData` を書き出してください。1.0.7 以降は元の ID が残る端末でメイン設定を再度書き出す方法もあります。移行先のデータを先に保存してから、対応する項目で読み込みます。
- **プライバシー**：照会時は BV 番号とパートのみ送信。端末内の投稿者別ルールや 1 時間キャッシュは送信されず、スキップ統計（区間 ID のみ）も設定で無効化できます。詳細は[プライバシー][privacy]をご覧ください。

### ID またはスキップ集計だけを移行する

開発ブランチでは「設定 → バックアップ → 別の端末に移行」を追加しました。項目が表示されない場合は上の手順をご利用ください。

1. 元の端末で「ID を書き出す」を選びます。移行先の ID も別途保存し、「バックアップを確認」を選びます。従来の `OtherData` や `Config` も端末内で確認できます。
2. 両方の端末で同じコミュニティサーバーを選び、ファイルと元の端末の照合コードが一致したら「ID だけを復元」を選びます。更新すると、投稿数や他の人のスキップ回数と短縮時間が両端末に反映されます。別々の ID の記録は合算されません。
3. 自分のスキップ回数はブラウザーに保存されます。メイン設定から「スキップ集計だけを復元」を選び、数値を確認して上書きできます。ID 専用ファイルには集計が含まれません。

コミュニティ ID がない場合、表示名・照合コード・旧ユーザー ID だけでは貢献記録を復元できません。バックアップやその内容を Issue に投稿しないでください。

---

## 5. ビルドと謝辞

**Node.js 20+**（ミラーテストは Python 3）が必要です：

```sh
npm ci && npm run build:chrome && npm test
```

[hanydd/BilibiliSponsorBlock](https://github.com/hanydd/BilibiliSponsorBlock) と [SponsorBlock](https://github.com/ajayyy/SponsorBlock) を基に独立コミュニティが保守しています。
[GPL-3.0](LICENSE) · [Worker ライセンス](worker/LICENSE) · [データライセンス](https://bsbc.pages.dev/l) · [ロードマップ](ROADMAP.md) · [互換性一覧](COMPATIBILITY.md)

[ch]: https://bsbc.pages.dev/ch
[fx]: https://bsbc.pages.dev/fx
[release]: https://github.com/yingluom/BilibiliSponsorBlock/releases
[chrome]: https://yingluom.github.io/d/
[demo]: https://bsbc.pages.dev/v
[demo-mp4]: https://yingluom.github.io/demo.mp4
[speedtest]: https://yingluom.github.io/ja/n/
[archive]: https://github.com/yingluom/BilibiliSponsorBlock/releases/tag/data-2026-12-12
[mirror]: https://bsbc.pages.dev/m
[compat]: https://bsbc.pages.dev/k
[privacy]: https://yingluom.github.io/ja/privacy/
