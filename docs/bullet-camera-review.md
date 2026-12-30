# Claude review for the replay camera

Run the Unity story in `tools/unity/stories/bullet.js` and watch the first reconstruction. The story starts a seeded traffic stop and fires through normal game input. It fails if the simulation records no torso hit.

- Check the native camera near plane during the close pass. The lens comes within 0.205 m of the tip. Check the copper round against the road, the car door and the shirt.
- Pause and rewind across contact. The round should disappear exactly as the spray appears at the recorded hit. Check that returning to the bodycam leaves no extra particles or duplicate wounds.
- Review a co-op replay from each officer's camera. Verify the shot path and impact agree across clients, including an extra suspect or civilian. Check for occlusion near doorways.
- The director still picks the first officer round for reconstruction. Misses, scenery and shots shorter than 1.3 m keep the previous camera. A later hit does not replace a first miss.
- The TypeScript player computes the flight from recorded endpoints and elapsed hold time. ReplayCamera.cs handles lens placement and collision in Unity. The visible projectile is enlarged for readability. The game’s normal wound, blood and fabric effects run at contact. The shot leaves the queue then, so resuming playback cannot apply it twice. Spin is cosmetic. Damage, hit detection and the recording format are unchanged.

The local preview used the browser renderer with the compiled C# camera and facial movement. Native Unity rendering and multiplayer playback remain to be verified.
