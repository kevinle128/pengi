---
name: principle-model-the-domain
description: "Apply when writing stateful logic, when code branches a lot or repeats a shape assumption across files, or when one feature must behave differently across cases."
disable-model-invocation: true
---

# Model the Domain

Encode the domain in a data structure instead of scattering it across conditionals. The right structure makes invalid states unrepresentable and deletes branches.

Reach for a state machine instead of scattered booleans or phase checks, a typed model instead of loose parameters, a map, registry, or discriminated union instead of branching spread across files, a reducer instead of ad hoc mutations, and an index, queue, or normalized collection where the access pattern calls for it.

When one feature behaves differently across cases, the difference is data. Run every case through one mechanism and give each case its config; switching a rule off is an empty config, not a special-case branch.

Do not force it. Keep boring code when the shape is clear, local, and unlikely to grow, and distrust an abstraction that adds indirection without removing branches or invalid states. Config covers only variation that already exists.

The sign that you skipped this: a feature that grows an if/else chain by one more branch, a second boolean that must stay in sync with the first, or a design where one case skips a step.
