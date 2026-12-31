---
name: principle-boundary-discipline
description: "Apply when wiring validation, error handling, framework adapters, or events between systems (producers, relays, consumers). Concentrate guards at system boundaries (CLI, config, network, external APIs); trust internal types and keep business logic in pure functions."
disable-model-invocation: false
---

# Boundary Discipline

Validate, narrow types, and handle errors where data crosses a system boundary (CLI args, config files, external APIs, network). Inside, trust the types: no re-validation and no redundant nil checks. Parse raw data into domain types at the boundary, and keep transport and framework types out of the public surface. Business logic lives in pure functions with no framework dependencies. The shell that calls them is thin.

Two tests. Is this data crossing a boundary right now? If not, the validation is redundant. Can this be a pure function the shell just calls? If yes, extract it.

Put each rule in the component that owns the decision. A component that only carries or connects data between systems (a relay, broker, queue, webhook sender or adapter) holds no business rule. The sign that you broke this: a list of allowed authors, projects or kinds in a component that only moves data.

A producer does not know its consumers. It publishes each event and moves on (fire and forget): it never filters, reshapes or holds an event for one consumer, and a consumer's answer never changes what it sends next. Each consumer validates every message it receives against its own business rules, acts on what is its own, and ignores the rest with a success answer, so its rules never show up as a producer failure.

**Next:** When you turn raw data into typed data → **principle-type-system-discipline**. When a message can arrive two times → **principle-make-operations-idempotent**.
