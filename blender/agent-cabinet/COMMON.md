# Common rules for agent-cabinet workers (read after AGENT_BRIEF.md)

- You are a LEAF worker: model your object yourself. Do not spawn agents.
- Working dir: WD=/private/tmp/claude-501/s/511598467265/scratchpad/blender
  Script: WD/agent-cabinet/<obj>/<obj>.py   Outputs: WD/out/agent-cabinet/<file>.glb and previews WD/out/agent-cabinet/<obj>_*.png
- Run Blender ONLY as:  cd WD && ./run_blender.sh agent-cabinet/<obj>/<obj>.py   (foreground; it queues behind other agents
  on a lock, so a wait of several minutes is normal; never call Blender directly, never in parallel, never run_in_background loops).
  Previews: common.preview() defaults (640 px, 24 samples). No baking. A job over 2 min means simplify.
- The site repo /Users/abhil/personal website is READ-ONLY.
- Worked examples to copy the style from: WD/agent-furniture/bench/bench.py (bmesh boxes, bevel modifier, metre UVs, named materials)
  and WD/agent-props/laptop.py. Start scripts with sys.path.append(WD); from common import *.
- Axes: three.js point (tx, ty, tz) == Blender (tx, -tz, ty). Blender -Y is the FRONT (three +Z, faces the room). Floor = Blender z 0.
  A three.js rotation-y of θ == Blender rotation about Z of the same θ. A three rotation-x of θ == Blender rotation about X of θ.
- Every mesh object becomes a glTF node with the OBJECT name; materials keep their names. export_glb() exports only MESH objects
  (empties are dropped), so a part that must be its own node is one mesh object (join sub-parts; multi-material is fine).
  Apply transforms (or build verts in place) except where an object origin is asked for (e.g. door hinges).
- Textured faces (the site draws canvas textures on them): UVs 0..1 in NATURAL Blender orientation: u=0 at the viewer's left (-x),
  Blender v=1 at the TOP edge of the image. The exporter writes glTF v = 1 - v and the site loads with flipY=false, so the image
  top lands on the top edge. Verify numerically (print the UV of the top-left corner: must be (0,1)) and, for a visual check,
  you may preview with a Blender generated image (bpy.data.images.new(..., generated_type='COLOR_GRID')) on that material, then
  restore the plain material before export. Export with export_glb(path, texcoords=True).
- Wood: the site puts its own procedural grain texture (grain runs along texture u) on wood materials, so wood faces need UVs too:
  per-face box projection in METRES (1 UV unit = 1 m), u along the board's grain/long axis (vertical for tall side panels,
  along x for shelves/tops/rails). Compute UVs per part before joining.
- Quality: realistic, clean small bevels (harden normals / smooth by angle), no z-fighting, no interpenetration, closed meshes,
  recognisable at a glance. Budget per GLB: <= 15k triangles and <= 200 KB. At least 2 render rounds: render, Read the PNG, fix.
- After export, in the same Blender run, re-import the GLB into an empty scene and print each node name, its location and its
  world bounding box IN THREE.JS COORDINATES (x, y, z), plus total triangles and file size. Put that printout in your report.
- Final report (your last message): file path(s), exact bounds/origin/orientation and how they map to the code, mesh + material
  names, triangle count, file size, UV notes, pivots, preview PNG absolute paths, integration notes, anything you deviated on.
