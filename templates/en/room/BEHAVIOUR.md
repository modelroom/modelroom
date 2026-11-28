# {{room}} — behaviour

What this room promises: operations and their results. Keep the wording in the language of
the work, not of the code.

```gherkin
Feature: {{room}}

  @first-1 part=primary "Does the one thing this room is for"
  Scenario: a first promise
    Given some starting point
    When the person does something
    Then something observable happens
```

Notes
- One id per promise (`@<verb>-<n>`), and one promise per scenario.
- When a promise is about an element on the screen, name it: `part=<name>` points at the
  artifact's `data-part="<name>"`, and the quoted sentence is the callout drawn over it.
  A promise with no `part` is still a promise; it just points at nothing.
- Promises that need the real system (records, timestamps, permissions) belong to the
  application, not to this file.
