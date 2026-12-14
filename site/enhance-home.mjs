import { stableVersion } from "./home.mjs";

const copy={
    "zh-CN":[
        "跳到正文","收录片段","社区提交者","上报跳过","节省分钟","统计暂时无法读取。",
        "安装","Firefox（桌面 140+ / Android 142+）","已通过 Mozilla 审核上架，一键安装并自动更新。",
        "添加至 Firefox","Microsoft Edge","桌面版可直接从 Chrome 商店安装；也可在发布页下载 Edge ZIP。",
        "安装至 Edge","Edge 离线 ZIP","其他平台与兼容性"
    ],
    "zh-TW":[
        "跳到正文","收錄片段","社群提交者","回報跳過","節省分鐘","暫時無法讀取統計。",
        "安裝","Firefox（桌面 140+ / Android 142+）","已通過 Mozilla 審核上架，一鍵安裝並自動更新。",
        "加到 Firefox","Microsoft Edge","桌面版可直接從 Chrome 商店安裝；亦可至發行頁下載 Edge ZIP。",
        "安裝至 Edge","Edge 離線 ZIP","其他平台與相容性"
    ],
    en:[
        "Skip to content","Indexed segments","Submitters","Reported skips","Minutes saved","Statistics are temporarily unavailable.",
        "Install","Firefox (Desktop 140+ / Android 142+)","Approved and live on Firefox Add-ons with automatic updates.",
        "Add to Firefox","Microsoft Edge","Install via Chrome Web Store on Desktop Edge, or download the Edge ZIP.",
        "Add to Edge","Edge offline ZIP","Compatibility details"
    ],
    ja:[
        "本文へ","収録区間","投稿者","スキップ報告","節約分数","統計を読み込めません。",
        "インストール","Firefox（デスクトップ 140+ / Android 142+）","Mozilla 審査済み・ストアからワンクリック導入と自動更新に対応。",
        "Firefox に追加","Microsoft Edge","デスクトップ版は Chrome ストアから導入可。Releases に Edge 用 ZIP もあります。",
        "Edge に追加","Edge 用 ZIP","互換性一覧"
    ],
};
const heroCopy={
    "zh-CN":{
        badge:"社区维护开源扩展 · GPL-3.0",
        h1:"看 B 站，自动跳过\n恰饭与片头",
        sub:"自动跳过赞助、片头片尾与三连提醒；支持倍速快进、按 UP 主设置固定片头片尾，也可随时一键撤销。",
        installLead:"选择浏览器从商店安装，或下载 ZIP 手动加载。",
        chromeDesc:"点击添加并刷新视频页即可生效，商店自动更新。",
        zipTitle:"手动 ZIP 包",
        zipDesc:"解压后在扩展页开启开发者模式加载，更新时覆盖并重载。",
        zipCta:"下载 ZIP"
    },
    "zh-TW":{
        badge:"社群維護開源擴充 · GPL-3.0",
        h1:"看 B 站，自動跳過\n贊助與片頭",
        sub:"自動跳過贊助、片頭片尾與三連提醒；支援倍速快轉、依 UP 主固定片頭片尾，也可一鍵復原。",
        installLead:"依目前瀏覽器選擇商店安裝或下載 ZIP。",
        chromeDesc:"安裝後重新整理影片頁即可生效，商店自動更新。",
        zipTitle:"手動 ZIP 包",
        zipDesc:"解壓後於擴充頁面開啟開發人員模式載入，更新時覆蓋原目錄。",
        zipCta:"下載 ZIP"
    },
    en:{
        badge:"Community-maintained · GPL-3.0",
        h1:"Watch Bilibili without\nsponsor breaks.",
        sub:"Automatically skip sponsors, intros, outros, and reminders—with fast-forward playback, per-uploader rules, and instant undo.",
        installLead:"Pick your browser for one-click updates, or grab a standalone ZIP build.",
        chromeDesc:"Install and refresh any Bilibili video tab; updates automatically.",
        zipTitle:"Manual ZIP package",
        zipDesc:"Extract and load unpacked in Developer mode; overwrite files to update.",
        zipCta:"Download ZIP"
    },
    ja:{
        badge:"コミュニティ保守 · GPL-3.0",
        h1:"Bilibili の広告区間を\n迷わずスキップ。",
        sub:"スポンサー・OP/ED・フォロー促しを自動でスキップ。倍速再生、投稿者別 OP/ED、ワンクリック取り消しに対応。",
        installLead:"お使いのブラウザー向けストア導入または手動 ZIP を選べます。",
        chromeDesc:"追加して動画ページを再読み込みするだけ。自動更新に対応。",
        zipTitle:"手動 ZIP パッケージ",
        zipDesc:"展開してデベロッパーモードで読み込み。更新時は上書き再読込。",
        zipCta:"ZIP を取得"
    },
};
const demoCopy={
    "zh-CN":{replay:"重播",status:"已自动跳过赞助片段 · 省下 28 秒",toastPrefix:"赞助/恰饭",toastAction:"已跳过",undo:"取消跳过",segs:[["intro","片头动画","6","18","#00a1d6","00:06","00:18","-12s"],["sponsor","赞助/恰饭","24","52","#16a34a","00:24","00:52","-28s"],["interaction","三连提醒","78","92","#9333ea","01:18","01:32","-14s"],["outro","鸣谢片尾","106","118","#2563eb","01:46","01:58","-12s"]]},
    "zh-TW":{replay:"重播",status:"已自動跳過贊助片段 · 省下 28 秒",toastPrefix:"贊助/恰飯",toastAction:"已跳過",undo:"取消跳過",segs:[["intro","片頭動畫","6","18","#00a1d6","00:06","00:18","-12s"],["sponsor","贊助/恰飯","24","52","#16a34a","00:24","00:52","-28s"],["interaction","三連提醒","78","92","#9333ea","01:18","01:32","-14s"],["outro","鳴謝片尾","106","118","#2563eb","01:46","01:58","-12s"]]},
    en:{replay:"Replay",status:"Skipped sponsor segment · saved 28s",toastPrefix:"Sponsor",toastAction:"Skipped",undo:"Unskip",segs:[["intro","Intro","6","18","#00a1d6","00:06","00:18","-12s"],["sponsor","Sponsor","24","52","#16a34a","00:24","00:52","-28s"],["interaction","Interaction","78","92","#9333ea","01:18","01:32","-14s"],["outro","Outro","106","118","#2563eb","01:46","01:58","-12s"]]},
    ja:{replay:"再再生",status:"スポンサー区間をスキップ · 28秒節約",toastPrefix:"スポンサー",toastAction:"スキップ済み",undo:"取り消す",segs:[["intro","オープニング","6","18","#00a1d6","00:06","00:18","-12s"],["sponsor","スポンサー","24","52","#16a34a","00:24","00:52","-28s"],["interaction","フォロー促し","78","92","#9333ea","01:18","01:32","-14s"],["outro","エンディング","106","118","#2563eb","01:46","01:58","-12s"]]},
};
const featCopy={
    "zh-CN":{title:"功能清单",sub:"保留日常看视频与提交片段真正用得到的能力。",items:[
        ["按分类跳过或倍速","赞助、片头片尾、三连、预告可分别设为自动跳过、倍速快进或仅提示。"],
        ["UP 主固定片头/片尾","弹窗一点即可按频道设置固定跳过秒数，仅存在本机，不上报统计。"],
        ["搬运原片时间点联动","校验简介中唯一 YouTube 链接与分 P 时长，匹配后直接同步原站标注。"],
        ["批量节点与 NAS 镜像","设置页支持多行或 .json 导入节点并实测延迟；可用 scripts/local_mirror.py 自建只读库。"],
        ["进度条色块与撤销","跳过提示条按 Enter 或点击即刻回到开头，可投票或微调起止时间。"],
        ["克制的数据采集","查询仅发 BV 号与分 P；本地规则与断网 1 小时分 P 缓存不上报，可关闭统计。"]
    ]},
    "zh-TW":{title:"功能清單",sub:"保留日常觀影與提交片段真正用得到的項目。",items:[
        ["依分類跳過或倍速","贊助、片頭片尾、三連、預告可分別設為自動跳過、倍速快轉或僅提示。"],
        ["UP 主固定片頭／片尾","於彈窗一鍵為常看頻道固定跳過秒數，僅存本機不上報。"],
        ["轉載原片時間點連動","核對簡介內 YouTube 連結與分 P 片長，相符後同步原站標記。"],
        ["批次節點與 NAS 鏡像","支援多行或 .json 匯入節點與測速；可用 scripts/local_mirror.py 自建唯讀庫。"],
        ["進度條色塊與復原","提示卡按 Enter 或點擊立即退回開頭，也可投票或調整起迄。"],
        ["克制的資料蒐集","查詢僅傳 BV 與分 P；本機規則與斷線 1 小時快取不上傳，可關閉統計。"]
    ]},
    en:{title:"Capabilities",sub:"Focused tools for uninterrupted viewing and fast community contributions.",items:[
        ["Per-category actions","Set each category to auto-skip, speed up at a custom rate, manual prompt, or bar only."],
        ["Per-uploader intro / outro","Configure fixed intro/outro skip seconds per creator from the popup, stored locally."],
        ["YouTube reupload sync","Validates a single YouTube ID from video descriptions against part index and duration."],
        ["Batch feeds & LAN mirror","Import mirror lists or .json feeds, benchmark latency, or serve read-only via scripts/local_mirror.py."],
        ["Timeline markers & undo","Color-coded scrubber segments plus instant Enter or click undo back to segment start."],
        ["Minimal network footprint","Lookups send only BV ID and part; local rules and 1-hour fallback cache stay offline."]
    ]},
    ja:{title:"機能一覧",sub:"普段の視聴と区間投稿に本当に必要な機能だけを揃えています。",items:[
        ["分類ごとのスキップ／倍速","広告・OP/ED・促しなどを個別に自動スキップ、倍速再生、手動表示に設定可能。"],
        ["投稿者別 OP/ED ルール","ポップアップからチャンネルごとの固定秒数を保存（端末内のみ・送信なし）。"],
        ["転載動画の元区間同期","概要欄の YouTube ID をパート番号と長さで検証し、一致時に同期します。"],
        ["一括取込＆NAS ミラー",".json や複数ノードを一括取込して遅延計測；scripts/local_mirror.py で宅内運用可能。"],
        ["シークバー色分け＆取消","通知から Enter またはクリックひとつで区間開始位置に戻れます。"],
        ["最小限のデータ送信","照会は BV とパートのみ。ローカルルールと 1 時間キャッシュは外部送信しません。"]
    ]},
};
const hubCopy={
    "zh-CN":{title:"公开工具与状态",items:[["/c/","社区数据看板","总片段、提交者、跳过次数、7/14 天趋势与分类分布。"],["/s","贡献排行榜","按提交、节省时长、赞数、跳过和搬运绑定排序筛选。"],["/n/","在线节点测速","实测官方接口、自定义镜像或本机局域网节点响应时间。"],["/u/","服务状态检查","查看当前接口可用性与健康检查历史记录。"]]},
    "zh-TW":{title:"公開工具與狀態",items:[["/zh-TW/c/","社群數據看板","累積片段、貢獻者、跳過次數與 7／14 天趨勢。"],["/s","貢獻排行榜","依提交、節省時長、讚數與轉載綁定排序篩選。"],["/zh-TW/n/","線上節點測速","實測官方節點、自訂節點或本機鏡像延遲。"],["/zh-TW/u/","服務狀態檢查","查看 API 可用性與定時健檢紀錄。"]]},
    en:{title:"Tools & Live Status",items:[["/en/c/","Community Dashboard","Totals for indexed segments, submitters, skips, and 7/14-day activity."],["/s","Leaderboard","Rank contributors by submissions, time saved, votes, skips, and reupload links."],["/en/n/","Node Speedtest","Measure latency across official, mirror, and local NAS endpoints."],["/en/u/","Service Status","Check live API readiness and scheduled health checks."]]},
    ja:{title:"公開ツールと稼働状況",items:[["/ja/c/","統計ダッシュボード","累計区間数、投稿者、スキップ数、7日・14日推移を確認。"],["/s","貢献ランキング","投稿数・節約時間・高評価・転載連携数で並べ替え。"],["/ja/n/","ノード速度測定","公式・カスタム・LAN ミラーの応答時間をブラウザで計測。"],["/ja/u/","稼働状況","API 疎通状態と定期チェック履歴を表示します。"]]},
};
const chromeStorePath="/ch";
const firefoxStorePath="/fx";

