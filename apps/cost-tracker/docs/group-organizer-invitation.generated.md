# Group Organizer Invitation lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending: issue
    pending --> pending: resend (unexpired and Project active)
    pending --> accepted: accept (unexpired, active Project and verified recipient email)
    pending --> cancelled: cancel (unexpired and Project active)
    pending --> cancelled: archive
    pending --> expired: expire
```
