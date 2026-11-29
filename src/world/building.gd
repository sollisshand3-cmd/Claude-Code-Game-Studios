class_name Building
extends Node3D
## One building: its footprint, floors, doors and windows, and the parts hidden for the
## cut-away view (roof, upper walls, upper floors) when the player is inside or behind it.

## Kind id: rumah, kedai, apartmen, hospital, polis, pasaraya, sekolah, gudang, kios, makmal,
## rumah_ladang, bangsal, jelapang.
var kind := "rumah"
var display_name := "Rumah"
var w := 8
var d := 8
var floors := 1
var region := "pekan"
var doors: Array[Door] = []
var windows: Array[WindowEnt] = []
var upper: Node3D
var roof: Node3D
var above: Node3D
var interior_light: OmniLight3D = null
var lit_chance := 0.8
var is_lit := false
var _cut := false
var _hide := false


## True when the world point is inside the ground floor.
func contains(p: Vector3) -> bool:
	var l := to_local(p)
	return absf(l.x) < w * 0.5 and absf(l.z) < d * 0.5 and l.y > -0.5 and l.y < 3.2


## Footprint as a world-space Rect2 (axis-aligned bounds).
func rect() -> Rect2:
	var c := global_position
	var rotated := absf(sin(rotation.y)) > 0.5
	var ww := float(d if rotated else w)
	var dd := float(w if rotated else d)
	return Rect2(c.x - ww * 0.5, c.z - dd * 0.5, ww, dd)


## Shows the inside: the roof, upper floors and upper walls go away.
func set_cut(on: bool) -> void:
	if on == _cut:
		return
	_cut = on
	_apply()


## Hides the parts that would stand between the camera and the player.
func set_hidden_for_view(on: bool) -> void:
	if on == _hide:
		return
	_hide = on
	_apply()


func _apply() -> void:
	var off := _cut or _hide
	if roof:
		roof.visible = not off
	if above:
		above.visible = not off
	if upper:
		upper.visible = not _cut
	for wnd in windows:
		wnd.visible = not _cut


## Lights the windows and the inside at night when people are home and there is power.
func set_lit(on: bool) -> void:
	if on == is_lit:
		return
	is_lit = on
	for wnd in windows:
		if not wnd.curtain:
			wnd.set_lit(on, kind == "makmal")
	if interior_light:
		interior_light.visible = on
	if above:
		for c in above.get_children():
			if c.has_meta("lit_windows"):
				(c as MeshInstance3D).visible = on
