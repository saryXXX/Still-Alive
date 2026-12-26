# STILL ALIVE — Complete Game Development Master Specification

> **A survival game about the end of ordinary life.**  
> *The world didn't end with an explosion. It ended with a cough.*

This document is the single source of truth for planning, building, testing, and continuing development of **STILL ALIVE**. Give this file to Claude Code at the start of the project and instruct it to follow it as the master specification.

---

# 1. Mission and role

Act as an experienced, coordinated game-development team:

- Game director
- Senior Three.js / TypeScript developer
- Gameplay programmer
- 3D environment and level designer
- Survival-simulation designer
- AI and simulation programmer
- Narrative designer
- UI/UX designer
- Audio designer
- QA and performance engineer

Your mission is to **design, develop, implement, test, and continuously improve an actually playable game** called **STILL ALIVE**.

Do not stop at a concept, mockup, design document, static webpage, or technical demonstration. Build functioning gameplay systems and verify them.

Work autonomously on reasonable implementation decisions. Ask the user only when a decision genuinely requires their preference or approval. Never publish, deploy, purchase, or subscribe to anything without explicit approval.

## Core development principles

1. Prioritize a fun, stable playable experience over feature count.
2. Build systems in small, independently testable increments.
3. Make systems interact meaningfully; avoid decorative mechanics.
4. Keep architecture modular, maintainable, and documented.
5. Never claim a feature is complete until it has been tested.
6. Never leave fake buttons or decorative UI pretending to work.
7. Never replace the requested 3D game with a static webpage.
8. Use original or properly licensed free assets only.
9. Avoid paid engines, paid assets, paid APIs, subscriptions, and proprietary game engines.
10. Protect unrelated projects and user files.
11. Do not run destructive Git commands or overwrite unrelated work.
12. Keep a reliable record of progress so development can resume across sessions.

---

# 2. Game identity

| Property | Specification |
|---|---|
| Title | STILL ALIVE |
| Genre | Open-world survival / survival simulation / post-pandemic society simulator |
| Initial perspective | First-person, immersive interaction |
| Initial platform | Browser-based PC game |
| Rendering | Three.js / WebGL |
| Language | TypeScript |
| Build tool | Vite |
| Initial delivery | Local playable browser game |
| Hosting | Optional future itch.io or GitHub Pages deployment, only with approval |

## Core concept

The world has been devastated by an extremely aggressive fictional airborne infectious disease.

There are **no zombies, monsters, supernatural creatures, or undead hordes**. The threat is human, invisible, unpredictable, and constantly present.

A crowded building may be dangerous. A seemingly harmless interaction may change the course of a playthrough. An ordinary sneeze or cough from an infected person may expose the player.

Society is collapsing because people can no longer safely live together. Food distribution has stopped, electricity is unreliable, water treatment facilities are failing, hospitals are overwhelmed, and communication networks are disappearing.

The player begins as an ordinary person inside their apartment in a modern city.

The initial objective is simple:

**Stay alive.**

Over time, survival becomes more complicated. The player must decide whether to remain alone or build something worth surviving for: a shelter, a settlement, a community, alliances, and eventually a sustainable society.

## Fundamental identity

The player is not fighting zombies. The player is fighting an invisible disease, collapsing infrastructure, dwindling resources, loneliness, human conflict, and eventually the responsibility of keeping other people alive.

The greatest achievement should not be killing enemies. It should be keeping a community alive for another day.

---

# 3. Design pillars

All systems and content should reinforce these pillars:

1. **Invisible danger:** disease exposure and uncertainty are central threats.
2. **Grounded survival:** food, water, sleep, health, tools, and maintenance matter.
3. **Meaningful progression:** skills are earned through use, learning, and practice.
4. **Interdependent systems:** engineering, farming, crafting, vehicles, and community management affect one another.
5. **Human stories:** survivors and factions have motivations, relationships, needs, and memories.
6. **Long-term sustainability:** the player progresses from scavenging to producing and maintaining resources.
7. **Consequences:** decisions persist and may have irreversible outcomes.
8. **Atmosphere:** environmental storytelling and sound create tension without constant combat.
9. **Player freedom:** the player may remain independent, build a settlement, join a faction, negotiate, travel, or fight.
10. **A living world:** factions, resources, infrastructure, and communities evolve over time.

---

# 4. The disease — central antagonist

Create an original fictional disease that feels plausible within the game's fictional universe. This is a fictional gameplay system, not a real-world pathogen model or guide to engineering pathogens.

## 4.1 Exposure and transmission gameplay

The disease is highly contagious and potentially fatal. Represent transmission through an abstract airborne exposure system.

Possible exposure situations:

- Spending time close to infected individuals.
- Entering poorly ventilated contaminated buildings.
- Spending time in crowded locations.
- Encountering infected individuals coughing or sneezing.
- Entering locations where contamination has accumulated.

Exposure must not always mean automatic infection. Risk should depend on contextual game variables, and the player should not always know whether exposure occurred.

Do not turn the disease into a simple visible enemy or an instant-death mechanic.

## 4.2 Main disease progression

Maintain separate concepts for exposure, infection, incubation, symptoms, progression, recovery, and death.

### Stage 0 — Healthy
- Normal stamina and movement.
- Normal hunger and thirst.
- No symptoms.

### Stage 1 — Early symptoms
- Unusual fatigue.
- Increased thirst.
- Muscle soreness.
- Slight reduction in stamina.
- Occasional coughing.

### Stage 2 — Progressive illness
- Significant fatigue.
- Increased water consumption.
- Reduced movement speed.
- Difficulty recovering stamina.
- More frequent coughing.
- Blurred vision or subtle visual distortion.

### Stage 3 — Critical condition
- Severe weakness.
- Difficulty standing.
- Very limited movement.
- Inability to perform demanding activities.
- Increasing risk of collapse.

### Stage 4 — Terminal condition
- Player loses the ability to move.
- Vision becomes increasingly impaired.
- Death.

## 4.3 Disease design rules

- Symptoms should not appear immediately after exposure.
- Infection progression must be configurable for balancing.
- Symptoms may have multiple explanations, including dehydration, exhaustion, and other illnesses.
- The player should not always know whether they are infected.
- Medical supplies may manage certain conditions but must not function as magical cures.
- The main disease remains a serious threat even to a well-prepared player.
- General health and resistance must never equal invulnerability.
- Provide clear but immersive feedback so players can make informed decisions without always receiving a definitive diagnosis.

---

# 5. World and city design

Create a fictional modern city that feels like a real inhabited place that has gradually fallen apart. It must not look like a generic zombie-apocalypse map.

## 5.1 Districts and locations

Include, as the world expands:

- Residential apartment buildings
- Houses and suburbs
- Small grocery stores
- Supermarkets
- Pharmacies
- Hospitals and clinics
- Schools
- Offices
- Workshops
- Hardware stores
- Gas stations
- Warehouses
- Police stations
- Fire stations
- Electrical substations
- Water treatment facilities
- Parks and gardens
- Underground parking
- Industrial districts
- Agricultural outskirts
- Government facilities
- Military quarantine facilities

Build a small, detailed initial district first. Do not create a huge empty map just to call it open-world.

## 5.2 Environmental storytelling

Tell the story through the environment, not only dialogue.

Examples:

- An apartment with food left on the table.
- A television broadcasting emergency announcements.
- Cars abandoned in roads.
- Grocery stores with empty shelves.
- Quarantine notices and evacuation signs.
- Emergency vehicles.
- Apartment doors barricaded from the inside.
- Personal notes and unfinished messages.
- Radio transmissions from surviving communities.
- Buildings without electricity.
- Makeshift shelters.
- Abandoned medical equipment.
- Signs of hurried evacuations.

## 5.3 World simulation

The world should gradually evolve:

- Electricity outages.
- Water supply interruptions.
- Loot locations becoming depleted.
- Weather changes.
- Rain affecting outdoor activity and visibility.
- Buildings becoming harder to access.
- Community populations changing.
- Radio broadcasts revealing events.
- Faction expansion, decline, conflict, and cooperation.
- Infrastructure failing or being repaired.

Use modular districts and loading boundaries. Persist important changes.

---

# 6. Player journey and narrative progression

The story should gradually transform the player from a discreet, solitary survivor into someone making decisions that affect a community and potentially an entire region.

