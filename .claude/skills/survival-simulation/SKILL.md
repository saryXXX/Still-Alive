---
name: survival-simulation
description: Rules for needs, the fictional disease, weather and seasons in STILL ALIVE. Use when working on health, infection, climate or balance.
---
The design is in `game.md`: disease in section 4, needs in 7 and 8, difficulty in 30, climate in 31.

# Disease
- Keep separate: exposure, infection, incubation, symptoms, progression, recovery, death.
- Exposure = source strength x closeness x time x poor ventilation x climate x difficulty.
- Climate and difficulty together stay between x0.4 and x2.5.
- Exposure is never certain infection, and nobody is ever immune.
- Never tell the player they are infected. Show symptoms, which can have other causes.
- It is an invented gameplay model. Do not use real pathogen data.

# Climate
- One climate state that other systems read. 12 days per season, starting in early autumn.
- Cold, wet and tired lower general condition. They never cause the pandemic disease by themselves.

# Balance
- Simulate many runs in a test and check the spread of results, not one lucky run. Use a seeded generator.
- Every way to die needs a warning the player could have noticed.
