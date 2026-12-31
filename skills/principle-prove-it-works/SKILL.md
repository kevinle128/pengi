---
name: principle-prove-it-works
description: "Apply after completing a task, before declaring done. Verify against the real artifact (run the feature, read the actual value, inspect the diff), not a proxy, self-report, or 'it compiles.'"
disable-model-invocation: false
---

# Prove It Works

Verify every output by checking the real thing directly: run the feature, read the actual value, inspect the diff. Proxies (file mtimes, self-reports, cached output, "it compiles") do not count. When a check fails, suspect the observation method before the system.

Verify against the source of intent, the request and the approved design, not only against the plan derived from them. A plan error passes every check that reads only the plan.

Script the check when you can. A deterministic script that reruns the comparison beats a one-time look. Keep its output where the human can see it, and commit it only when the trail must be auditable later.

**Next:** When a check fails → **principle-fix-root-causes**. When the proof is a number → **principle-explain-the-number**. When you will repeat the check → **principle-build-the-lever**.