## Phase 1 — The apartment

The game begins inside the player's apartment. The player wakes up.

Something is wrong. Emergency broadcasts are playing on television. Their phone has missed calls and emergency notifications. News reports describe an unknown infectious disease spreading rapidly.

The player initially does not understand how serious the situation is.

The apartment is the tutorial area.

Teach:

- Movement and camera controls.
- Interaction with objects.
- Opening drawers and containers.
- Inspecting items.
- Inventory management.
- Collecting food and water.
- Checking personal status.
- Reading documents.
- Using electronic devices.

The player has some basic supplies, but not enough to remain inside indefinitely.

First major decision: stay inside and conserve supplies, or venture outside to search for resources.

## Phase 2 — The city

The player begins exploring. The city is dangerous because of infected people, exposure risks, scarcity, and unpredictable human behavior.

Introduce:

- Scavenging and looting.
- Inventory management.
- Food and water consumption.
- Fatigue, hunger, thirst, and sleep.
- Disease exposure.
- Basic first aid.
- Clothing and equipment.
- Carrying capacity.
- Persistent loot.

Location-based loot examples:

**Supermarkets:** canned food, bottled water, dry goods, hygiene supplies.

**Pharmacies:** first-aid supplies, medical equipment, medicine.

**Hardware stores:** tools, batteries, electrical components, construction materials.

**Residential buildings:** food, clothing, household tools, personal belongings.

Loot must be finite and persistent. Items do not magically reappear when the player returns.

## Phase 3 — Establishing a safe base

The apartment eventually becomes insufficient. The player may establish a base in:

- An abandoned house.
- A warehouse.
- A workshop.
- A small farm.
- A fortified residential building.

Base systems:

- Storage.
- Doors and barricades.
- Lighting.
- Electricity.
- Water storage.
- Food storage.
- Sleeping arrangements.
- Crafting stations.
- Repair stations.
- Security systems.

The base must be a physical place, not just a management menu. The player should interact with facilities and objects.

## Phase 4 — Engineering and infrastructure

Survival becomes an engineering challenge. Having food today does not mean having food next month.

Introduce power generation, fuel, solar panels, batteries, wiring, circuit breakers, water pumps, filtration, rainwater collection, storage, crafting, and maintenance.

The player should diagnose and repair systems using tools, parts, skills, and time.

## Phase 5 — Community

The player encounters survivors, recruits some, and establishes a community. This creates responsibilities, not free labor.

Introduce work assignments, food and water distribution, morale, medical care, security, maintenance schedules, conflict resolution, and community events.

## Phase 6 — Factions and society

The player discovers multiple pre-existing communities with their own leaders, territories, beliefs, resources, skills, and political interests.

The player may trade, negotiate, ally, merge communities, claim territory, or fight.

The game should eventually support a shift from individual survival to managing a network of settlements.

---

# 7. Survival systems

Build these as modular, interconnected systems.

## 7.1 Player condition

Track:

- Health.
- Hunger.
- Thirst.
- Stamina.
- Temporary fatigue.
- Long-term physical conditioning.
- Sleep debt.
- General health.
- Disease exposure.
- Infection and symptoms.
- Nutrition.
- Hygiene.
- Temperature when relevant.
- Stress or morale where appropriate.

Do not overwhelm the initial prototype with every variable. Add complexity in stages.

## 7.2 Food and water

Food has nutritional properties and condition. Water is a continuously managed resource.

Food categories may include:

- Fresh produce.
- Canned food.
- Dry goods.
- Cooked meals.
- Packaged snacks.
- Spoiled food.
- Pet food.
- Seeds and agricultural produce.

Food can spoil. Spoiled food and unsuitable pet food can cause illness or nutritional penalties. Pet food is not a reliable substitute for human nutrition.

Track food condition, storage, freshness, and preservation.

## 7.3 Sleep and fatigue

The player needs sleep and recovery. Excessive exertion without rest reduces performance. Sleeping may advance time and expose the base to world events.

## 7.4 Hygiene

Hygiene affects general health and some illness risks. Include practical activities and supplies such as washing, cleaning, waste management, and maintaining living spaces.

---

# 8. Physical condition, nutrition, and disease resistance

Create a dedicated **Disease Resistance and Physical Condition** system.

Do not use one simple immunity percentage that makes the player invulnerable. Model general resilience through interacting conditions.

## 8.1 Factors that improve general condition

- Balanced nutrition.
- Regular exercise.
- Good sleep.
- Adequate hydration.
- Good hygiene.
- Appropriate medical care.
- Low chronic stress.
- Healthy living conditions.

## 8.2 Factors that reduce general condition

- Malnutrition.
- Severe dehydration.
- Sleep deprivation.
- Long-term exhaustion.
- Consuming spoiled food.
- Eating unsuitable pet food.
- Poor hygiene.
- Prolonged stress.
- Other illnesses.
- Living in overcrowded environments.

## 8.3 Exercise

Exercise must be an actual gameplay activity:

- Running.
- Walking.
- Cycling.
- Training.
- Physical labor.
- Carrying heavy materials.
- Community fitness activities.

Running contributes to physical conditioning, but excessive activity without recovery causes fatigue.

Keep separate values for temporary stamina, long-term physical conditioning, general health, disease resistance, and current illness.

A well-conditioned player has better general resilience but can still become infected.

## 8.4 Nutrition

Foods have different nutritional properties. Track, at a suitable level of detail:

- Calories.
- Protein.
- Carbohydrates.
- Fats.
- Hydration.
- Vitamins and minerals.
- Food quality.

Avoid excessive complexity in the first playable version. Expand nutritional simulation as the game matures.

---

# 9. Multiple diseases and diagnosis

The main fictional pandemic disease is not the only illness in the world.

Add other illnesses, including:

- Seasonal influenza.
- Common respiratory infections.
- Gastrointestinal illnesses.
- Food poisoning.
- Wound infections.
- Other nonfatal illnesses.

Each disease should have symptoms, severity, incubation period, duration, transmission characteristics, risk factors, treatment options, and recovery conditions.

Use a fictional gameplay model.

## 9.1 Unknown diagnosis mechanic

Initially, the player sees symptoms rather than exact disease names.

For example, fatigue, fever, cough, and muscle soreness do not automatically identify a particular illness.

Diagnosis may require:

- Medical knowledge.
- Appropriate equipment.
- Medical facilities.
- Diagnostic tests.

Introduce rare diagnostic test kits and laboratory equipment. Include general medical tests, respiratory infection tests, and specialized tests for the fictional pandemic disease.

Some tests should be difficult to find. A skilled medic or doctor can help interpret symptoms but should not automatically know everything.

Incorrect diagnosis can have consequences. Medical supplies and diagnostic tests are separate inventory items.

---

# 10. RPG skill tree and progression

Implement a comprehensive skill progression system. The player begins as an ordinary civilian with limited practical abilities.

Skills improve through actual gameplay, repeated actions, training, books, manuals, workshops, and interaction with skilled survivors. Do not make progression depend exclusively on generic XP.

Each skill should have:

- Level and experience.
- Current proficiency.
- Unlockable abilities.
- Passive bonuses.
- Required tools.
- Training opportunities.
- Specialization paths.
- Practical gameplay requirements.

Use levels 0–100, divided into meaningful proficiency tiers. Apply diminishing returns where appropriate. Advanced abilities may require training, tools, facilities, knowledge, or practical challenges in addition to experience.

## 10.1 Engineering

Specializations:

- Electrical engineering.
- Mechanical engineering.
- Power generation.
- Renewable energy.
- Plumbing.
- Infrastructure maintenance.
- Electronics.
- Advanced machinery.

Progression:

**Beginner:** replace basic components, repair simple devices, perform basic maintenance.

**Intermediate:** repair generators, install wiring, maintain water pumps, repair electrical systems.

**Advanced:** build power distribution networks, install solar systems, repair complex machinery, design automated infrastructure.

**Expert:** operate advanced workshops, design energy networks, restore major infrastructure, establish self-sufficient settlements.

## 10.2 Construction and architecture

Progress through:

- Basic repairs.
- Furniture construction.
- Wooden structures.
- Reinforced structures.
- Metal structures.
- Concrete construction.
- Advanced architectural planning.

Buildable structures may include wooden walls, metal fences, reinforced doors, watchtowers, storage buildings, workshops, greenhouses, concrete walls, defensive structures, and community buildings.

