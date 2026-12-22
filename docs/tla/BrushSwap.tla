---- MODULE BrushSwap ----
\* 把原本的字換成楷書筆順（js/brush-write.js、js/home-title.js、js/creed-write.js；規格 docs/spec-creed-write.md B5、B6、C5）。
\* 筆順檔和寫字工具用任何順序到、也可能永遠不到；原本的字任何時候都可能被人看到
\* （首頁標題：2.5 秒保底到了；道場宗旨：人捲到那裡）。
\* 承諾一 NoSwapInSight：原本的字已經被看到了，就不會再換掉。
\* 承諾二 WritesIfInTime：東西都在被看到之前到齊、也決定完了，一定是楷書。
\* FIXED = FALSE：先決定要換，才去拿寫字工具（2026-12-22 以前的做法）→ 應該找到反例。
\* FIXED = TRUE ：兩樣同時拿，都到了才決定，決定和換字是同一步（loadWriter）。
CONSTANT FIXED

VARIABLES strokes, tool, seen, decided, face, swappedInSight

vars == <<strokes, tool, seen, decided, face, swappedInSight>>

Init ==
  /\ strokes = "loading"
  /\ tool = "loading"
  /\ seen = FALSE
  /\ decided = "no"          \* no / swap / keep
  /\ face = "plain"          \* 畫面上是哪一種字
  /\ swappedInSight = FALSE

StrokesEnd == strokes = "loading" /\ strokes' \in {"here", "missing"}
              /\ UNCHANGED <<tool, seen, decided, face, swappedInSight>>

ToolEnd == tool = "loading" /\ (FIXED \/ decided = "swap") /\ tool' \in {"here", "broken"}
           /\ UNCHANGED <<strokes, seen, decided, face, swappedInSight>>

See == ~seen /\ seen' = TRUE /\ UNCHANGED <<strokes, tool, decided, face, swappedInSight>>

Swap == face' = "brush" /\ swappedInSight' = seen

DecideFixed ==
  /\ FIXED /\ decided = "no" /\ strokes # "loading" /\ tool # "loading"
  /\ IF strokes = "here" /\ tool = "here" /\ ~seen
       THEN decided' = "swap" /\ Swap
       ELSE decided' = "keep" /\ UNCHANGED <<face, swappedInSight>>
  /\ UNCHANGED <<strokes, tool, seen>>

DecideOld ==
  /\ ~FIXED /\ decided = "no" /\ strokes # "loading"
  /\ decided' = IF strokes = "here" /\ ~seen THEN "swap" ELSE "keep"
  /\ UNCHANGED <<strokes, tool, seen, face, swappedInSight>>

SwapOld ==
  /\ ~FIXED /\ decided = "swap" /\ tool = "here" /\ face = "plain"
  /\ Swap
  /\ UNCHANGED <<strokes, tool, seen, decided>>

Done == UNCHANGED vars

Next == StrokesEnd \/ ToolEnd \/ See \/ DecideFixed \/ DecideOld \/ SwapOld \/ Done

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ strokes \in {"loading", "here", "missing"}
  /\ tool \in {"loading", "here", "broken"}
  /\ seen \in BOOLEAN /\ swappedInSight \in BOOLEAN
  /\ decided \in {"no", "swap", "keep"}
  /\ face \in {"plain", "brush"}

NoSwapInSight == ~swappedInSight
WritesIfInTime == (decided # "no" /\ strokes = "here" /\ tool = "here" /\ ~seen) => face = "brush"
====
