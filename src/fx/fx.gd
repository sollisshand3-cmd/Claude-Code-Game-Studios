extends Node3D
## Visual effects: blood sprays, drops and pools (decals that stay), glass shards, wood chips,
## and severed limbs that tumble and bleed.

const MAX_DECALS := 140

var _blood_tex: Array[Texture2D] = []
var _decals: Array[Decal] = []
var _di := 0
var _mats: Dictionary = {}


func _ready() -> void:
	for v in 3:
		_blood_tex.append(_make_blood_tex(v))
	for k in MAX_DECALS:
		var d := Decal.new()
		d.size = Vector3(1, 1.2, 1)
		d.texture_albedo = _blood_tex[k % 3]
		d.modulate = Color(0.55, 0.03, 0.03)
		d.albedo_mix = 0.9
		d.cull_mask = 1
		d.visible = false
		d.upper_fade = 0.3
		d.lower_fade = 0.3
		add_child(d)
		_decals.append(d)


func _make_blood_tex(v: int) -> Texture2D:
	var s := 128
	var img := Image.create_empty(s, s, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	var r := RandomNumberGenerator.new()
	r.seed = 17 + v * 31
	var blobs: Array = [[Vector2(s * 0.5, s * 0.5), s * 0.22]]
	for k in 16:
		var a := r.randf() * TAU
		var dd := s * r.randf_range(0.15, 0.42)
		blobs.append([Vector2(s * 0.5 + cos(a) * dd, s * 0.5 + sin(a) * dd), r.randf_range(2.0, s * 0.08)])
	for y in s:
		for x in s:
			var a2 := 0.0
			for b: Array in blobs:
				var d2 := Vector2(x, y).distance_to(b[0])
				a2 = maxf(a2, clampf(1.0 - (d2 - float(b[1])) / 2.0, 0.0, 1.0))
			if a2 > 0.0:
				img.set_pixel(x, y, Color(1, 1, 1, a2 * 0.95))
	return ImageTexture.create_from_image(img)


func _mat(c: Color, unshaded := false) -> StandardMaterial3D:
	var k := c.to_html() + str(unshaded)
	if not _mats.has(k):
		var m := StandardMaterial3D.new()
		m.albedo_color = c
		m.roughness = 0.3
		if unshaded:
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if c.a < 1.0:
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_mats[k] = m
	return _mats[k]


func _burst(pos: Vector3, dir: Vector3, amount: int, color: Color, size: float, speed: float, life: float, grav := 14.0) -> void:
	var p := CPUParticles3D.new()
	p.one_shot = true
	p.explosiveness = 0.95
	p.amount = maxi(1, amount)
	p.lifetime = life
	p.local_coords = false
	var bm := BoxMesh.new()
	bm.size = Vector3(size, size, size)
	bm.material = _mat(color)
	p.mesh = bm
	p.direction = (dir + Vector3(0, 0.6, 0)).normalized() if dir != Vector3.ZERO else Vector3.UP
	p.spread = 55.0
	p.initial_velocity_min = speed * 0.4
	p.initial_velocity_max = speed
	p.gravity = Vector3(0, -grav, 0)
	p.scale_amount_min = 0.5
	p.scale_amount_max = 1.2
	add_child(p)
	p.global_position = pos
	p.emitting = true
	get_tree().create_timer(life + 0.2, false).timeout.connect(p.queue_free)


## Leaves a blood splat on the ground (or a wall) at pos.
func decal(pos: Vector3, size: float, scorch := false) -> void:
	var d := _decals[_di % MAX_DECALS]
	_di += 1
	d.global_position = pos + Vector3(0, 0.3, 0)
	d.rotation.y = randf() * TAU
	d.size = Vector3(size, 1.2, size)
	d.texture_albedo = _blood_tex[randi() % 3]
	d.modulate = Color(0.08, 0.06, 0.05) if scorch else Color(0.5, 0.02, 0.02)
	d.visible = true


## A spray of blood from a hit, mostly along dir.
func blood(pos: Vector3, dir: Vector3, amount: float) -> void:
	_burst(pos, dir, int(10 * amount), Color(0.48, 0.02, 0.02), 0.07, 3.6, 1.0)
	if amount > 1.3:
		_burst(pos, dir, int(3 * amount), Color(0.3, 0.02, 0.02), 0.11, 2.6, 1.4)
	if randf() < 0.7:
		decal(Vector3(pos.x, pos.y - 1.2, pos.z) + dir * 0.8, randf_range(0.6, 1.1) * minf(2.0, 0.6 + amount * 0.4))


## A drip while bleeding.
func blood_drop(pos: Vector3) -> void:
	decal(pos, randf_range(0.15, 0.3))


## A pool under a body.
func blood_pool(pos: Vector3) -> void:
	decal(pos, randf_range(1.4, 2.0))


## Glass shards out from a broken window.
func glass(pos: Vector3, out: Vector3) -> void:
	_burst(pos, out, 22, Color(0.75, 0.9, 1.0, 0.7), 0.05, 3.0, 1.6)


## Wood chips from a blow on a door or boards.
func debris(pos: Vector3, n: int) -> void:
	_burst(pos, Vector3.ZERO, n, Color(0.6, 0.45, 0.28), 0.06, 2.4, 1.2)


## Sends a severed head or arm flying, bleeding, as a rigid body.
func gib(part: Node3D, dir: Vector3) -> void:
	var body := RigidBody3D.new()
	body.collision_layer = 16
	body.collision_mask = 1 | 16
	body.mass = 2.0
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(0.25, 0.3, 0.25)
	cs.shape = bs
	body.add_child(cs)
	Game.world.add_child(body)
	body.global_transform = part.transform
	for ch in part.get_children():
		part.remove_child(ch)
		body.add_child(ch)
	part.free()
	body.apply_central_impulse(dir * 6.0 + Vector3(randf_range(-1, 1), 5.0, randf_range(-1, 1)))
	body.apply_torque_impulse(Vector3(randf_range(-2, 2), randf_range(-2, 2), randf_range(-2, 2)))
	blood(body.global_position, dir, 2.5)
	get_tree().create_timer(40.0, false).timeout.connect(func() -> void:
		if is_instance_valid(body):
			body.queue_free())