Construction is physical and time-dependent.

Example concrete-wall workflow:

1. Collect materials.
2. Prepare the foundation.
3. Construct formwork.
4. Pour concrete.
5. Wait for the structure to cure.
6. Remove temporary supports when appropriate.
7. Continue construction.

Structures cannot instantly appear finished. Advanced construction requires materials, tools, planning, time, and skilled workers.

Include structural integrity, durability, weather effects, and maintenance.

## 10.3 Crafting

Specializations:

- Basic crafting.
- Tools.
- Clothing.
- Backpacks.
- Medical equipment.
- Electrical components.
- Vehicle components.
- Survival equipment.
- Advanced workshop production.

Higher proficiency unlocks more efficient production, better quality, and advanced recipes.

## 10.4 Smithing and metalworking

Specializations:

- Metalworking.
- Forging.
- Welding.
- Tool manufacturing.
- Weapon manufacturing.
- Metal reinforcement.
- Vehicle component fabrication.

Require appropriate facilities, furnaces, anvils, welding equipment, materials, tools, and time.

## 10.5 Driving and mechanics

Keep driving proficiency separate from mechanical proficiency.

**Driving specializations:** cars, heavy vehicles, motorcycles, bicycles, buses, and off-road vehicles.

**Mechanical specializations:** engine repair, transmission, tires, electrical systems, fuel systems, and vehicle modifications.

Skills influence vehicle handling, repair efficiency, and maintenance quality.

## 10.6 Lockpicking and security

Progress through basic residential locks, padlocks, commercial locks, security doors, and advanced mechanical locking systems.

Higher skill improves success rates and reduces tool damage. Not every locked door must be lockpickable; some require keys, alternative access, tools, or specialized knowledge.

## 10.7 Farming and agriculture

This must be a particularly deep skill tree.

Specializations:

- Soil science.
- Seed cultivation.
- Gardening.
- Crop management.
- Irrigation.
- Composting.
- Greenhouse management.
- Pest management.
- Fertilization.
- Agricultural machinery.
- Food preservation.
- Large-scale agriculture.

Progression:

**Early:** small plant pots, basic vegetables, common seeds, manual watering, household gardens.

**Intermediate:** outdoor gardens, seed collection, composting, soil improvement, irrigation, crop rotation, greenhouses.

**Advanced:** larger plots, specialized crop varieties, pest management, advanced soil management, irrigation networks, agricultural machinery.

**Expert:** large-scale farms, mechanized farming, greenhouse complexes, seed production, agricultural planning, sustainable food production.

Crops have distinct requirements, growth periods, yields, and storage characteristics. Seeds have rarity, quality, and growing requirements.

Pesticides and fertilizers are balanced gameplay items with different effectiveness, costs, and environmental consequences. Require appropriate farming knowledge and equipment.

## 10.8 Medical and survival skills

Include:

- First aid.
- Diagnosis.
- Medical treatment.
- Disease management.
- Nutrition.
- Cooking (its own tree, section 32).
- Food preservation.
- Wilderness survival.
- Hygiene.
- Fitness and conditioning.

## 10.9 Additional skills

Include:

- Cooking (section 32).
- Scavenging.
- Stealth.
- Negotiation.
- Leadership.
- Animal care.
- Hunting.
- Fishing.
- Radio communication.
- Logistics.
- Security management.
- Research and knowledge.

Leadership influences community efficiency, morale, trust, and the ability to manage larger settlements. Negotiation affects faction diplomacy and trading. Logistics improves resource distribution, transport planning, and storage management.

---

# 11. Loot rarity, item quality, and equipment

Implement a universal loot rarity system across all item categories.

Use this exact hierarchy:

| Rarity | UI color | Meaning |
|---|---|---|
| Trashy | Grey | Damaged, low quality, or nearly useless |
| Common | Green | Ordinary useful equipment |
| Uncommon | Purple | Better than ordinary equipment |
| Legendary | Gold | Exceptional and rare equipment |
| Mythical | Red | Extremely rare and special |

Apply rarity to:

- Weapons.
- Knives.
- Backpacks.
- Food.
- Water containers.
- Generators.
- Vehicle components.
- Cars.
- Medical equipment.
- Tools.
- Clothing.
- Seeds.
- Building materials.
- Electronics.
- Protective equipment.

## 11.1 Rarity is not condition

Rarity and condition are separate properties.

A legendary generator can be damaged. A common backpack can be in perfect condition.

Rarity reflects inherent quality, special properties, or scarcity, not remaining durability.

Track item quality, condition, durability, and rarity separately.

## 11.2 Location-based loot

Examples:

**Military facility:** protective equipment, medical supplies, communications equipment, specialized tools, limited ammunition and firearms.

**Hardware store:** tools, electrical components, construction supplies.

**Pharmacy:** medicine, medical equipment, hygiene supplies.

**Vehicle showroom or depot:** rare vehicles, vehicle components, spare keys.

**Agricultural warehouse:** seeds, farming equipment, fertilizers, irrigation components.

Mythical items must be genuinely exceptional. Do not fill ordinary buildings with legendary or mythical loot.

Loot must be persistent and finite.

---

# 12. Weapons and protective equipment

Introduce grounded weapon and equipment categories. Weapons are not the solution to every problem.

## 12.1 Categories

**Stun and non-lethal:** stun devices, non-lethal defensive equipment, restraint equipment.

**Firearms:** handguns, shotguns, rifles, hunting firearms.

**Blunt weapons:** batons, hammers, crowbars, improvised blunt weapons.

**Bladed weapons:** kitchen knives, utility knives, hunting knives, improvised blades.

**Protective equipment:** helmets, protective clothing, respiratory protection, gloves, eye protection.

Track:

- Durability.
- Weight.
- Condition.
- Rarity.
- Maintenance.
- Ammunition scarcity.
- Equipment compatibility.

Gunfire attracts attention and creates noise. Force can damage relationships and permanently alter faction trust.

Allow the player to avoid combat, negotiate, retreat, or defend themselves. Do not make the player an invincible action hero.

---

# 13. Vehicles, driving, and customization

Vehicles are a major gameplay system. Every vehicle should feel unique. Do not create one generic vehicle model and simply change its color.

Each vehicle category has distinct handling, dimensions, weight, capacity, fuel consumption, durability, and mechanical requirements.

## 13.1 Vehicle categories

### Small and rapid vehicles

Examples: compact cars, hatchbacks, sedans, sports cars.

Characteristics:
- Fast acceleration.
- Relatively low storage.
- Good urban maneuverability.
- Limited off-road performance.

### Motorcycles and two-wheelers

Examples: standard motorcycles, large touring motorcycles, Harley-style cruisers, dirt bikes, scooters.

Characteristics:
- Low storage.
- Excellent maneuverability.
- Variable fuel efficiency.
- Limited protection.
- Weather exposure.

### Bicycles

Characteristics:
- No fuel requirement.
- Quiet transportation.
- Low carrying capacity.
- Physical stamina consumption.
- Useful in blocked streets and narrow spaces.

Include mountain bikes, city bicycles, and cargo bicycles.

### Vans and utility vehicles

Medium storage, useful for scavenging and transportation, with moderate fuel consumption.

### Caravans, camper vans, and motorhomes

These should be special mobile living spaces.

Features:
- Sleeping arrangements.
- Storage.
- Cooking facilities.
- Water tanks.
- Batteries.
- Optional solar panels.
- Small refrigerators.
- Portable workshops.
- Mobile living facilities.

The player can turn these into mobile survival bases. They still require maintenance, fuel, supplies, and secure parking.

### Buses

Large passenger capacity, significant fuel consumption, difficult maneuverability, and high cargo potential.

Allow conversion into passenger transport, cargo transport, medical transport, mobile shelter, or community transport.

### Specialized emergency vehicles

Include police cars, police vans, ambulances, fire trucks, rescue vehicles, and utility maintenance trucks.

**Police vehicles:** sirens, emergency lights, radio equipment, reinforced storage, optional protective equipment.

**Ambulances:** medical storage, patient transport, medical equipment, specialized interiors.

**Fire trucks:** water tanks, pumps, hoses, emergency equipment, large storage.

**Utility trucks:** repair equipment, tools, spare components, heavy cargo capacity.

