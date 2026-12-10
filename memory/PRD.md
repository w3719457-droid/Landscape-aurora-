# Aurora: Keshav's Story — PRD

## Original problem statement
Build a mobile 3D open world story offline game: landscape mode, third-person camera, main character Keshav, base island 3D model (not received — built procedurally), control system like the reference image, weapon wheel, Aurora island map reference. User is writing the story script.

## Architecture
- Expo (SDK 57) + expo-router, expo-gl + three.js (procedural world, no external assets), fully offline
- Save: local storage (`aurora_save_v1`) — money, mission, ammo, position, weapon
- Backend: untouched (not used)

## Implemented (Jun 2026)
- Landscape lock, main menu (Continue / New Game / Controls)
- Procedural island: Aurora City grid (buildings, neon, roads, lamps), park, garage, harbor, snowy Aurora Peak + radio tower, Emerald Forest, Aky Desert, sea, sky dome, clouds
- Keshav third-person character (cap, black/maroon jacket), walk/run/jump/crouch/punch/aim animations, building collisions, camera orbit + camera collision
- Controls: joystick, drag-to-look, fist, fire, melee, jump, crouch, sprint, weapon button, journal bubble
- Weapon wheel (8 weapons, ammo, reload), hitscan guns, shotgun pellets, sniper zoom, grenade + launcher explosions
- Enemies (Kaala gang: melee + gunners), civilians that wander/flee, cash pickups, health/regen, WASTED + respawn
- 4 story missions (placeholder script in src/game/story.ts), dialogue, mission passed banner, journal, rotating minimap, full map, pause/save & quit, autosave

## Update (Jun 2026)
- Default landscape: app locks to landscape at startup; if the screen is still portrait (web preview / lock unsupported) the whole UI auto-rotates 90° with corrected joystick/camera input
- New character body: pelvis+belt, tapered chest, rounded shoulders, neck, head with jaw/nose/ears/brows/hair styles, upper/lower arms with elbows, thighs/shins with knees, shoes with soles; knee/elbow bending in walk/run/jump/crouch/punch/aim
- NPC variety: random skin, hair, outfits, male/female builds, heights for civilians and gang members

## Update 2 (Jun 2026)
- Full Aurora Universe world built from the user's map image (2400m island): Aurora City (capital, palace dome, river ring + bridges, port), Kiros (tall glass towers + tower), Yurion (dense colourful + gateway arch), Sanora (LA style + observatory, palms), Veridan (pastel island city, sea bridge); Aurora/Frost Peak snow mountains, Glacier Lake, Ice Village, North Radar Base, Thunder Range, Emerald Forest + camp + waterfall, Pine Valley farms + lake, Sahara (pyramids) & Aky deserts, Aky Village, Sunset Beach, 2 airports with planes, highways with auto bridges; merged geometry + instanced trees for performance
- Full map + minimap redrawn from the same layout data with labels
- Vehicles: car, sports car, bike (26 parked around the island) — enter/exit, throttle/steer via joystick, speedometer, crashes, NPC hits
- Weapons: 12 incl. knife, bat, machine gun, RPG; low-poly 3D weapon models in hand; glowing weapon pickups in the world (unlock + ammo, respawn 60s); locked slots in wheel
- Sound: synthesized WAV SFX (guns, explosion, punch, stab, pickup, cash, steps, door, crash, jingles) + engine loop + ambient music; sound toggle in pause

## Update 3 (Jun 2026)
- Realistic rigged human NPCs + Keshav using CC0 (public domain) Quaternius "Ultimate Modular Characters" (punk=Keshav, hoodie=Kaala gang recoloured, casual/suit/worker/beach civilians with random clothing tints)
- Skeletal animations: Idle, Walk, Run, Punch, Aim (Idle_Gun_Pointing), Death; weapons attached to right-hand bone
- Models loaded offline from bundled assets (assets/models/*.db = glb) via GLTFLoader; procedural body is fallback if a model fails

## Update 4 (Jun 2026)
- User police_car.glb (textures baked to vertex colours, simplified → assets/models/police_car.db); police system: 1–5 wanted stars, chasing police cars with flashing lights + siren sound, SWAT officers deploy & shoot, lose police after 20s unseen, police blips, drivable parked police car
- User generic_passenger_car_pack.glb (10 body styles, auto-split by "* Body" + nearest wheels → assets/models/city_cars.db) used for parked cars and civilian NPC traffic (10 AI cars driving the city road grid, brake for player/cars, carjackable)
- Add more vehicles later: append to VEHICLE_FILES / CAR_PACKS in src/game/models.ts after running scripts/bake_glb.py

## Backlog
- P0: Replace placeholder story with user script; load user's island .glb when provided
- P1: Drivable vehicles, more missions/cities (Kiros, Yurion, Sanora, Veridan), day/night cycle
- P2: Sound effects/music, police wanted system, shops to buy weapons/outfits
