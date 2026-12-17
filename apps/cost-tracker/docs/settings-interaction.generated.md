# Settings interaction

```mermaid
stateDiagram-v2
    closed --> open: open (save not pending, language ready, discard confirmed if dirty)
    open --> open: select (save not pending, language ready, discard confirmed if dirty)
    open --> closed: close (save not pending, language ready, discard confirmed if dirty)
    closed --> closed: languageChange (save not pending, language ready, discard confirmed if dirty)
    open --> open: languageChange (save not pending, language ready, discard confirmed if dirty)
    closed --> closed: reset
    open --> closed: reset
```
