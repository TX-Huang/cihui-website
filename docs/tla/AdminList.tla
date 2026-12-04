---- MODULE AdminList ----
\* 管理頁「各戶連結與付款」列表：先秀上次的、背景再拿最新的；樞理按收款等按鈕後也會重讀。
\* 要求可以亂序處理、亂序回來（Apps Script 和網路都不保證順序）。
\* 承諾（test/source-sheet.test.mjs 12e）：要求都回來以後，畫面上是試算表最新的資料，不會被舊的回答蓋掉。
\* FIXED = FALSE：舊版，每個回答都直接畫上去 → 應該找到反例。
\* FIXED = TRUE ：每次問都編號，只畫最後一次問的回答（js/household.js latestOnly）。
EXTENDS Integers, FiniteSets

CONSTANTS FIXED, MaxWrites, MaxRefreshes

VARIABLES serverVer, shown, seq, flight, writes, refreshes

vars == <<serverVer, shown, seq, flight, writes, refreshes>>

\* 一個在路上的要求：編號 n；snap = 試算表處理它時的版本（-1 = 還沒處理）
Req == [n : Nat, snap : Int]

Init ==
  /\ serverVer = 0
  /\ shown = 0              \* 先秀的上次列表
  /\ seq = 1                \* 一進來就在背景問一次
  /\ flight = {[n |-> 1, snap |-> -1]}
  /\ writes = 0
  /\ refreshes = 1

Ask(f) == f \cup {[n |-> seq + 1, snap |-> -1]}

\* 樞理按「重新整理」
Refresh ==
  /\ refreshes < MaxRefreshes
  /\ refreshes' = refreshes + 1
  /\ seq' = seq + 1
  /\ flight' = Ask(flight)
  /\ UNCHANGED <<serverVer, shown, writes>>

\* 樞理按收款／作廢：寫進試算表，寫好以後重讀列表
Write ==
  /\ writes < MaxWrites
  /\ writes' = writes + 1
  /\ serverVer' = serverVer + 1
  /\ seq' = seq + 1
  /\ flight' = Ask(flight)
  /\ UNCHANGED <<shown, refreshes>>

\* 試算表處理一個要求（任何順序）
Process(r) ==
  /\ r.snap = -1
  /\ flight' = (flight \ {r}) \cup {[r EXCEPT !.snap = serverVer]}
  /\ UNCHANGED <<serverVer, shown, seq, writes, refreshes>>

\* 回答回到網頁（任何順序）
Deliver(r) ==
  /\ r.snap # -1
  /\ flight' = flight \ {r}
  /\ shown' = IF ~FIXED \/ r.n = seq THEN r.snap ELSE shown
  /\ UNCHANGED <<serverVer, seq, writes, refreshes>>

Next ==
  \/ Refresh
  \/ Write
  \/ \E r \in flight : Process(r) \/ Deliver(r)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ serverVer \in 0..MaxWrites
  /\ shown \in 0..MaxWrites
  /\ \A r \in flight : r.n \in 1..seq /\ r.snap \in -1..MaxWrites

\* 要求都回來了：畫面是最新的
SettledShowsLatest == flight = {} => shown = serverVer
====