export function enhanceHome(html,locale,statsPath,title){
    const [skip,segments,authors,hits,minutes,error,install,firefoxTitle,firefoxBody,firefoxCta,edgeTitle,edgeBody,edgeCta,edgeZip,platforms]=copy[locale];
    const hc=heroCopy[locale];
    const dc=demoCopy[locale];
    const fc=featCopy[locale];
    const hb=hubCopy[locale];
    const choices={
        "zh-CN":["添加至 Chrome",firefoxCta,edgeCta,"查看支持环境"],
        "zh-TW":["加到 Chrome",firefoxCta,edgeCta,"查看支援環境"],
        en:["Add to Chrome",firefoxCta,edgeCta,"Check platforms"],
        ja:["Chrome に追加",firefoxCta,edgeCta,"対応環境を確認"],
    }[locale];
    const navWords={
        "zh-CN":["主导航","简体中文","服务状态","试播示例视频","节点测速"],
        "zh-TW":["主選單","繁體中文","服務狀態","試播範例影片","節點測速"],
        en:["Main navigation","English","Status","Try Demo","Speedtest"],
        ja:["メインナビゲーション","日本語","稼働状況","動画で試す","速度測定"],
    }[locale];
    const edition="v" + stableVersion;
    const statusPath=locale==="zh-CN"?"/u/":"/"+locale+"/u/";
    const speedtestPath=locale==="zh-CN"?"/n/":"/"+locale+"/n/";
    const previewLabel={"zh-CN":"观看实际操作录屏 (MP4)","zh-TW":"觀看實際操作錄影 (MP4)",en:"Watch screen recording (MP4)",ja:"操作録画を見る (MP4)"}[locale];
    const preview='<details class="demo-preview"><summary>'+previewLabel+'</summary><video controls playsinline preload="none" src="/demo.mp4"></video></details>';

    const demoLabel = {"zh-CN":"跳过演示","zh-TW":"跳過示範",en:"Skip preview",ja:"スキップの例"}[locale];
    const cueDeck=`<aside class="cue-deck" id="player-demo" aria-label="${demoLabel}">`+
      `<div class="cue-head"><span class="cue-bv">${demoLabel}</span><span class="cue-head-right"><span class="demo-time" id="demo-time">00:52 / 02:00</span><button type="button" id="demo-replay">${dc.replay}</button></span></div>`+
      `<div class="cue-track-wrap">`+
        `<div class="demo-timeline" id="demo-timeline">${dc.segs.map(([id,label,s,e,c])=>`<span class="demo-seg" data-seg="${id}" data-start="${s}" data-end="${e}" data-label="${label}" data-color="${c}" style="left:${(Number(s)/120*100).toFixed(2)}%;width:${((Number(e)-Number(s))/120*100).toFixed(2)}%;background:${c}"></span>`).join("")}<span class="demo-playhead" id="demo-playhead" style="left:43.33%"></span></div>`+
        `<div class="cue-ruler" aria-hidden="true"><span>0:00</span><span>0:30</span><span>1:00</span><span>1:30</span><span>2:00</span></div>`+
        `<div class="cue-status-bar"><span class="demo-status" id="demo-status" role="status">${dc.status}</span><button type="button" id="demo-undo" data-undo-label="${dc.undo}">${dc.undo}</button></div>`+
      `</div>`+
      `<ul class="cue-list">${dc.segs.map(([id,label,s,e,c,t1,t2,dur],idx)=>`<li><button type="button" class="cue-row${idx===1?" active":""}" data-seg="${id}" data-start="${s}" data-end="${e}" data-label="${label}" data-color="${c}"><span class="cue-bar" style="background:${c}"></span><span class="cue-tc">${t1}–${t2}</span><span class="cue-label">${label}</span><span class="cue-dur">${dur}</span></button></li>`).join("")}</ul>`+
    `</aside>`;

    const heroSplit=`<section class="hero-split">`+
      `<div class="hero-copy">`+
        `<span class="eyebrow"><i aria-hidden="true"></i>${hc.badge}</span>`+
        `<h1>${hc.h1}</h1>`+
        `<p class="lead">${hc.sub}</p>`+
        `<div class="actions"><a class="download" id="browser-download" data-chrome="${choices[0]}" data-firefox="${choices[1]}" data-firefox-store="${firefoxStorePath}" data-edge="${choices[2]}" data-other="${choices[3]}" data-store="${chromeStorePath}" href="#install">${install}</a><a class="trial" href="/v">${navWords[3]}</a></div>`+
        `<div class="store-strip"><a href="${chromeStorePath}">Chrome</a> · <a href="${firefoxStorePath}">Firefox 140+ / Android</a> · <a href="${chromeStorePath}">Edge</a> · <a href="/r">ZIP</a> · <a href="/m">NAS</a></div>`+
      `</div>`+
      `${cueDeck}`+
    `</section>`;

    const metricBand=`<section class="metric-band" id="overview" aria-label="Community statistics"><dl>${[segments,authors,hits,minutes].map(k=>'<div><dt>'+k+'</dt><dd>—</dd></div>').join("")}</dl><p role="status" hidden>${error}</p></section>`;

    const installSection=`<section id="install" class="dir-section">`+
      `<div class="dir-aside"><h2>${install}</h2><p>${hc.installLead}</p><a href="/k">${platforms} →</a></div>`+
      `<ul class="dir-list">`+
        `<li><div class="dir-info"><h3>Chrome</h3><p>${hc.chromeDesc}</p></div><div class="dir-actions"><a class="primary" href="${chromeStorePath}">${choices[0]}</a></div></li>`+
        `<li><div class="dir-info"><h3>${firefoxTitle}</h3><p>${firefoxBody}</p></div><div class="dir-actions"><a href="${firefoxStorePath}">${firefoxCta}</a></div></li>`+
        `<li><div class="dir-info"><h3>${edgeTitle}</h3><p>${edgeBody}</p></div><div class="dir-actions"><a href="${chromeStorePath}">${edgeCta}</a><a href="/r">${edgeZip}</a></div></li>`+
        `<li><div class="dir-info"><h3>${hc.zipTitle}</h3><p>${hc.zipDesc}</p></div><div class="dir-actions"><a href="/d">${hc.zipCta}</a></div></li>`+
      `</ul>`+
    `</section>`;

    const featSection=`<section id="features"><div class="sec-head"><h2>${fc.title}</h2><p>${fc.sub}</p></div><div class="spec-grid">${fc.items.map(([h,p])=>`<article class="spec-item"><div><h3>${h}</h3><p>${p}</p></div></article>`).join("")}</div></section>`;
    const hubSection=`<section id="community-hub"><h2>${hb.title}</h2><ul class="hub-list">${hb.items.map(([href,h,p])=>`<li><a href="${href}"><div><strong>${h}</strong><span>${p}</span></div><span class="hub-arrow" aria-hidden="true">→</span></a></li>`).join("")}</ul></section>`;

    return html.replace(/<nav[^>]*>(<a class="brand".*?<\/a>)(.*?)<\/nav>/, (_,brand,languages) =>
        `<a class="skip" href="#main">${skip}</a><nav aria-label="${navWords[0]}">${brand.replace("</a>",` <span class="edition-tag">${edition}</span></a>`)}<a href="#install">${install}</a><a href="/${statsPath}/">${title}</a><a href="${speedtestPath}">${navWords[4]}</a><a href="${statusPath}">${navWords[2]}</a><details class="languages"><summary>${navWords[1]}</summary><div>${languages}</div></details><select id="theme"></select></nav>`)
      .replace('<main>','<main id="main" tabindex="-1">')
      .replace(/<section class="hero">[\s\S]*?<\/section>/, heroSplit + metricBand)
      .replace(/<section id="install">[\s\S]*?<\/section>/, installSection)
      .replace(/<section id="demo">[\s\S]*?<\/section>/, (s)=> `<div class="split-band">` + s.replace(/(<section id="demo"[^>]*><h2><a href="\/v">)[^<]+/, '$1'+navWords[3]).replace(/<\/section>/, preview+'</section>') + hubSection + `</div>`)
      .replace(/<section id="features">[\s\S]*?<\/section>/, featSection)
      .replace("</html>", '<script type="module" src="/home-controls.js"></script></html>');
}
