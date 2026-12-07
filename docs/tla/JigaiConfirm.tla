---- MODULE JigaiConfirm ----
\* 祭改：信眾按「確認」時，樞理可能剛好在後台改了項目（docs/spec-jigai.md J15、J16b）。
\* 網路會延遲、會重送、會亂序；信眾手上那一頁可能是舊的。
\* 承諾：祭改單變成「已確認」時，鎖住的項目 = 信眾按確認時畫面上看到的項目（不會確認到舊項目）。
\* FIXED = FALSE：伺服器不看資料版本 → 應該找到反例。
\* FIXED = TRUE ：每次排項目、退回都把版本加一；確認要帶畫面上的版本，不一樣就回 changed（tools/jigai-sheet.gs jgConfirm）。
EXTENDS Integers, FiniteSets

CONSTANTS FIXED, MaxPlans, MaxReturns, MaxSends

VARIABLES ver, plan, status, seen, pageVer, pagePlan, flight, plans, returns, sends

vars == <<ver, plan, status, seen, pageVer, pagePlan, flight, plans, returns, sends>>

Init ==
  /\ ver = 1
  /\ plan = 0                \* 項目的樣子，用號碼代表；改一次換一個號碼
  /\ status = "pending"
  /\ seen = -1               \* 確認時信眾看到的項目（-1 = 還沒確認）
  /\ pageVer = 1
  /\ pagePlan = 0
  /\ flight = {}
  /\ plans = 0
  /\ returns = 0
  /\ sends = 0

\* 樞理排項目：只有未確認的能改（jgAfterPlan）
Plan ==
  /\ status = "pending"
  /\ plans < MaxPlans
  /\ plans' = plans + 1
  /\ plan' = plans + 1
  /\ ver' = ver + 1
  /\ UNCHANGED <<status, seen, pageVer, pagePlan, flight, returns, sends>>

\* 樞理退回重新確認（jgAfterReturn）
Return ==
  /\ status = "confirmed"
  /\ returns < MaxReturns
  /\ returns' = returns + 1
  /\ status' = "pending"
  /\ seen' = -1
  /\ ver' = ver + 1
  /\ UNCHANGED <<plan, pageVer, pagePlan, flight, plans, sends>>

\* 信眾重新整理頁面
Load ==
  /\ pageVer' = ver
  /\ pagePlan' = plan
  /\ UNCHANGED <<ver, plan, status, seen, flight, plans, returns, sends>>

\* 信眾按確認（可以按很多次）
Send ==
  /\ sends < MaxSends
  /\ sends' = sends + 1
  /\ flight' = flight \cup {[v |-> pageVer, p |-> pagePlan]}
  /\ UNCHANGED <<ver, plan, status, seen, pageVer, pagePlan, plans, returns>>

\* 伺服器處理一個確認（任何順序；同一個可以到好幾次）
Process(r) ==
  /\ status = "pending"
  /\ (FIXED => r.v = ver)
  /\ status' = "confirmed"
  /\ seen' = r.p
  /\ UNCHANGED <<ver, plan, pageVer, pagePlan, flight, plans, returns, sends>>

Next ==
  \/ Plan
  \/ Return
  \/ Load
  \/ Send
  \/ \E r \in flight : Process(r)

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ status \in {"pending", "confirmed"}
  /\ plan \in 0..MaxPlans
  /\ seen \in -1..MaxPlans

\* 鎖住的項目就是信眾看到的
ConfirmedWhatWasSeen == status = "confirmed" => seen = plan
====
