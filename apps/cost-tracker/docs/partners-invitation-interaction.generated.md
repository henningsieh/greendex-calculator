# Partners invitation panel interaction

```mermaid
stateDiagram-v2
    idle --> selected: selectInvitation
    selected --> selected: selectInvitation
    idle --> idle: closePanel
    selected --> idle: closePanel
    selected --> idle: invitationClosed (completion belongs to the current selection)
    selected --> idle: leaveScope
```
