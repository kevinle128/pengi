---
name: principle-test-behavior-not-implementation
description: "Apply when you write, change, or keep a test. Assert what the code's users can observe, so that the test fails when that behavior breaks and keeps passing when only the internals or the current data change."
disable-model-invocation: false
---

# Test Behavior, Not Implementation

A test is a claim about what users of the code can observe through its interface: return values, errors, state they can read back, and effects on outside systems. Private helpers, internal call order, and intermediate data are implementation.

Judge each test against three imagined edits:

- **Break the behavior** (a wrong value, a skipped or doubled effect). If the test still passes, it proves nothing. The usual causes are a loose assertion, an expected value computed by the code under test, and an assertion on data the test built itself.
- **Change the internals** and keep every observable result. If the test fails, it is pinned to the implementation.
- **Change the data** (a config value, a new row, a new version of a data file) and keep the rule. If the test fails, it is pinned to today's data. The usual causes are an input read from the product's own data tables, whether the current release or a saved copy of one, and an expected count, value or list copied from that data, including a list of known exceptions.

Judge every test one by one, also inside a file that already has a finding. For each test, write down where its input comes from and where its expected value comes from, then try the three edits on each assertion. The input includes everything that the setup, a base class, a helper or a started service loads before the test runs. A config table or a data release that is loaded there is product data, even when it arrives as a recorded message.

Keep a test that catches the first edit and survives the other two. Rewrite or delete the rest. Drive the code through its public interface with a concrete input, and derive the expected value from the requirement. What an external service receives is behavior. A call to an internal helper is not. Pair "this never happens" with a case where it does happen. Assert the error type that callers branch on, not the message.

Test the rule, not the facts that happen to be true today. Data that people change over time, such as a config table or a data release, is never the input of a behavior test, even when the test passes today. The test declares its own input data, with enough different values to show the rule, and checks the result that the rule gives for them.

This is about data that is kept to run the product and that the test only borrows. A test may use the following:

- rows, or a table of cases for the rule, written for the test;
- a recorded message of another system, saved to replay one named situation, with its ids and amounts;
- the deployed configuration, when that configuration is itself what the test checks, such as a queue name or a list of accounts;
- the address of the test's own database or cache.

Two tests that were pinned to today's data:

- **A price.** The rule is "buying takes the configured price". Every price was 0, so the test accepted only "nothing is taken". Set a price to 1 and the code correctly takes 1, but the test fails. Write the test with its own prices: price 0 takes 0, price 1 takes 1.
- **A list of rows.** The rule is "each building has a complete item row". On the day the test was written, 13 buildings had an incomplete row, so the test expected exactly those 13. A new data version completed them, and the test failed although the code was correct. Write the test with its own small data: one complete row and one incomplete row, and only the incomplete one is reported.

**Next:** When a test finds a fault → **principle-fix-root-causes**. When all tests pass → **principle-prove-it-works**.