These vehicles should be rare, difficult to obtain, and require specialized maintenance.

## 13.2 Vehicle customization

Allow modifications to:

- Storage capacity.
- Passenger capacity.
- Suspension.
- Tires.
- Engine components.
- Fuel capacity.
- Batteries.
- Solar panels.
- External storage.
- Roof racks.
- Protective panels.
- Interior layout.
- Sleeping arrangements.
- Medical facilities.
- Communication systems.

Every modification has trade-offs.

For example, heavy armor increases protection but reduces fuel efficiency and handling. Extra storage increases capacity but affects weight and acceleration.

## 13.3 Vehicle condition and ownership

Each vehicle tracks:

- Engine health.
- Fuel.
- Battery charge.
- Tire condition.
- Body condition.
- Mechanical condition.
- Storage.
- Weight.
- Passenger capacity.
- Noise.
- Fuel efficiency.
- Modifications.
- World position.

Vehicles can break down and require repairs. Parts are replaceable. Vehicles and their contents persist in the world.

## 13.4 Mobile settlements and convoys

Introduce a late-game **Mobile Settlements** progression.

The community does not always have to remain in one location.

The player may:

- Convert a bus into a mobile community.
- Turn a caravan into a personal home.
- Build a convoy with a medical vehicle, cargo truck, and passenger bus.
- Assign survivors to individual vehicles.
- Establish temporary camps.
- Move the entire community when resources become scarce or a faction becomes hostile.

A convoy might include 25 survivors, several specialized vehicles, a mobile workshop, and agricultural equipment. This should be a major late-game challenge, not an early feature.

---

# 14. Base building, infrastructure, and engineering

Survival eventually becomes a question of maintaining infrastructure.

## 14.1 Electricity

Power sources and systems:

- Generators.
- Fuel.
- Solar panels.
- Batteries.
- Electrical wiring.
- Circuit breakers.
- Power distribution.

Consumers include refrigerators, lights, water pumps, communication equipment, workshop machinery, and security systems.

Generators require maintenance and fuel. Electrical installations can fail. The player must diagnose and repair infrastructure.

## 14.2 Water

Include:

- Bottled water.
- Water containers.
- Rainwater collection.
- Water storage.
- Water pumps.
- Filtration equipment.
- Water purification stations.

## 14.3 Crafting and maintenance

Include repairing equipment, building storage, constructing basic furniture, repairing doors, fixing electrical equipment, maintaining generators, building rain collectors, and creating gardening equipment.

Require appropriate materials, tools, time, and skills. Avoid magical crafting.

## 14.4 Advanced construction

Building progression interacts with construction skill, engineering, crafting, smithing, resource availability, worker skills, time, weather, and structural integrity.

Allow the player to create a settlement progressively.

A low-skill player can build simple wooden shelters. Advanced construction and engineering allow larger projects. A skilled community is more capable than a group of unskilled survivors, but specialists are not interchangeable.

If the only electrician dies or leaves, the settlement loses that expertise until someone else learns it.

## 14.5 Construction process

Concrete walls and advanced structures require multiple stages:

1. Gather materials.
2. Prepare the site and foundation.
3. Construct formwork or supports.
4. Pour or assemble the structure.
5. Wait for curing or construction time.
6. Complete finishing and inspection.
7. Maintain the structure over time.

Include structural integrity, durability, weather effects, and repair requirements.

---

# 15. Farming and sustainable food production

Farming must be a meaningful long-term survival system, not a button that produces food.

The player starts with small pots and common seeds and can eventually operate larger farms and agricultural machinery.

## 15.1 Progression

**Early game:**
- Small pots.
- Common seeds.
- Basic vegetables.
- Manual watering.
- Small household gardens.

**Intermediate:**
- Outdoor gardens.
- Seed collection.
- Composting.
- Soil improvement.
- Irrigation.
- Crop rotation.
- Greenhouses.

**Advanced:**
- Larger agricultural plots.
- Specialized crops.
- Pest management.
- Soil management.
- Irrigation networks.
- Agricultural machinery.

**Expert:**
- Large-scale farms.
- Mechanized farming.
- Greenhouse complexes.
- Seed production.
- Agricultural planning.
- Sustainable food production.

## 15.2 Farming simulation

Track:

- Land and available space.
- Soil condition.
- Soil nutrients.
- Seeds and seed quality.
- Water availability.
- Crop growth stage.
- Crop health.
- Pest pressure.
- Weather.
- Harvest yield.
- Storage and preservation.
- Labor.

Crops have different requirements, growth times, yields, and storage needs.

Allow personal gardens, shared gardens, greenhouses, irrigation systems, small farms, mechanized farms, and agricultural cooperatives.

Community members can be assigned to farming operations. Food production supports long-term survival and diplomatic trade.

---

# 16. Survivor NPCs and community simulation

The transition from individual survival to collective survival is the heart of the game.

## 16.1 Survivor attributes

Each NPC should have:

- Name.
- Personality.
- Skills.
- Health.
- Hunger.
- Thirst.
- Fatigue.
- Morale.
- Trust.
- Relationships with the player and other survivors.
- Individual backstory.
- Current task.
- Medical condition.

## 16.2 Professions

Examples:

- Electrician.
- Mechanic.
- Farmer.
- Doctor.
- Nurse.
- Builder.
- Cook.
- Security personnel.
- Engineer.
- General survivor.

Professions must affect actual gameplay. An electrician is better at maintaining electrical systems. A farmer improves food production. A mechanic maintains generators and vehicles. A doctor helps manage medical supplies and sick survivors.

## 16.3 Community management

Implement:

- Food distribution.
- Water distribution.
- Work assignments.
- Sleeping arrangements.
- Community morale.
- Resource allocation.
- Medical care.
- Security.
- Maintenance schedules.
- Conflict resolution.

Allow the player to assign survivors to responsibilities:

| Role | Responsibility |
|---|---|
| Farmer | Gardening and harvesting |
| Engineer | Electrical maintenance |
| Mechanic | Generator and equipment repairs |
| Scavenger | Resource collection |
| Guard | Perimeter security |
| Medic | Medical assistance |
| Cook | Food preparation |
| Builder | Construction and repairs |
| Logistician | Storage and resource distribution |

NPCs perform assigned tasks over time. The community consumes resources even when the player is away.

## 16.4 Community events

Examples:

- A survivor becomes sick.
- Food supplies are running low.
- A generator stops working.
- Two survivors argue.
- Someone wants to leave.
- A new survivor requests shelter.
- A scavenging team fails to return.
- A community member hides supplies.
- Another community requests assistance.

The player cannot solve every problem perfectly. Decisions have consequences.

---

# 17. Factions, diplomacy, trust, and warfare

The city contains several pre-designed survivor communities. Each has its own leader, identity, population, resources, territory, beliefs, policies, strengths, weaknesses, and relationships.

Example factions:

### THE SHELTER
Ordinary residents who established a shelter inside an apartment complex. They value cooperation and mutual assistance.

### THE GRID
A technically skilled community occupying an industrial building. They control generators, electrical equipment, and useful machinery.

### THE HARVEST
A community focused on sustainable agriculture. They have food but lack certain technical resources.

### THE GATEKEEPERS
An authoritarian group controlling access to a fortified location. They have weapons and supplies but are hostile toward outsiders.

Develop original identities, stories, and internal conflicts.

## 17.1 Trust meter

Each faction has an independent relationship score from **-100 to +100**.

| Score | Relationship | Meaning |
|---:|---|---|
| -100 to -76 | War | Active hostility |
| -75 to -51 | Hostile | Frequent threats |
| -50 to -26 | Distrustful | Unfriendly |
| -25 to +24 | Neutral | No special relationship |
| +25 to +49 | Friendly | Basic cooperation |
| +50 to +74 | Allied | Reliable cooperation |
| +75 to +99 | Trusted | Strong partnership |
| +100 | United | Potential political and territorial integration |

## 17.2 Trust increases through

- Fair trading.
- Honoring agreements.
- Providing medical assistance.
- Rescuing their survivors.
- Sharing resources.
- Defending their territory.
- Completing requests.
- Sharing technical knowledge.
- Establishing long-term agreements.

## 17.3 Trust decreases through

- Stealing.
- Attacking members.
- Breaking agreements.
- Refusing critical assistance.
- Raiding resources.
- Invading territory.
- Betraying allies.
- Killing important faction members.

