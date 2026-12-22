# Attribution

The bundled default avatar models (`*.glb`) are sourced from the
**100 Avatars** collections (R1) by
**Polygonal-Mind**, released under **CC0** (public domain, no attribution
required).

Source project: [Open Source Avatars](https://github.com/ToxSam/open-source-avatars)
by ToxSam.

No attribution is legally required for CC0-licensed work, but it's credited
here as good practice.

The thumbnail images (`thumbs/*.webp`) are transparent renders of these
models in the Space wardrobe, using the idle animation.

## Embedded animations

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
