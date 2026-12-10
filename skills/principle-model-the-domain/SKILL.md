---
name: principle-model-the-domain
description: "Apply when writing stateful logic, when code branches a lot or repeats a shape assumption across files, or when one feature must behave differently per channel, game, tenant, or product."
disable-model-invocation: true
---

# Model the Domain

Encode the domain in a data structure instead of scattering it across conditionals. The right structure makes invalid states unrepresentable and deletes branches.

Reach for a state machine instead of scattered booleans or phase checks, a typed model instead of loose parameters, a map, registry, or discriminated union instead of branching spread across files, a reducer instead of ad hoc mutations, and an index, queue, or normalized collection where the access pattern calls for it.

When the same feature must behave differently per channel, game, tenant, or product, the difference is data, not code. Build one general mechanism that every case runs through, and put each case's rules in its config. Turning a rule off means leaving its config empty, never a branch like "web purchases skip the check". Before you add a special case or a new option, ask which config expresses the difference, and check the project's written rules: an option a rule already excludes is not an option.

Do not force it. Keep boring code when the shape is clear, local, and unlikely to grow, and distrust an abstraction that adds indirection without removing branches or invalid states. Config covers only the variation that already exists; a mechanism with one case and no second in sight stays plain code.

The sign that you skipped this: a feature that grows an if/else chain by one more branch, a second boolean that must stay in sync with the first, or a design sentence of the form "for X, this step does not happen".