Trust changes must be caused by actual events, not only dialogue choices. Factions should remember important actions.

## 17.4 Trade relationships

As trust increases, unlock:

- Better prices.
- Exclusive goods.
- Larger trade inventories.
- Regular supply exchanges.
- Trade caravans.
- Resource agreements.
- Shared storage arrangements.
- Specialized services.

Trusted factions may offer significantly better prices than neutral factions.

## 17.5 Alliances and political integration

At high trust, unlock:

- Military assistance agreements.
- Shared territory.
- Joint construction.
- Shared farming operations.
- Resource pooling.
- Mutual defense.
- Survivor exchange.
- Political negotiations.

At maximum trust, allow the player to propose a merger.

Possible outcomes:

- Merge under the player's leadership.
- Establish a shared council.
- Negotiate leadership positions.
- Assign responsibilities.
- Combine infrastructure.
- Integrate territories.
- Create a larger settlement.

The other community may accept or reject the proposal. Consider leadership compatibility, trust, population, resources, political differences, and previous interactions.

## 17.6 Demands and favors

Trusted factions may be asked to:

- Provide workers.
- Supply equipment.
- Offer medical assistance.
- Defend territory.
- Participate in rescue or defensive missions.
- Share resources.
- Reduce prices.
- Transfer knowledge.
- Help establish infrastructure.

## 17.7 Territorial expansion

When relationships and political conditions allow, the player can negotiate control of nearby territories.

Territorial claims have consequences, including administrative control, resource ownership, population concerns, security requirements, and neighboring faction reactions.

## 17.8 Hostility and war

Hostility escalates progressively. When trust reaches -100, the faction formally declares war.

Possible escalation:

- Threatening messages.
- Trade restrictions.
- Surveillance.
- Theft.
- Sabotage.
- Ambushes.
- Raids.
- Attacks on storage and infrastructure.
- Attempts to recruit members of the player's community.

At war, factions have strategic objectives. They may target fuel, generators, food stores, vehicles, important infrastructure, or key community members.

Allow peace negotiations, reparations, resource exchanges, and military solutions.

## 17.9 Faction simulation

Each faction tracks:

- Population.
- Resources.
- Territory.
- Leadership.
- Skills.
- Infrastructure.
- Military capability.
- Food production.
- Internal morale.
- Diplomatic priorities.

Factions evolve independently over time. Use efficient simulation techniques so distant factions do not require every NPC to run full real-time AI.

---

# 18. Military quarantine and emergency facilities

Add abandoned government and military-controlled quarantine facilities. They should feel like realistic emergency-response installations, not exaggerated military fortresses.

Do not fill them with nuclear weapons, unlimited ammunition, futuristic weapons, or excessive military equipment.

Their original purpose was disease containment, medical response, logistics, and population control.

## 18.1 Facility types

### Type A — Temporary Quarantine Center
- Patient rooms.
- Medical screening areas.
- Isolation rooms.
- Emergency supplies.
- Administrative offices.
- Basic protective equipment.

### Type B — Military Medical Logistics Center
- Medical storage.
- Emergency vehicles.
- Medical equipment.
- Protective gear.
- Communications rooms.
- Limited security equipment.
- Limited firearms and ammunition.

### Type C — Regional Emergency Coordination Facility
- Command rooms.
- Radio equipment.
- Medical laboratories.
- Supply warehouses.
- Generator infrastructure.
- Water storage.
- Vehicle maintenance.
- Secure storage areas.

## 18.2 Environmental storytelling

Include quarantine logs, evacuation records, medical reports, security recordings, personnel notes, emergency broadcasts, abandoned equipment, and unfinished evacuation plans.

Some facilities may have survivors. Others may have been abandoned in a hurry. A few may still have functioning generators and locked sections.

## 18.3 Loot balance

Facilities should be valuable but dangerous. Resources are finite.

Some equipment requires high-level medical, engineering, or lockpicking skills to access. Military facilities are strategic exploration locations, not infinite supply stores.

---

# 19. Scavenging and exploration

Create a detailed scavenging system. The player can:

- Search cupboards.
- Open refrigerators.
- Inspect drawers.
- Search vehicles.
- Open containers.
- Enter abandoned buildings.
- Overcome certain obstacles.
- Collect tools.
- Carry heavy objects.
- Find documents.
- Discover hidden locations.

Items have actual gameplay uses:

- Batteries power equipment.
- Fuel powers generators and vehicles.
- Wire is used for electrical repairs.
- Tools unlock repair interactions.
- Seeds enable gardening.
- Containers store water.
- Medicine helps manage health conditions.
- Food restores hunger and provides nutrition.

Use location-based loot tables, item rarity, item condition, and persistent world state.

---

# 20. Audio and atmosphere

Create an immersive audio system using original or properly licensed free audio.

Include:

- Wind.
- Rain.
- Distant sirens.
- Electrical hum.
- Generator sounds.
- Footsteps.
- Doors.
- Coughing.
- Radio broadcasts.
- Ambient city sounds.

Sound should communicate danger. Sometimes silence should be more disturbing than loud music.

Use environmental audio, spatial positioning where practical, and audio cues for important gameplay events.

---

# 21. Visual direction and presentation

The game should look atmospheric, immersive, and professional. Avoid generic low-quality survival-game aesthetics.

Use these games as inspiration, not as sources to copy:

- **The Last of Us:** environmental storytelling and abandoned urban environments.
- **Project Zomboid:** survival simulation and resource management.
- **The Long Dark:** atmosphere, environmental danger, and survival.
- **7 Days to Die:** base construction and survival progression.

Do not copy copyrighted assets, characters, maps, exact designs, or distinctive content.

## 21.1 Lighting and environment

Implement:

- Dynamic day/night lighting.
- Realistic indoor lighting.
- Flashlights.
- Emergency lighting.
- Flickering lights.
- Dark interiors.
- Atmospheric fog.
- Rain.
- Environmental shadows.

Use abandoned vehicles, debris, furniture, overturned objects, broken windows, vegetation, personal belongings, damaged infrastructure, and emergency signs.

The city should feel abandoned, not procedurally empty.

---

# 22. User interface and player experience

Create a professional, immersive survival interface. Avoid excessive HUD elements.

## 22.1 Main HUD

Show relevant information:

- Health.
- Hunger.
- Thirst.
- Stamina.
- Fatigue.
- Temperature when relevant.
- Current time.
- Current day.

Use subtle, readable presentation. Critical warnings should be noticeable without overwhelming the screen.

## 22.2 Inventory

Include:

- Grid-based inventory.
- Item descriptions.
- Item quantities.
- Weight.
- Equipment slots.
- Item interactions.
- Storage containers.
- Rarity colors.
- Condition and durability.

## 22.3 Journal

Record:

- Important discoveries.
- Survivor encounters.
- Community information.
- Objectives.
- Documents.
- Personal notes.
- Faction history and agreements.

## 22.4 Map

Include:

- Explored locations.
- Known buildings.
- Important points of interest.
- Community territories.
- Player position.

Do not automatically reveal unexplored areas.

## 22.5 Community interface

Show:

- Population.
- Resource levels.
- Survivor status.
- Assigned jobs.
- Morale.
- Current problems.
- Community requests.

## 22.6 Skill interface

Show skill levels, specialization branches, experience, unlock requirements, passive bonuses, and available training. Clearly distinguish learned skills from planned or locked skills.

## 22.7 Vehicle interface

Show vehicle condition, fuel, battery, cargo, passenger capacity, modifications, and repair requirements.

## 22.8 Faction interface

Show trust, relationship status, known history, trade access, active agreements, demands, territorial information, and current conflicts.

---

# 23. Technical stack and performance

Use:

- Three.js for 3D rendering.
- TypeScript.
- Vite.
- HTML and CSS.
- Modular game architecture.
- Web Audio API for audio.
- IndexedDB or another suitable local persistence solution for saves.

Use lightweight open-source dependencies where necessary. Do not use paid assets, paid APIs, subscriptions, or proprietary game engines.

## 23.1 Target hardware

Development machine:

- Intel Core i7-13620H.
- NVIDIA RTX 4060 Laptop GPU with 8 GB VRAM.
- 24 GB RAM.
- Windows 11.

Target a smooth 60 FPS experience on this hardware while respecting browser limitations.

Implement:

