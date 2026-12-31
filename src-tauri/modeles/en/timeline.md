---
date: {{date}}
type: timeline
tags: [timeline]
---
# {{titre}}

- Server:
- Authorized window:
- Who leads, who decides:
- Where to follow along (channel, phone):
- Latest time to roll back:

## Schedule

Change the start time on the first line, "Backup": all the others follow.

```mermaid
gantt
    title Server deployment
    dateFormat YYYY-MM-DD HH:mm
    axisFormat %H:%M
    tickInterval 30minute
    section Preparation
    Backup                  :a1, {{date}} 20:00, 20m
    Server creation         :a2, after a1, 15m
    section Installation
    System and updates      :b1, after a2, 30m
    Security and monitoring :b2, after b1, 20m
    Application             :b3, after b2, 25m
    section Switchover
    Tests                   :c1, after b3, 20m
    Decision                :milestone, m1, after c1, 0m
    Traffic switchover      :crit, c2, after c1, 10m
    Watching                :c3, after c2, 30m
```

## Minute by minute

| Mark | Duration | Step | Who | Done when | Actual time |
| --- | --- | --- | --- | --- | --- |
| T+0:00 | 20 min | Backup |  | a restore has been tried |  |
| T+0:20 | 15 min | Server creation |  | it answers on the network |  |
| T+0:35 | 30 min | System and updates |  | no update is left pending |  |
| T+1:05 | 20 min | Security and monitoring |  | a test alert has come in |  |
| T+1:25 | 25 min | Application |  | the service starts without errors |  |
| T+1:50 | 20 min | Tests |  | every item of the test list is ticked |  |
| T+2:10 |  | Decision: go or no-go |  | the person who decides has answered |  |
| T+2:10 | 10 min | Traffic switchover |  | users reach the new server |  |
| T+2:20 | 30 min | Watching |  | no new error |  |
| T+2:50 |  | End |  | the end has been announced |  |

## Before the start

- [ ] Backup checked
- [ ] Access and passwords tried by the people involved
- [ ] Users told about the time and the duration
- [ ] Rollback written and tried

## Rollback

- We roll back if:
- Duration of the rollback:

1. 

## Review

- Gaps with the schedule:
- To change next time:
