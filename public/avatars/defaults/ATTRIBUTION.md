# Attribution

## Orbit

[Ekza](https://ekza.io/) created Orbit, its thumbnail and its three looping
animations for Ekza Space. The model in `orbit.glb` uses a custom skeleton.
The `idle` clip plays at rest, `walk` in social rooms and `run` on playable levels.

## Orbit Kitten

Ekza created Orbit Kitten and its original Hop and Hello animation
(`ekza-visual-development`, revision 87ee065). The shared model includes
idle, walk and run clips authored in `scripts/kitten-motion.mjs`.
Only Nightshift attaches equipment. The wardrobe uses the unarmed kitten.

## 100 Avatars R1

The remaining bundled avatars are sourced from the
**100 Avatars** collections (R1) by
**Polygonal-Mind**, released under **CC0** (public domain, no attribution
required).

Source project: [Open Source Avatars](https://github.com/ToxSam/open-source-avatars)
by ToxSam.

No attribution is legally required for CC0-licensed work, but it's credited
here as good practice.

The corresponding thumbnails are transparent renders of these
models in the Space wardrobe, using the idle animation.

### Embedded animations for 100 Avatars

The `idle`, `walk`, `attack`, `cast`, and `death` clips embedded in the GLB
files come from the **Universal Animation Library** by Quaternius, released
under **CC0 1.0 Universal**.

Source: [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html).

The clips are retargeted offline through each file's VRM humanoid map with the
shared Ekza pipeline:

```sh
python3 ../omoba-bevy/scripts/retarget_animations.py \
  --source ../omoba-bevy/assets-src/animations/AnimationLibrary_Godot_Standard.gltf \
  --avatars-dir public/avatars/defaults
```

Runtime clients only download the resulting GLBs; they do not perform
animation retargeting in the browser.