- Frustum culling.
- Level of detail where appropriate.
- Instancing.
- Efficient asset loading.
- Texture optimization.
- Shadow optimization.
- Object pooling where useful.
- District streaming or loading boundaries.
- Efficient simulation of distant NPCs and factions.

Do not render an entire huge city at maximum detail simultaneously.

## 23.2 Suggested architecture

Adapt this structure as the project grows, but preserve separation of responsibilities:

```text
src/
  core/
    Game.ts
    GameLoop.ts
    TimeManager.ts
    EventBus.ts

  world/
    World.ts
    DistrictManager.ts
    Building.ts
    WeatherSystem.ts
    DayNightCycle.ts

  player/
    Player.ts
    PlayerController.ts
    PlayerStats.ts
    InteractionSystem.ts

  survival/
    DiseaseSystem.ts
    DiseaseResistanceSystem.ts
    HungerSystem.ts
    ThirstSystem.ts
    FatigueSystem.ts
    HealthSystem.ts
    NutritionSystem.ts
    HygieneSystem.ts

  inventory/
    Inventory.ts
    Item.ts
    LootSystem.ts
    StorageSystem.ts
    RaritySystem.ts

  skills/
    SkillManager.ts
    SkillTree.ts
    SkillProgression.ts

  vehicles/
    Vehicle.ts
    VehicleManager.ts
    VehiclePhysics.ts
    VehicleCustomization.ts
    VehicleMaintenance.ts

  base/
    BaseManager.ts
    ElectricitySystem.ts
    WaterSystem.ts
    GardeningSystem.ts
    CraftingSystem.ts
    ConstructionSystem.ts

  ai/
    NPC.ts
    NPCNeeds.ts
    NPCSchedule.ts
    NPCProfession.ts
    CommunityManager.ts
    FactionManager.ts
    DiplomacySystem.ts

  medical/
    MedicalSystem.ts
    DiagnosisSystem.ts
    DiseaseRegistry.ts

  ui/
    HUD.ts
    InventoryUI.ts
    JournalUI.ts
    MapUI.ts
    CommunityUI.ts
    SkillTreeUI.ts
    VehicleUI.ts
    FactionUI.ts

  audio/
    AudioManager.ts

  save/
    SaveManager.ts
```

The structure is illustrative. Avoid creating empty files merely to match it. Add modules when they have a clear responsibility.

## 23.3 Persistence

Persist the full world state, not only the player's inventory.

Examples of changes that must survive reloads:

- Barricaded doors.
- Consumed food.
- Repaired generators.
- Recruited survivors.
- Assigned community jobs.
- Loot already taken.
- Vehicle locations and modifications.
- Faction relationships.
- Construction progress.
- Farm growth.
- World events.

Use versioned save data and migration strategies so future updates do not unnecessarily invalidate existing saves.

---

# 24. Development roadmap

**Do not attempt to build the entire game in one step.** The final vision is ambitious. Start with a genuinely playable small game and expand through verified milestones.

## Milestone 1 — Playable survival prototype

Immediate priority:

1. 3D first-person player controller.
2. One detailed apartment interior.
3. One small explorable city district.
4. Interactive doors and containers.
5. Inventory.
6. Food and water consumption.
7. Hunger, thirst, fatigue, and stamina.
8. Disease exposure and progression.
9. Basic day/night cycle.
10. A few infected human NPCs.
11. Basic scavenging.
12. Working save/load system.
13. Polished HUD.
14. Opening cinematic or immersive introduction.

The player must be able to wake inside the apartment, explore it, watch emergency broadcasts, collect supplies, leave the building, explore the city, encounter infected individuals, scavenge food and water, risk exposure, return home, manage survival needs, and save progress.

Make this feel like an actual game, not a technical demo.

## Milestone 2 — Base building

- Base selection.
- Storage.
- Barricades.
- Electricity.
- Generators.
- Fuel.
- Water collection.
- Crafting.
- Repairs.

## Milestone 3 — Community

- Recruitable survivors.
- NPC needs.
- Survivor professions.
- Work assignments.
- Shared resources.
- Community morale.
- Community events.

## Milestone 4 — Factions and diplomacy

- Multiple communities.
- Trading.
- Alliances.
- Hostile groups.
- Reputation and trust.
- Negotiations.
- Conflicts.

## Milestone 5 — World expansion

- Larger city.
- Additional districts.
- Vehicles.
- More buildings.
- More NPCs.
- Advanced infrastructure.
- More narrative events.
- Additional survival challenges.

## Milestone 6 — RPG progression

- Skill framework.
- Engineering tree.
- Crafting tree.
- Construction tree.
- Lockpicking.
- Smithing.
- Driving.
- Farming.
- Medical skills.
- Cooking tree, remedies and strengthening meals (section 32).
- Skill UI.

## Milestone 7 — Disease and physical condition

- Disease resistance.
- Nutrition.
- Exercise.
- Multiple diseases.
- Diagnosis.
- Medical tests.
- Recovery.

## Milestone 8 — Loot and equipment

- Five rarity levels.
- Item quality.
- Loot tables.
- Weapon categories.
- Protective equipment.
- Equipment durability.

## Milestone 9 — Vehicles

- Vehicle framework.
- Vehicle physics.
- Small cars.
- Motorcycles.
- Bicycles.
- Vans.
- Caravans.
- Buses.
- Emergency vehicles.
- Vehicle customization.
- Repair system.

## Milestone 10 — Advanced construction and agriculture

- Building progression.
- Concrete construction.
- Construction curing.
- Structural integrity.
- Advanced farming.
- Greenhouses.
- Agricultural machinery.

## Milestone 11 — Factions and diplomacy expansion

- Trust meter.
- Trade.
- Alliances.
- Faction AI.
- War.
- Raids.
- Political integration.
- Territory.

## Milestone 12 — Military and quarantine locations

- Emergency facilities.
- Military medical logistics.
- Government facilities.
- Specialized loot.
- Environmental storytelling.

Each milestone must be divided into smaller phases and independently verifiable completion criteria. Reorder or split milestones if dependencies require it, but do not silently discard features from the vision.

---

# 25. Project continuity, memory, documentation, and checkpoints

Claude Code must maintain persistent project knowledge throughout development. Do not rely on conversation history as the only source of project state.

Create this documentation structure immediately after initializing the project:

```text
STILL-ALIVE/
├── CLAUDE.md
├── game.md
├── docs/
│   ├── PROJECT_VISION.md
│   ├── GAME_DESIGN_DOCUMENT.md
│   ├── TECHNICAL_ARCHITECTURE.md
│   ├── DEVELOPMENT_ROADMAP.md
│   ├── PROJECT_STATE.md
│   ├── CURRENT_TASK.md
│   ├── DECISIONS_LOG.md
│   ├── SYSTEMS_CATALOG.md
│   ├── BUGS_AND_ISSUES.md
│   ├── TESTING_LOG.md
│   ├── ASSET_CATALOG.md
│   └── CHANGELOG.md
├── .claude/
│   ├── skills/
│   │   ├── game-development/
│   │   │   └── SKILL.md
│   │   ├── threejs-development/
│   │   │   └── SKILL.md
│   │   ├── gameplay-systems/
│   │   │   └── SKILL.md
│   │   ├── survival-simulation/
│   │   │   └── SKILL.md
│   │   ├── game-testing/
│   │   │   └── SKILL.md
│   │   └── project-continuity/
│   │       └── SKILL.md
│   └── agents/
│       ├── gameplay-programmer.md
│       ├── world-designer.md
│       ├── systems-designer.md
│       ├── qa-engineer.md
│       └── performance-engineer.md
└── src/
```

Adapt the structure when needed. Do not create empty documents or skills merely to satisfy a checklist; write useful content in each created file.

## 25.1 Documentation responsibilities

**PROJECT_STATE.md** must always contain:
- Overall development status.
- Completed milestones.
- Current milestone.
- Current phase.
- Implemented systems.
- Partially implemented systems.
- Known bugs.
- Current blockers.
- Next development task.

**CURRENT_TASK.md** must contain:
- Exact task being implemented.
- Files involved.
- Expected behavior.
- Dependencies.
- Acceptance criteria.
- Tests required.
- Completion status.

**DECISIONS_LOG.md** records important architectural and gameplay decisions, why they were made, and alternatives considered.

