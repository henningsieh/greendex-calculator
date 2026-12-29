----------------------- MODULE OrganizationSwitch -----------------------
VARIABLES scope, status, save, startedIn, shownIn

vars == <<scope, status, save, startedIn, shownIn>>

Init ==
    /\ scope = "A"
    /\ status = "idle"
    /\ save = "ready"
    /\ startedIn = "none"
    /\ shownIn = "none"

\* The session evidence is independent of the mutation status used by the UI.
SafeScopes == {"A", "confirmedA"}
SaveOnlyForA == startedIn = "none" \/ startedIn \in SafeScopes
FeedbackOnlyForA == shownIn = "none" \/ shownIn \in SafeScopes

Blocked == status \in {"pending", "success"}

StartSwitch ==
    /\ scope = "A"
    /\ scope' = "switching"
    /\ status' = "pending"
    /\ UNCHANGED <<save, startedIn, shownIn>>

RejectSwitch ==
    /\ scope = "switching"
    /\ scope' = "checking"
    /\ UNCHANGED <<status, save, startedIn, shownIn>>

\* These are the possible returns or throws from the switch mutation function.
SwitchResponse ==
    /\ scope = "switching"
    /\ scope' \in {"accepted", "lost"}
    /\ UNCHANGED <<status, save, startedIn, shownIn>>

FreshSession ==
    /\ scope = "checking"
    /\ scope' \in {"confirmedA", "unconfirmed"}
    /\ UNCHANGED <<status, save, startedIn, shownIn>>

SettleSwitch ==
    /\ status = "pending"
    /\ scope \in {"accepted", "lost", "confirmedA", "unconfirmed"}
    /\ status' = IF scope = "confirmedA" THEN "error" ELSE "success"
    /\ UNCHANGED <<scope, save, startedIn, shownIn>>

Reload ==
    /\ status = "success"
    /\ status' = "reloaded"
    /\ UNCHANGED <<scope, save, startedIn, shownIn>>

Submit ==
    /\ status # "reloaded"
    /\ save = "ready" /\ ~Blocked
    /\ startedIn' = scope
    /\ save' = "saving"
    /\ UNCHANGED <<scope, status, shownIn>>

SaveResponse ==
    /\ status # "reloaded"
    /\ save = "saving"
    /\ save' \in {"saved", "failed"}
    /\ UNCHANGED <<scope, status, startedIn, shownIn>>

\* Both callbacks wait. Recheck the live guard in the continuation.
WaitForSwitch ==
    /\ status # "reloaded"
    /\ save \in {"saved", "failed"} /\ status # "pending"
    /\ save' = IF Blocked THEN "suppressed" ELSE "resuming"
    /\ UNCHANGED <<scope, status, startedIn, shownIn>>

PresentResult ==
    /\ status # "reloaded"
    /\ save = "resuming"
    /\ shownIn' = IF Blocked THEN "none" ELSE scope
    /\ save' = IF Blocked THEN "suppressed" ELSE "shown"
    /\ UNCHANGED <<scope, status, startedIn>>

Done ==
    /\ (status = "reloaded" \/ (status = "error" /\ save \in {"suppressed", "shown"}))
    /\ UNCHANGED vars

Next ==
    \/ StartSwitch
    \/ RejectSwitch
    \/ SwitchResponse
    \/ FreshSession
    \/ SettleSwitch
    \/ Reload
    \/ Submit
    \/ SaveResponse
    \/ WaitForSwitch
    \/ PresentResult
    \/ Done
=============================================================================
