class_name WindowEnt
extends Node3D
## A window in a wall: glass that opens or breaks, up to four boards, a curtain.
## The node sits at the opening's centre on the floor; local X runs along the wall, Z out.
## The sill (0.9 m) always blocks walking; a person or zombie climbs through an open or
## broken window that has no boards.

var glass := true
var is_open := false
var boards := 0
var board_hp := 70.0
var glass_hp := 12.0
var curtain := false
var shards := false
var width := 1.0
var building: Node = null
var lit := false
var _glass_mesh: MeshInstance3D
var _sash: MeshInstance3D
var _boards: Array[MeshInstance3D] = []
var _curtain: MeshInstance3D


## Builds the moving parts. The frame and sill are part of the building's own mesh and collision.
func setup(w: float) -> void:
	width = w
	board_hp = Tune.v("board_hp")
	glass_hp = Tune.v("window_glass_hp")
	_glass_mesh = MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(w - 0.08, 0.52, 0.03)
	_glass_mesh.mesh = gm
	_glass_mesh.position = Vector3(0, 1.2, 0)
	_glass_mesh.material_override = Mats.get_mat("glass")
	add_child(_glass_mesh)
	_sash = MeshInstance3D.new()
	_sash.mesh = gm
	_sash.position = Vector3(0, 1.73, -0.02)
	_sash.material_override = Mats.get_mat("glass")
	add_child(_sash)
	_curtain = MeshInstance3D.new()
	var cm := BoxMesh.new()
	cm.size = Vector3(w - 0.05, 1.1, 0.02)
	_curtain.mesh = cm
	_curtain.position = Vector3(0, 1.45, -0.12)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.55, 0.32, 0.28)
	_curtain.material_override = mat
	_curtain.visible = false
	add_child(_curtain)
	add_to_group("interactable")
	add_to_group("window")


## World position of the window's middle.
func center() -> Vector3:
	return global_transform * Vector3(0, 1.4, 0)


## True when someone can climb through.
func passable() -> bool:
	return boards == 0 and (is_open or not glass)


## Sets the lit look at night (glass glows when the house is lit and the curtain open).
func set_lit(on: bool, lab := false) -> void:
	lit = on
	var m := Mats.get_mat("glass_lab") if lab else (Mats.get_mat("glass_lit") if on else Mats.get_mat("glass"))
	_glass_mesh.material_override = m
	_sash.material_override = m


func get_actions(who: Node) -> Array:
	var a: Array = []
	if boards > 0:
		if who.has_method("material_count") and int(who.material_count("papan")) > 0 and boards < 4:
			a.append(["Paku Papan (%d/4)" % boards, "board"])
		a.append(["Cabut Papan", "unboard"])
		return a
	if passable():
		a.append(["Panjat Tingkap", "climb"])
	if glass and not is_open:
		a.append(["Buka Tingkap", "open"])
	elif glass and is_open:
		a.append(["Tutup Tingkap", "close"])
	if glass:
		a.append(["Pecahkan Kaca (bising)", "smash"])
	elif shards:
		a.append(["Bersihkan Serpihan Kaca", "clean"])
	if who.has_method("material_count") and int(who.material_count("papan")) > 0:
		a.append(["Paku Papan", "board"])
	a.append(["Tutup Langsir" if not curtain else "Buka Langsir", "curtain"])
	return a


func do_action(id: String, who: Node) -> void:
	match id:
		"climb":
			if who.has_method("climb_through"):
				who.climb_through(self)
		"open":
			set_open(true)
		"close":
			set_open(false)
		"smash":
			break_glass(who)
		"clean":
			shards = false
			Game.say("Serpihan kaca dibersihkan.", "info")
		"board":
			if who.use_material("papan", 1):
				boards = mini(4, boards + 1)
				board_hp = Tune.v("board_hp")
				Sound.play_at("hammer", center())
				Game.make_noise(center(), 14.0, who)
				_refresh()
		"unboard":
			boards -= 1
			who.add_material("papan", 1)
			Sound.play_at("break_wood", center())
			_refresh()
		"curtain":
			curtain = not curtain
			_refresh()


func set_open(o: bool) -> void:
	if not glass:
		return
	is_open = o
	Sound.play_at("window_slide", center())
	_refresh()


## Shatters the glass: loud, leaves shards that cut whoever climbs through.
func break_glass(source: Node = null) -> void:
	if not glass:
		return
	glass = false
	shards = true
	is_open = false
	Sound.play_at("glass", center())
	Game.make_noise(center(), Tune.v("noise_glass_m"), source)
	Fx.glass(center(), global_transform.basis.z)
	_refresh()


## A blow from a zombie: glass first, then the boards one by one.
func bash(dmg: float, source: Node = null) -> void:
	if boards > 0:
		board_hp -= dmg
		Sound.play_at("bash_wood", center())
		Game.make_noise(center(), Tune.v("noise_door_bash_m"), source)
		Fx.debris(center(), 3)
		if board_hp <= 0.0:
			boards -= 1
			board_hp = Tune.v("board_hp")
			Sound.play_at("break_wood", center())
			_refresh()
		return
	if glass:
		glass_hp -= dmg
		if glass_hp <= 0.0:
			break_glass(source)


func _refresh() -> void:
	_glass_mesh.visible = glass
	_sash.visible = glass
	_sash.position.y = 1.73 if not is_open else 1.73
	_glass_mesh.position.y = 1.2 if not is_open else 1.68
	_curtain.visible = curtain
	while _boards.size() < boards:
		var b := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(width + 0.2, 0.18, 0.05)
		b.mesh = bm
		var k := _boards.size()
		b.position = Vector3(0, 1.0 + k * 0.28, 0.1)
		b.rotation.z = (0.12 if k % 2 == 0 else -0.1)
		b.material_override = Mats.get_mat("wood_board")
		add_child(b)
		_boards.append(b)
	for k in _boards.size():
		_boards[k].visible = k < boards