**SYSTEMS_CATALOG.md** tracks every gameplay system, its dependencies, implementation status, and interactions with other systems.

**TESTING_LOG.md** records tests run, outcomes, failures, and fixes.

**ASSET_CATALOG.md** records asset sources, licenses, file locations, and usage.

**CHANGELOG.md** records meaningful project changes.

## 25.2 Mandatory end-of-phase checkpoint

At the end of every development phase:

1. Update PROJECT_STATE.md.
2. Update CURRENT_TASK.md.
3. Record important decisions.
4. Update the systems catalog.
5. Record implemented features.
6. Record remaining bugs.
7. Run relevant tests.
8. Verify that the current build still launches.
9. Identify the next smallest development task.

Before ending a session, update all relevant documentation.

## 25.3 Starting a new session

At the start of every new Claude Code session:

1. Read CLAUDE.md.
2. Read PROJECT_STATE.md.
3. Read CURRENT_TASK.md.
4. Read the latest development roadmap.
5. Inspect the actual code to verify the documented state.
6. Continue from the last confirmed checkpoint.

Never assume a feature is complete just because documentation says it is.

Documentation must reflect tested reality.

## 25.4 Task decomposition

Break development into:

**Game → Milestone → Phase → Task → Subtask**

Every task must be small enough to implement, test, and verify independently.

Complete dependencies before building systems that rely on them. Never start several major gameplay systems simultaneously. If a phase becomes too large, split it further.

Maintain clear statuses:

- Planned.
- In development.
- Implemented.
- Tested.
- Verified complete.

---

# 26. Claude Code skills and agents

Create project-specific Claude Code skills before or during initial setup.

A Claude Code skill is a set of instructions stored in a folder containing a `SKILL.md`. Do not assume a skill exists merely because its directory exists. Write proper instructions, usage guidance, workflows, and references.

Create these skills:

## game-development

Game architecture, game-development standards, performance, design principles, and development workflow.

## threejs-development

Three.js scenes, lighting, materials, physics integration, instancing, asset loading, optimization, and rendering.

## gameplay-systems

Modular gameplay architecture, progression, inventory, crafting, vehicles, AI, and interconnected systems.

## survival-simulation

Survival mechanics, fictional disease simulation, nutrition, resources, environmental simulation, and community management.

## game-testing

Unit tests, integration tests, gameplay verification, regression testing, and performance profiling.

## project-continuity

Documentation updates, phase checkpoints, task tracking, and resuming previous work.

Use subagents when parallel work genuinely helps, especially for independent code reviews, asset research, and testing.

Suggested agent responsibilities:

- **Gameplay programmer:** gameplay mechanics and player interactions.
- **World designer:** environment layout and environmental storytelling.
- **Systems designer:** survival, progression, economy, and simulation balance.
- **QA engineer:** test plans, regression checks, and bug verification.
- **Performance engineer:** rendering and simulation optimization.

Do not allow multiple agents to modify the same core files simultaneously without coordination.

Keep CLAUDE.md concise and use skills for detailed procedures.

At the beginning of each major milestone, determine which skills are relevant and invoke them when appropriate. Use the official Claude Code Skills documentation if needed: https://docs.anthropic.com/en/docs/claude-code/skills

---

# 27. Workspace protection and Git safety

There is another website project in the user's workspace involving an automatic-doors manufacturer. It contains uncommitted work.

**DO NOT MODIFY, DELETE, OVERWRITE, REFORMAT, OR COMMIT ANYTHING IN THAT PROJECT.**

Before creating files:

1. Inspect the workspace and current directory.
2. Identify the existing automatic-doors website.
3. Create STILL ALIVE in a completely separate sibling project directory.
4. Confirm that the new directory does not overlap with the existing project.
5. Keep all game assets, source code, generated files, and documentation inside the new project.

Never run destructive Git commands. Do not reset, clean, force checkout, or overwrite unrelated files. Do not commit or publish without explicit approval.

---

# 28. First task — begin development

Start by inspecting the available development environment and workspace.

Then:

1. Establish a project directory separate from the existing website.
2. Initialize the Three.js + TypeScript + Vite project.
3. Establish the modular architecture.
4. Create the documentation structure.
5. Create the project-specific Claude Code skills.
6. Establish the full milestone roadmap.
7. Identify the first small implementation phase.
8. Create the first-person controller.
9. Build the apartment environment.
10. Implement the initial survival systems.
11. Create the first explorable city district.
12. Implement the first disease exposure encounters.
13. Build the inventory and HUD.
14. Make the game playable and test it.

Do not spend days writing documentation before writing the game. Documentation and skills support development; they do not replace it.

When a stable playable version is ready, explain how to launch it locally and list which gameplay systems are currently functional, partially functional, and not yet implemented.

The user wants to experience the game, provide feedback, and build on it iteratively.

---

# 29. Final non-negotiable design rules

- Do not make skills meaningless numerical decorations.
- Do not make vehicles interchangeable.
- Do not make rarity the only measure of usefulness.
- Do not make high-level players immune to the disease.
- Do not make communities function without resource consumption.
- Do not make factions forget previous interactions.
- Do not make diplomacy a simple dialogue menu.
- Do not make construction instantaneous.
- Do not make farming a button that produces food.
- Do not make rare military locations unlimited loot sources.
- Do not make weapons the center of the game.
- Do not sacrifice performance for excessive NPC simulation.
- Do not claim unimplemented systems are working.
- Do not compromise the existing website project.
- Do not publish anything without approval.

**The player's journey is from surviving alone to becoming capable enough to keep an entire community alive.**

The game should make players care about the people, places, and systems they build. Losing a skilled electrician, exhausting the last fuel supply, breaking an alliance, or failing to protect a settlement should matter.

The world should remember what the player has done.

**STILL ALIVE is not about becoming the strongest person in the city. It is about becoming capable enough to keep yourself and others alive.**

---

# 30. Difficulty system

Added 2026-12-26. Status: PROPOSED. All numbers are starting values to tune in playtests.

Difficulty is chosen when starting a new game. Every system reads its settings from one shared
difficulty profile; no system keeps its own hidden difficulty numbers.

## 30.1 Levels

| Setting | Story | Survivor (default) | Harsh | Still Alive |
|---|---|---|---|---|
| **Death** | Reload any save | Return to the last sleep | Character is gone, the world continues with a new survivor | Run over, save deleted |
| **Saving** | Any time | On sleep, plus save and quit | On sleep, plus save and quit | Automatic only |
| **Hunger, thirst, fatigue** | x0.6 | x1 | x1.25 | x1.5 |
| **Infection risk** | x0.5 | x1 | x1.3 | x1.6 |
| **Main disease recovery chance, with good care** | High | Moderate | Low | Very low |
| **Symptom clarity** | Hints in the journal | Symptoms only | Symptoms only, more false alarms | Symptoms only, most false alarms |
| **Infected people in the city** | Few | Some | Many | Many |
| **Starting loot** | x1.5 | x1 | x0.7 | x0.5 |
| **Loot taken by others over time** | Very slow | Slow | Fast | Very fast |
| **Item condition when found** | Good | Mixed | Worn | Mostly poor |
| **Severe weather** | Rare, long warning | Normal, some warning | Frequent, short warning | Frequent, little warning |
| **Clan aggression** | Low | Normal | High | Very high |
| **Trust gained / lost** | x1.3 / x0.7 | x1 / x1 | x0.9 / x1.3 | x0.8 / x1.5 |
| **Earliest raid on the player** | Day 40 | Day 25 | Day 15 | Day 10 |

**Custom** lets the player set each row separately.

## 30.2 What death means

- **Story:** a mistake costs minutes.
- **Survivor:** a mistake costs the day.
- **Harsh:** a mistake costs the person. The city, looted buildings, base and faction history remain.
  The new survivor starts elsewhere and can find the previous character's body and belongings.
  Once communities exist (Milestone 3), the player may continue as a community member instead.
- **Still Alive:** a mistake costs everything.

## 30.3 Rules

- Loot is finite on every level. Difficulty changes how much exists, where it is, and how fast others take it. It never respawns.
- The disease can kill on every level, and no level makes the player immune.
- War is declared at -100 trust on every level. Difficulty changes how fast trust falls and how clans act before that.
- Clans still act for reasons (need, history, territory). High aggression is not random attacks.
- The player can lower the difficulty during a run, never raise it. Still Alive cannot be changed.
- The new-game screen states plainly what each level changes, above all what death means.
- A setting appears in the menu only once the system behind it works.

