// Local and CI browser tests share a simulated network topology. Only the test
// bundle gets these addresses and the permission used by the server editor.
const { readFileSync, writeFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const webpack = require("webpack");
const config = require("../webpack/webpack.dev")({ browser: "chrome" });

const root = path.resolve(__dirname, "..");
const output = path.join(root, "tmp", "simulated-extension");
const nodes = [
    { id: "official-primary", address: "https://bsbsb.top", kind: "primary" },
    { id: "official-alias", address: "https://bsbsb.cc", kind: "alias" },
    { id: "official-mirror", address: "http://103.236.70.57:9876", kind: "mirror" },
];
const simulated = new Map([
    [path.join(root, "config.json"), {
        ...JSON.parse(readFileSync(path.join(root, "config.json.example"), "utf8")),
        serverAddress: nodes[0].address,
        mirrorServerAddresses: nodes.slice(1).map(node => node.address),
    }],
    [path.join(root, "ota", "servers.json"), { schemaVersion: 1, data: { version: 1, nodes } }],
]);
config.output.path = path.join(output, "js");
for (const [filename, data] of simulated) {
    config.module.rules.push({ test: file => file === filename, type: "json", parser: { parse: () => data } });
}

webpack(config, (error, stats) => {
    if (error) throw error;
    console.log(stats.toString({ preset: "errors-warnings" }));
    if (stats.hasErrors()) {
        process.exitCode = 1;
        return;
    }
    const file = path.join(output, "manifest.json");
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    manifest.host_permissions = ["https://*.bilibili.com/*", "http://server-e2e.bsbsb.top/*"];
    writeFileSync(file, JSON.stringify(manifest));
    const result = spawnSync(process.execPath, [
        require.resolve("@playwright/test/cli"), "test", "--grep-invert", "@real|@local-server", ...process.argv.slice(2),
    ], {
        stdio: "inherit",
        env: { ...process.env, BSB_E2E_EXTENSION_PATH: output, BSB_E2E_BROWSER: "chrome", BSB_E2E_LIVE_API: "0" },
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
});
