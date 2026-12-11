---- MODULE Before ----
EXTENDS Naturals, FiniteSets
CONSTANT Workers
VARIABLES ready, owners
vars == <<ready, owners>>
Init == /\ ready = {}
        /\ owners = {}
Inspect(w) == /\ owners = {}
              /\ w \notin ready
              /\ ready' = ready \cup {w}
              /\ UNCHANGED owners
Commit(w) == /\ w \in ready
             /\ owners' = owners \cup {w}
             /\ ready' = ready \ {w}
Next == \E w \in Workers : Inspect(w) \/ Commit(w)
Spec == Init /\ [][Next]_vars
UniqueOwner == Cardinality(owners) <= 1
====
