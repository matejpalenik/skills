---- MODULE Scheduler ----
EXTENDS Naturals, FiniteSets

CONSTANT Trials, MaxAttempts, Slots, Unsafe
VARIABLES waiting, active, finished, passed, starts, cancelled, cancelAt
state == <<waiting, active, finished, passed, starts, cancelled, cancelAt>>

Init ==
    /\ waiting = Trials
    /\ active = {}
    /\ finished = {}
    /\ passed = {}
    /\ starts = 0
    /\ cancelled = FALSE
    /\ cancelAt = 0

Dispatch(t) ==
    /\ ~cancelled
    /\ t \in waiting
    /\ Cardinality(active) < Slots
    /\ starts < MaxAttempts
    /\ waiting' = waiting \ {t}
    /\ active' = active \cup {t}
    /\ starts' = starts + 1
    /\ UNCHANGED <<finished, passed, cancelled, cancelAt>>

Finish(t) ==
    /\ t \in active
    /\ active' = active \ {t}
    /\ finished' = finished \cup {t}
    /\ passed' = IF cancelled THEN passed ELSE passed \cup {t}
    /\ UNCHANGED <<waiting, starts, cancelled, cancelAt>>

Retry(t) ==
    /\ t \in active
    /\ ~cancelled
    /\ active' = active \ {t}
    /\ waiting' = waiting \cup {t}
    /\ UNCHANGED <<finished, passed, starts, cancelled, cancelAt>>

Cancel ==
    /\ ~cancelled
    /\ cancelled' = TRUE
    /\ cancelAt' = starts
    /\ UNCHANGED <<waiting, active, finished, passed, starts>>

DuplicateClaim(t) ==
    /\ Unsafe
    /\ t \in active
    /\ ~cancelled
    /\ starts' = starts + 1
    /\ UNCHANGED <<waiting, active, finished, passed, cancelled, cancelAt>>

Next == Cancel \/ \E t \in Trials : Dispatch(t) \/ Finish(t) \/ Retry(t) \/ DuplicateClaim(t)
Spec == Init /\ [][Next]_state

Partition ==
    /\ waiting \cup active \cup finished = Trials
    /\ waiting \cap active = {}
    /\ waiting \cap finished = {}
    /\ active \cap finished = {}
    /\ passed \subseteq finished

Bounded == Cardinality(active) <= Slots /\ starts <= MaxAttempts
NoDispatchAfterCancel == cancelled => starts = cancelAt

====
