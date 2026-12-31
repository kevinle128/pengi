---
name: plan-architecture
description: "Decide how to approach a feature with the human before anyone writes code: the approach, libraries, data shape, contracts and risks. Shows 2 or 3 options with trade-offs, recommends one, and waits for the call. Use when a technical decision is open, or for /plan-architecture."
disable-model-invocation: false
---

# Plan Architecture

The request says what to build. This skill decides how to approach it, together with the human. You propose, they decide. The result is a set of decisions, not a list of file edits.

When a step names a principle, open that principle skill and use it for the step.

1. **Look first.** Read the request, the documents and the code it touches. List what the system already has that can do the job → **principle-redesign-from-first-principles**. Ask only what you cannot find there. When you do not know what matters most to the human (speed, cost, quality, time), ask that first, without a suggested answer, because it decides which option is best.
2. **Find the open decisions.** Go through this list and say which points do not apply:
   - the approach → **principle-exhaust-the-design-space**
   - a library or a service: fit, maturity, and what the human already uses
   - the data: entities, relations, where they are stored → **principle-foundational-thinking**, **principle-model-the-domain**
   - contracts with other systems, and security → **principle-boundary-discipline**
   - what does not exist yet and the approach needs
3. **Show 2 or 3 options that really differ** for each open decision. For each option give a concrete example, what the human gets, and what it costs.
4. **Recommend one and say why.** Judge by the goal of the human, what they know, the smallest thing that works → **principle-laziness-protocol**, and how hard it is to undo.
5. **Offer a spike when nobody knows** and a wrong choice is expensive. Write the question, the smallest test, and the rule: this result leads to X, that result leads to Y.
6. **Ask, then wait.** Send the questions that belong together as one list. Silence is not a yes. When an answer opens a new decision, go back to step 3.
7. **Record the decisions** where the project keeps them: the goal, the options you looked at, the choice in the words of the human, the reason, and what is still open.

When all decisions are made, split the work → **principle-sequence-verifiable-units**.

Adapted from [plan-architecture](https://github.com/coleam00/skills) by Cole Medin (MIT).
