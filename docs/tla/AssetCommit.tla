---- MODULE AssetCommit ----
\* 素材後台寫 GitHub（tools/asset-sheet.gs commitChanges）。規格 docs/asset-admin.md C4。
\* 每個要求：先讀 main（snapshot），在讀到的內容上加自己的改動，再把 main 指到新 commit。
\* 同時可能有：另一個後台要求（Apps Script 會同時跑）、開發的人從電腦 push。
\* 承諾：回「好了」的改動，和開發的人 push 的改動，都不會不見。
\* FIXED = FALSE：更新 main 時強制（force）→ 應該找到反例。
\* FIXED = TRUE ：不強制，main 已經不是讀到的那個就失敗、回 busy（GitHub 的 fast-forward 檢查）。
EXTENDS Integers, FiniteSets

CONSTANTS FIXED, Reqs

VARIABLES head, content, snap, seen, ack, pushed

vars == <<head, content, snap, seen, ack, pushed>>

Init ==
  /\ head = 0
  /\ content = {}
  /\ snap = [r \in Reqs |-> -1]          \* 讀到的 main 版本（-1 = 還沒讀）
  /\ seen = [r \in Reqs |-> {}]          \* 讀到的內容
  /\ ack = [r \in Reqs |-> "none"]
  /\ pushed = FALSE

Read(r) ==
  /\ ack[r] = "none" /\ snap[r] = -1
  /\ snap' = [snap EXCEPT ![r] = head]
  /\ seen' = [seen EXCEPT ![r] = content]
  /\ UNCHANGED <<head, content, ack, pushed>>

Update(r) ==
  /\ ack[r] = "none" /\ snap[r] # -1
  /\ IF FIXED /\ head # snap[r]
       THEN /\ ack' = [ack EXCEPT ![r] = "busy"]
            /\ UNCHANGED <<head, content>>
       ELSE /\ head' = head + 1
            /\ content' = seen[r] \cup {r}
            /\ ack' = [ack EXCEPT ![r] = "ok"]
  /\ UNCHANGED <<snap, seen, pushed>>

\* 開發的人在電腦上 pull 了最新的再 push（一般的 git push）
DevPush ==
  /\ ~pushed
  /\ head' = head + 1
  /\ content' = content \cup {"dev"}
  /\ pushed' = TRUE
  /\ UNCHANGED <<snap, seen, ack>>

Next == DevPush \/ \E r \in Reqs : Read(r) \/ Update(r)

Spec == Init /\ [][Next]_vars

NoLostWrite ==
  /\ \A r \in Reqs : ack[r] = "ok" => r \in content
  /\ pushed => "dev" \in content
====
