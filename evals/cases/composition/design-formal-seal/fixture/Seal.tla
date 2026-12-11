---- MODULE Seal ----
EXTENDS Naturals
VARIABLES state, count
vars == <<state, count>>
Init == /\ state = "accepted" /\ count = 0
Claim == /\ state = "accepted" /\ state' = "in-progress" /\ UNCHANGED count
Complete == /\ state = "in-progress" /\ state' = "done" /\ count' = count + 1
Replay == /\ state = "done" /\ UNCHANGED state /\ count' = count + 1
Next == Claim \/ Complete \/ Replay
Spec == Init /\ [][Next]_vars
ExactlyOnce == count <= 1
====
