---- MODULE Reservation ----
EXTENDS Naturals
CONSTANT Capacity
VARIABLES available, held
vars == <<available, held>>
Init == /\ available = Capacity
        /\ held = 0
Reserve == /\ available > 0
           /\ available' = available - 1
           /\ held' = held + 1
Release == /\ held > 0
           /\ available' = available
           /\ held' = held - 1
Next == Reserve \/ Release
Spec == Init /\ [][Next]_vars
Conservation == available + held = Capacity
Bounds == /\ available \in 0..Capacity /\ held \in 0..Capacity
====
