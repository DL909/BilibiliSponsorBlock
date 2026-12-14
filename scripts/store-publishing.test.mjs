import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { load } from "js-yaml";

const workflow = load(readFileSync(new URL("../.github/workflows/publish-stores.yml", import.meta.url), "utf8"));
const bash = process.platform === "win32" ? join(process.env.ProgramFiles, "Git", "bin", "bash.exe") : "bash";
const stores = {
    chrome: { vars: ["PUBLISHER_ID", "ITEM_ID"], secrets: ["CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"] },
    firefox: { vars: ["ADDON_ID"], secrets: ["API_KEY", "API_SECRET"] },
    edge: { vars: ["PRODUCT_ID"], secrets: ["CLIENT_ID", "API_KEY"] },
};

// Run only the checks and the summary. Never inherit real publishing credentials.
function runStep(step, input, status = 0) {
    const env = {
        PATH: process.env.PATH,
        GITHUB_OUTPUT: "result.txt",
        GITHUB_STEP_SUMMARY: "result.txt",
        ...input,
    };
    if (process.platform === "win32") env.SystemRoot = process.env.SystemRoot;
    const cwd = mkdtempSync(join(tmpdir(), "store-test-"));
    const output = join(cwd, "result.txt");
    writeFileSync(output, "");
    try {
        const result = spawnSync(bash, ["--noprofile", "--norc", "-eo", "pipefail", "-c", step.run], {
            cwd, env, encoding: "utf8",
        });
        if (result.error) throw result.error;
        assert.equal(result.status, status, result.stderr);
        const text = result.stdout + readFileSync(output, "utf8");
        assert.doesNotMatch(text + result.stderr, /dummy-private-value/);
        return text;
    } finally {
        unlinkSync(output);
        rmdirSync(cwd);
    }
}

for (const [name, fields] of Object.entries(stores)) {
    const { steps } = workflow.jobs[name];
    const check = steps.find(step => step.id === "creds");
    const submit = steps.find(step => step.id === "submit");
    const report = steps.at(-1);
    const expected = {};
    for (const [group, keys] of Object.entries(fields)) {
        for (const key of keys) {
            const setting = name.toUpperCase() + "_" + key;
            expected["WEPUB_" + setting] = "${{ " + group + "." + setting + " }}";
        }
    }

    test(name + " checks and submits with the same store-specific settings", () => {
        assert.equal(workflow.on.workflow_dispatch.inputs[name].default, false);
        assert.equal(workflow.jobs[name].environment, "browser-stores");
        assert.deepEqual(check.env, expected);
        assert.deepEqual(submit.env, expected);
        assert.equal(submit.if, "${{ steps.creds.outputs.ready == 'true' }}");
        assert.ok(submit.run.startsWith("wepub " + name + " artifacts/" + name + "-extension.zip"));
        assert.ok(steps.slice(0, steps.indexOf(submit)).some(step => step.run?.includes("sha256sum --check")));
        for (const step of steps.filter(s => s !== check && s !== submit)) {
            assert.doesNotMatch(JSON.stringify(step), /secrets\.|WEPUB_/);
        }
    });

    test(name + " skips incomplete release configuration and fails an explicit attempt", () => {
        const values = Object.fromEntries(Object.keys(expected).map(key => [key, "dummy-private-value"]));
        assert.match(runStep(check, { ...values, GITHUB_EVENT_NAME: "release" }), /^ready=true\s*$/);
        for (const key of Object.keys(values)) {
            const output = runStep(check, { ...values, [key]: "", GITHUB_EVENT_NAME: "release" });
            assert.ok(output.includes(key.slice("WEPUB_".length)));
            assert.match(output, /ready=false/);
        }
        const missing = { ...values, [Object.keys(values)[0]]: "   ", GITHUB_EVENT_NAME: "workflow_dispatch" };
        assert.match(runStep(check, missing, 1), /ready=false/);
    });

    test(name + " reports the upload outcome independently of a green job", () => {
        assert.equal(report.if, "${{ always() }}");
        assert.equal(report.env.OUTCOME, "${{ steps.submit.outcome }}");
        assert.equal(report.env.READY, "${{ steps.creds.outputs.ready }}");
        const summary = (READY, OUTCOME) => runStep(report, { GITHUB_JOB: name, VERSION: "1.2.3", READY, OUTCOME });
        assert.match(summary("true", "success"), /提交命令成功，审核和上架状态以商店为准/);
        assert.match(summary("false", "skipped"), /未提交，商店配置不完整/);
        assert.match(summary("", "skipped"), /未执行提交/);
        assert.match(summary("true", "failure"), /提交失败或中断/);
        assert.match(summary("true", "cancelled"), /提交失败或中断/);
    });
}
