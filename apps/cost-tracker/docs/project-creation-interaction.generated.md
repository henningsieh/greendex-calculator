# Project creation panel interaction

```mermaid
stateDiagram-v2
    [*] --> editing: open
    editing --> submitting: submit (form ready, Organization not switching, no Project creation pending)
    submitting --> editing: submissionRejected
    submitting --> committed: created
```