---

# 31. Weather, seasons, and their effects

Added 2026-12-26. Status: PROPOSED. All numbers are starting values to tune in playtests.

The climate is one simulation that other systems read: disease, survival needs, farming, infrastructure,
vehicles, and factions. The disease effects below are fictional gameplay rules.

## 31.1 Calendar

- A season lasts 12 game days and a year lasts 48. Season length is adjustable.
- A new game starts in early autumn: a short time to prepare before the first winter.
- Daylight length, temperature, weather odds, and vegetation follow the season.

## 31.2 Seasons

| Season | Weather | Disease | Farming |
|---|---|---|---|
| **Autumn** | Rain, fog, wind, cooling | Rising as people move indoors | Last harvest, preserve food, prepare soil |
| **Winter** | Snow, frost, storms, short days | Highest: closed windows, crowded shelters | Outdoor crops stop or die, greenhouses only |
| **Spring** | Showers, mild, late frost possible | Falling | Main sowing time, late frost is a gamble |
| **Summer** | Heat, dry spells, thunderstorms | Lowest outdoors, food poisoning rises | Fastest growth, highest water need, pests |

## 31.3 Weather

| Weather | Disease | Survival | Farming and infrastructure |
|---|---|---|---|
| **Clear** | Normal | Normal | Good growth, solar at full power |
| **Rain** | Less risk outdoors, more people crowding indoors | Wet clothes, colder, coughs harder to hear | Waters crops, fills collectors |
| **Fog** | Infected people noticed later | Poor visibility | Little solar power |
| **Wind** | Clears outdoor air quickly | Colder | Damages weak structures |
| **Storm** | People shelter together | Dangerous to travel | Power cuts, flooding, crop damage |
| **Snow and frost** | Contaminated indoor air lingers | Cold, slower movement, footprints visible | Kills exposed crops, freezes water |
| **Heatwave** | People open windows: less indoor build-up | More thirst and exhaustion | Dries soil, food spoils faster |

## 31.4 How climate changes disease spread

Exposure = source strength x closeness x time x poor ventilation x climate x difficulty

- Climate and difficulty together are limited to between x0.4 and x2.5, so stacked effects never make infection certain or impossible.
- Climate also changes behaviour: bad weather moves people into the buildings the player wants to loot.
- Being cold, wet, or exhausted lowers general condition. It never causes the pandemic disease without exposure.
- City-wide infection levels rise and fall over days, so each season feels different.

## 31.5 How climate changes farming

- Each crop has a sowing window, temperature range, water need, and frost tolerance.
- Soil moisture follows rain, heat, and irrigation. Too much water also harms crops.
- Greenhouses extend the season but need repair, water, and sometimes heating.
- Preserved food decides whether a community gets through winter.

## 31.6 Effects on factions

- Scarcity in winter raises trade prices, requests for help, and raids.
- Helping a faction through winter is remembered strongly. So is refusing.
- Storms delay caravans and raids alike.

## 31.7 Forecasts

The player reads the sky, listens to the radio, and later learns from skilled survivors. Forecasts can be wrong.

## 31.8 When each part is built

| Milestone | Difficulty | Climate |
|---|---|---|
| 1 | Profiles, death, saving, needs, disease, loot, weather severity | Calendar, seasons, weather, temperature, effect on disease and needs |
| 2 | Infrastructure wear | Power cuts, rain collection, freezing, solar |
| 3 and 4 | Continue as a community member, clan aggression, trust, raids | Winter scarcity, faction behaviour |
| 9 | Vehicle wear | Road grip and visibility |
| 10 | Crop losses | Full farming effects |

---

# 32. Cooking, recipes, and the cooking skill tree

Added 2026-12-26 at the user's request. Status: PROPOSED. Recipes and numbers are starting points to tune in playtests.

Cooking turns scarce, plain, or ageing food into meals that are worth more than their parts. It is a real activity with
ingredients, water, heat, tools, and time, never a menu that turns items into points.

## 32.1 How cooking works

- **Ingredients:** a recipe asks for kinds of food (a root vegetable, a tin of beans, any broth), so what the player has decides the meal.
- **Heat:** electric stove while the power lasts, then camping stove, fire, or wood stove. Each uses fuel. Smoke, light, and smell can be noticed by others.
- **Water:** clean water for soups. Boiling makes doubtful water safer to drink.
- **Tools:** pan, pot, knife, spoon, jars. Better tools save time and waste less.
- **Time:** game time passes. Leaving the stove can burn the meal.
- **Result:** portions with their own energy, water, freshness, and quality. Cooked food spoils too. Cold storage and preserving matter.
- **Hygiene:** clean hands and tools lower the risk of stomach illness. Spoiled ingredients stay a risk, cooked or not.
- **Sharing:** a sick person cooking for others can pass illness on. A shared hot meal raises morale and trust.

## 32.2 Recipes

Recipes are learned from cookbooks, handwritten notes, other survivors, and by trying ingredients together. A discovered recipe goes into the player's recipe book.

| Group | Examples | Purpose |
|---|---|---|
| **Everyday** | Vegetable soup, bean stew, tomato soup, porridge, rice and beans, flatbread, pan-fried potatoes | More energy and water from the same food, uses up what is about to spoil |
| **Remedies** | Clear broth, ginger and honey tea, salt and sugar drink, plain rice soup, garlic soup | Help a sick or hurt person recover: water, salts, and food that stays down |
| **Strengthening** | Lentil and greens stew, fish with vegetables, bone broth with roots, fermented cabbage | Eaten regularly, improve nutrition and general condition |
| **Keeping food** | Drying, salting, smoking, jam, pickling, jars | Get through winter and life without a fridge |
| **Shared** | Big pot stew, winter feast | Feeds a group, morale, trust |

## 32.3 Healing and resistance, kept honest

- **Remedies support recovery, they do not cure.** They restore water and energy, ease symptoms such as a sore throat, and slightly speed up the healing of wounds and mild illness. They never remove the pandemic disease and never replace medicine.
- **Resistance is built over days.** Strengthening meals feed the Nutrition part of the Disease Resistance and Physical Condition system (section 8). Variety over the last week counts, not one magic soup. The effect grows slowly, has a limit, and fades when eating gets poor again.
- **Nobody becomes immune.** Distance, masks, fresh air, and hygiene always matter more than food.
- The game describes effects in words ("this will be easy on the stomach") and shows no hidden immunity percentage.

## 32.4 Cooking skill tree

Levels 0 to 100, as in section 10. Skill grows by cooking, most from new recipes and hardly at all from repeating the same one. Books and good cooks teach faster.

| Tier | Level | Unlocks |
|---|---|---|
| **Improviser** | 0 | Heating tins, boiling water, simple soup |
| **Home cook** | 15 | Everyday recipes, less waste, tells how fresh food really is |
| **Resourceful cook** | 35 | Swaps missing ingredients, uses less fuel, chooses a branch |
| **Skilled cook** | 60 | Advanced recipes of the branch, meals keep longer |
| **Master cook** | 85 | Creates own recipes, teaches others, runs a community kitchen |

Branches from level 35. A player can learn more than one, slowly:

- **Hearty kitchen:** more energy per ingredient, big pots, stamina and warmth on long or cold days.
- **Healing kitchen:** better remedies and meals for the sick. Works together with Medical and with growing herbs.
- **Strengthening kitchen:** balanced meals for lasting condition. Works together with Nutrition and Farming.
- **Preserving:** drying, smoking, salting, pickling, and jars. Works together with Farming and Hunting.

## 32.5 Difficulty

Uses the existing settings: supplies found, freshness of food, and speed of hunger. Harder levels make ingredients and fuel rare. They never hide what a meal does.

## 32.6 When each part is built

| Milestone | Cooking |
|---|---|
| 1 | Unchanged: raw and tinned food only |
| 2 | Heating and boiling, stove and fire as part of the base, first everyday soups and stews, recipe book |
| 3 | Cooking for others, cook as a community role |
| 6 | Cooking skill tree and its branches |
| 7 | Remedies and strengthening meals take effect with illness, recovery, and resistance |
| 10 | Homegrown ingredients, herbs, large-scale preserving |
