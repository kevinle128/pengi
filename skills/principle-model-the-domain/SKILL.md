---
name: principle-model-the-domain
description: "Apply when writing stateful logic, when code branches a lot or repeats a shape assumption across files, or when one feature must behave differently across cases."
disable-model-invocation: false
---

# Model the Domain

Encode the domain in a data structure instead of scattering it across conditionals. The right structure makes invalid states unrepresentable and deletes branches.

Reach for a state machine instead of scattered booleans or phase checks, a typed model instead of loose parameters, a map, registry, or discriminated union instead of branching spread across files, a reducer instead of ad hoc mutations, and an index, queue, or normalized collection where the access pattern calls for it.

Design the mechanism, not the cases: every case lives in config.

Do not force it. Keep boring code when the shape is clear, local, and unlikely to grow, and distrust an abstraction that adds indirection without removing branches or invalid states. Config covers only variation that already exists.

The sign that you skipped this: a feature that grows an if/else chain by one more branch, a second boolean that must stay in sync with the first, or a design where one case skips a step.

**Next:** When you write the model as types → **principle-type-system-discipline**. When you test its rules → **principle-test-behavior-not-implementation**.
