# Persistent Autonomous Tasks — RC1 preview

Tasks / Secretary: choose Low, Normal (default) or High. Priority is persisted, affects only eligible due tasks and never preempts running work. Equal priority retains due-time and insertion order. A large backlog of high-priority work can delay lower priorities. Existing records without a priority remain normal; no migration is required.

One-shot local resource snapshots may opt into one automatic retry, 30 seconds after failure. The allowance is consumed when scheduled, persisted across restart and never reset by manual retry. No automatic retry for interrupted/cancelled jobs, AI, research, dataset, reminders, briefings or repeating tasks. Existing global pause, individual pause/cancel, emergency stop and desktop busy checks still apply. A queued retry can be delayed by those gates. No new network or AI provider calls. No arbitrary shell or new tools.

AI/research checkpoint progress and manual continuation are existing behavior: retry from the last saved stage, not from unsaved intermediate output. Running jobs at crash/restart remain interrupted and require manual retry. The app must be running (tray is sufficient); no Windows service or wake-from-sleep is installed. Queue contents are local but not encrypted. Task dependency graphs and automatic replay of interrupted jobs are not included.

Windows UAT: create low/normal/high one-shot jobs due together; verify eligible order, no preemption, and persistence after restart. Try resource retry with a controlled failure; check the 30s delay, one retry cap and cancellation. Confirm emergency stop and original recurring reminder behavior. Existing Windows build/typecheck and actual telemetry are required.

Independent implementation inspired by OpenJarvis scheduling concepts; no upstream code copied.
