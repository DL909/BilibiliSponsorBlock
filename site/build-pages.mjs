import {statusPage} from "./status.mjs";
import {speedtestPage} from "./speedtest.mjs";
import {enhanceHome} from "./enhance-home.mjs";
import fs from "node:fs";
import path from "node:path";
import { dashboard, labels as dashboardLabels } from "./dashboard.mjs";
import site, { pages } from "./home.mjs";
const output = process.argv[2];
if (!output) throw Error('Usage: node site/build-pages.mjs <output-folder>');
const call = slug => site.fetch(new Request("https://bsbc.pages.dev/" + slug));
const write = (slug, html) => {
    const dir = path.join(output, slug);
    fs.mkdirSync(dir, {recursive:true});
    fs.writeFileSync(path.join(dir,"index.html"),html);
};
for (const slug of ["","p",...Object.keys(pages)]) {
    const response = call(slug);
    if (!response.ok) throw Error("Invalid source page "+slug);
    const html = (await response.text()).replaceAll('href="/o"', 'href="/icon.png"').replaceAll('src="/o"', 'src="/icon.png"');
    const locale = slug || "zh-CN";
    const entry = dashboardLabels[locale];
    const statsPath = locale === "zh-CN" ? "c" : locale + "/c";
    write(slug, entry ? enhanceHome(html,locale,statsPath,entry[0]) : html);
    if (entry) {
        write(statsPath, dashboard(locale));
        write(locale === "zh-CN" ? "u" : locale + "/u", statusPage(locale));
        write(locale === "zh-CN" ? "n" : locale + "/n", speedtestPage(locale));
    }
}
fs.copyFileSync(new URL("./home-controls.js", import.meta.url), path.join(output,"home-controls.js"));
fs.copyFileSync(new URL("./community-stats.js", import.meta.url), path.join(output,"community-stats.js"));
fs.writeFileSync(path.join(output,"icon.png"),Buffer.from(await call("o").arrayBuffer()));
const labels = {
    ch:"Chrome 应用商店",fx:"Firefox 附加组件商店",m:"本机只读镜像指南",k:"浏览器兼容性说明",
    d:"下载 Chrome 扩展",v:"试播",a:"历史标注",f:"提交反馈",s:"贡献排行",l:"数据许可",r:"版本与源码",g:"GitHub",i:"反馈列表"
};
const escape = value => value.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
const cloudflareRedirects = [];
for (const [slug,name] of Object.entries(labels)) {
    const response=call(slug);
    const target=response.headers.get("location");
    if (response.status!==302 || !target?.startsWith("https://")) throw Error("Invalid public route "+slug);
    const url=escape(target);
    cloudflareRedirects.push(`/${slug} ${target} 302`);
    write(slug,'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+name+'</title><meta http-equiv="refresh" content="0; url='+url+'"><link rel="canonical" href="'+url+'"></head><body><a href="'+url+'">'+name+'</a></body></html>\n');
}
fs.writeFileSync(path.join(output,"_redirects"), cloudflareRedirects.join("\n") + "\n");
for (const asset of ["theme.js","service-status.js","speedtest.js"]) {
    fs.copyFileSync(new URL("./"+asset,import.meta.url),path.join(output,asset));
}
fs.copyFileSync(new URL("./health-check.mjs",import.meta.url),path.join(output,"health-check.mjs"));
fs.copyFileSync(new URL("../docs/media/demo.mp4",import.meta.url),path.join(output,"demo.mp4"));
fs.writeFileSync(path.join(output,".nojekyll"),"");
fs.writeFileSync(path.join(output,"404.html"),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面未找到</title><p><a href="/">返回空降助手首页</a></p></html>');
fs.writeFileSync(path.join(output,"README.md"),"# 空降助手 · 社区版网站\n\n这是官网的公开静态站点。站点源码与扩展维护在 [yingluom/BilibiliSponsorBlock](https://github.com/yingluom/BilibiliSponsorBlock) 的 site 目录。\n");
console.log("Rendered localized site and", cloudflareRedirects.length, "redirects.");

