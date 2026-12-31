---
name: principle-redesign-from-first-principles
description: "Apply before you design, split into tasks, delegate, or ask the user about a new table, function, service, or flow, and when integrating a new requirement into an existing design. See what the system already has and reuse it first, then design."
disable-model-invocation: false
---

# Redesign From First Principles

When integrating a change, don't bolt it onto the existing design. Redesign as if the requirement had been a foundational assumption from the start.

- Before you design, open the lists of what the system already has: tables, functions, services, flows. Write a comparison: what is needed, what already exists, and whether to reuse it, extend it, or create something new. Create something new only when you can say why nothing that exists fits. A proposal without this comparison is not finished.
- A new store or flow next to an existing owner is a bolt-on, even when it touches no existing file.
- Read all affected files and understand the current design
- Ask: "if we were writing this from scratch with this new requirement, what would we build?"
- Propagate the change through every reference: types, docs, examples, rationale sections
- Think about the whole redesign, then deliver it incrementally

This is the method for preserving option value when integrating changes into an existing design.

**Next:** When you choose the data shape → **principle-foundational-thinking**. When more than one design is possible → **principle-exhaust-the-design-space**. When you need a decision → **principle-never-block-on-the-human**.
