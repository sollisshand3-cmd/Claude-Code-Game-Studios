class_name Door
extends Node3D
## A hinged door. The node sits at the hinge; the panel extends along local +X.
## Opens away from whoever uses it, can be locked, bashed down by zombies.

const LAYER_DOOR := 8  # physics layer 4

var hp := 160.0
var max_hp := 160.0
var is_open := false
var locked := false
var broken := false
var width := 1.0
var building: Node = null
var _pivot: Node3D
var _body: AnimatableBody3D
var _target_angle := 0.0
var _shake := 0.0


## Builds the door's panel. color: the panel's paint.
func setup(w: float, h: float, color: Color) -> void:
	width = w
	hp = Tune.v("door_hp")
	max_hp = hp
	_pivot = Node3D.new()
	add_child(_pivot)
	_body = AnimatableBody3D.new()
	_body.collision_layer = LAYER_DOOR
	_body.collision_mask = 0
	_body.sync_to_physics = true
	_body.position = Vector3(w * 0.5, h * 0.5, 0)
	_pivot.add_child(_body)
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(w - 0.04, h - 0.02, 0.06)
	mi.mesh = bm
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.8
	mi.material_override = m
	_body.add_child(mi)
	var knob := MeshInstance3D.new()
	var km := SphereMesh.new()
	km.radius = 0.04
	km.height = 0.08
	knob.mesh = km
	knob.position = Vector3(w * 0.38, -0.05, 0.05)
	_body.add_child(knob)
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(w - 0.06, h - 0.04, 0.08)
	cs.shape = bs
	_body.add_child(cs)
	add_to_group("interactable")
	add_to_group("door")


## World position of the door's middle.
func center() -> Vector3:
	return global_transform * Vector3(width * 0.5, 1.0, 0)


## The actions offered to the player: [[label, id], ...] in key order E, Q, T.
func get_actions(_who: Node) -> Array:
	if broken:
		return []
	var a: Array = [["Tutup Pintu" if is_open else ("Pintu Berkunci" if locked else "Buka Pintu"), "toggle"]]
	if not is_open:
		a.append(["Buka Kunci" if locked else "Kunci Pintu", "lock"])
	return a


## Runs an action id from get_actions.
func do_action(id: String, who: Node) -> void:
	match id:
		"toggle":
			if locked and not is_open:
				Game.say("Pintu berkunci. Tekan Q untuk buka kunci.", "warn")
				Sound.play_at("door_locked", center())
				return
			set_open(not is_open, who)
		"lock":
			locked = not locked
			Sound.play_at("click", center())
			Game.say("Pintu dikunci." if locked else "Kunci dibuka.", "info")


## Opens or closes; opens away from the opener when one is given.
func set_open(o: bool, who: Node3D = null) -> void:
	if broken:
		return
	is_open = o
	var sign_v := 1.0
	if who:
		var local := to_local(who.global_position)
		sign_v = -1.0 if local.z > 0.0 else 1.0
	_target_angle = sign_v * PI * 0.5 if o else 0.0
	Sound.play_at("door_open" if o else "door_close", center())


## A blow from a zombie or the player. Breaks at 0 hp.
func bash(dmg: float, source: Node = null) -> void:
	if broken:
		return
	hp -= dmg
	_shake = 0.18
	Sound.play_at("bash_wood", center())
	Game.make_noise(center(), Tune.v("noise_door_bash_m"), source)
	Fx.debris(center(), 4)
	if hp <= 0.0:
		broken = true
		is_open = true
		Sound.play_at("break_wood", center())
		Fx.debris(center(), 18)
		_pivot.queue_free()
		if building:
			Game.say("Sebuah pintu telah dipecahkan.", "bad")


## Blocks movement when closed and not broken.
func blocks() -> bool:
	return not broken and not is_open


func _physics_process(delta: float) -> void:
	if broken or _pivot == null:
		return
	_pivot.rotation.y = lerp_angle(_pivot.rotation.y, _target_angle, minf(1.0, delta * 9.0))
	if _shake > 0.0:
		_shake -= delta
		_pivot.rotation.y += sin(_shake * 90.0) * 0.03
