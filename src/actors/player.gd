class_name Player
extends CharacterBody3D
## The survivor: moves relative to the camera, faces the mouse, fights, shoves, climbs through
## windows, uses doors and windows (E / Q / T), and frees itself when it gets stuck.

signal hurt(amount: float)

var rig: HumanRig
var hp := 100.0
var stamina := 100.0
var bleeding := 0.0
var alive := true
var weapon := "tangan"
var weapon_dur := 0
var materials: Dictionary = {"papan": 0}
var flashlight := false
var sneaking := false
var interact_target: Node = null
var actions: Array = []
var house: Building = null
var hurt_t := 0.0
var cause := ""

var _atk_t := 0.0
var _atk_dur := 0.6
var _atk_hit := false
var _shove_t := 0.0
var _cd := 0.0
var _step := 0.0
var _stuck_t := 0.0
var _climb: Dictionary = {}
var _weapon_mi: MeshInstance3D
var _light: SpotLight3D
var _aim := Vector3.FORWARD
var _last_pos := Vector3.ZERO


func _ready() -> void:
	collision_layer = 2
	collision_mask = 1 | 8
	floor_snap_length = 0.4
	floor_max_angle = deg_to_rad(50)
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	rig = HumanRig.new()
	add_child(rig)
	rig.build("player", {"skin": Color("d8a070"), "shirt": Color("3f5a3a"), "pants": Color("2a3550"), "hair": Color("1a1410"), "female": false, "sleeves": true})
	_weapon_mi = MeshInstance3D.new()
	_weapon_mi.material_override = Mats.get_mat("plain")
	_weapon_mi.layers = 2
	_weapon_mi.rotation.x = 0.2
	(rig.p.hand_r as Node3D).add_child(_weapon_mi)
	_light = SpotLight3D.new()
	_light.spot_range = 22.0
	_light.spot_angle = 28.0
	_light.light_energy = 6.0
	_light.light_color = Color(1.0, 0.95, 0.82)
	_light.shadow_enabled = true
	_light.position = Vector3(0.2, 1.35, 0.25)
	_light.visible = false
	add_child(_light)
	hp = Tune.v("player_hp")
	stamina = Tune.v("stamina_max")
	add_to_group("player")


## How much of a building material the player carries.
func material_count(id: String) -> int:
	return int(materials.get(id, 0))


func add_material(id: String, n: int) -> void:
	materials[id] = material_count(id) + n


## Spends n of a material; false when there is not enough.
func use_material(id: String, n: int) -> bool:
	if material_count(id) < n:
		Game.say("Tidak cukup papan.", "warn")
		return false
	materials[id] = material_count(id) - n
	return true


## Takes a weapon from the ground; the held one drops where it was.
func equip_weapon(id: String, at: Vector3) -> void:
	if weapon != "tangan" and Game.world:
		Game.world.add_pickup(weapon, at)
	weapon = id
	weapon_dur = int(WeaponMesh.STATS[id].dur)
	_weapon_mi.mesh = WeaponMesh.make(id)
	Game.say("Memegang %s." % WeaponMesh.STATS[id].name, "good")


func _unhandled_input(e: InputEvent) -> void:
	if not alive or Game.paused:
		return
	if e.is_action_pressed("flashlight"):
		flashlight = not flashlight
		_light.visible = flashlight
		Sound.play_ui("click")
	elif e.is_action_pressed("sneak"):
		sneaking = not sneaking
		Game.say("Menyelinap: perlahan dan senyap." if sneaking else "Berjalan biasa.", "info")
	elif e.is_action_pressed("act_1"):
		_do(0)
	elif e.is_action_pressed("act_2"):
		_do(1)
	elif e.is_action_pressed("act_3"):
		_do(2)


func _do(k: int) -> void:
	if not _climb.is_empty() or interact_target == null or k >= actions.size():
		return
	interact_target.do_action(actions[k][1], self)


func _physics_process(delta: float) -> void:
	if not alive or Game.paused:
		return
	hurt_t = maxf(0.0, hurt_t - delta * 2.5)
	if not _climb.is_empty():
		_do_climb(delta)
		return
	# input relative to the camera
	var cam := Game.camera
	var iv := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	var dir := Vector3.ZERO
	if cam:
		var fwd := -cam.global_transform.basis.z
		fwd.y = 0
		fwd = fwd.normalized()
		var right := cam.global_transform.basis.x
		right.y = 0
		right = right.normalized()
		dir = (right * iv.x - fwd * iv.y)
		if dir.length() > 1.0:
			dir = dir.normalized()
	var moving := dir.length() > 0.05
	var running := Input.is_action_pressed("run") and moving and stamina > 3.0 and not sneaking
	var speed := Tune.v("run_speed") if running else (Tune.v("sneak_speed") if sneaking else Tune.v("walk_speed"))
	if hp < 30.0:
		speed *= 0.8
	if _atk_t > 0.0:
		speed *= 0.6
	var grabbed := 0
	for z in get_tree().get_nodes_in_group("zombie"):
		if z.alive and z.global_position.distance_to(global_position) < 1.15 and not z.is_down():
			grabbed += 1
	if grabbed >= 2:
		speed *= 0.45
	# no wading into deep water
	var next := global_position + dir * speed * delta * 3.0
	if Game.world and Game.world.height(next.x, next.z) < -0.7:
		dir = Vector3.ZERO
		moving = false
	velocity.x = dir.x * speed
	velocity.z = dir.z * speed
	if not is_on_floor():
		velocity.y -= 18.0 * delta
	else:
		velocity.y = -1.0
	move_and_slide()
	# stamina
	if running:
		stamina = maxf(0.0, stamina - Tune.v("stamina_run_per_s") * delta)
	else:
		stamina = minf(Tune.v("stamina_max"), stamina + Tune.v("stamina_regen_per_s") * delta * (0.6 if moving else 1.0))
	# bleeding
	if bleeding > 0.0:
		hp -= Tune.v("bleed_hp_per_s") * bleeding * delta
		bleeding = maxf(0.0, bleeding - delta * 0.02)
		if randf() < delta * bleeding * 2.0:
			Fx.blood_drop(global_position + Vector3(0, 0.05, 0))
		if hp <= 0.0:
			die("Kehilangan darah")
			return
	# facing the mouse
	var aim := _mouse_ground()
	if aim != Vector3.INF:
		var to := aim - global_position
		to.y = 0
		if to.length() > 0.2:
			_aim = to.normalized()
	elif moving:
		_aim = dir.normalized()
	var want := atan2(_aim.x, _aim.z)
	rig.rotation.y = lerp_angle(rig.rotation.y, want, minf(1.0, delta * 14.0))
	_light.rotation.y = rig.rotation.y
	_light.position = Vector3(sin(rig.rotation.y) * 0.25, 1.35, cos(rig.rotation.y) * 0.25)
	# footsteps make noise
	var moved := global_position.distance_to(_last_pos)
	_last_pos = global_position
	_step += moved
	if _step > (0.95 if running else 0.7):
		_step = 0.0
		var surf := "step_wood" if house else ("step_wet" if float(Game.weather.wet) > 0.3 else "step")
		Sound.play_at(surf, global_position, 0.9 if running else (0.25 if sneaking else 0.55))
		Game.make_noise(global_position, Tune.v("noise_run_m") if running else (Tune.v("noise_sneak_m") if sneaking else Tune.v("noise_walk_m")), self)
	# getting stuck: input held, no movement, pressed against something
	if moving and moved < speed * delta * 0.15 and get_slide_collision_count() > 0:
		_stuck_t += delta
		if _stuck_t > Tune.v("unstuck_seconds"):
			_stuck_t = 0.0
			unstuck()
	else:
		_stuck_t = maxf(0.0, _stuck_t - delta)
	# combat
	_cd -= delta
	if _atk_t > 0.0:
		_atk_t += delta / _atk_dur
		if not _atk_hit and _atk_t >= 0.42:
			_atk_hit = true
			_resolve_melee()
		if _atk_t >= 1.0:
			_atk_t = 0.0
	if _shove_t > 0.0:
		_shove_t += delta / 0.35
		if _shove_t >= 1.0:
			_shove_t = 0.0
	if Input.is_action_pressed("attack") and _atk_t <= 0.0 and _cd <= 0.0 and not get_viewport().gui_get_hovered_control():
		_attack()
	if Input.is_action_just_pressed("shove") and _cd <= 0.0 and _atk_t <= 0.0:
		_shove()
	_find_interaction()
	house = Game.world.building_at(global_position) if Game.world else null
	# animation
	var st := {"speed": Vector2(velocity.x, velocity.z).length(), "mode": "run" if running else ("sneak" if sneaking else "walk"), "hurt": hurt_t, "limp": 0.5 if hp < 30 else 0.0}
	if _atk_t > 0.0:
		st.mode = "attack"
		st.atk = _atk_t
	elif _shove_t > 0.0:
		st.mode = "shove"
		st.atk = _shove_t
	elif flashlight and not moving:
		st.mode = "flash"
	rig.animate(delta, st)


func _mouse_ground() -> Vector3:
	var cam := Game.camera
	if cam == null or DisplayServer.mouse_get_mode() != DisplayServer.MOUSE_MODE_VISIBLE:
		return Vector3.INF
	var mp := get_viewport().get_mouse_position()
	var o := cam.project_ray_origin(mp)
	var d := cam.project_ray_normal(mp)
	var plane := Plane(Vector3.UP, global_position.y + 1.0)
	var hit: Variant = plane.intersects_ray(o, d)
	return hit if hit != null else Vector3.INF


# ---------------------------------------------------------------- interaction
func _find_interaction() -> void:
	var best: Node = null
	var bd := 1.9
	var front := global_position + _aim * 0.5
	for n in get_tree().get_nodes_in_group("interactable"):
		var c: Vector3 = n.center()
		if absf(c.y - global_position.y - 1.0) > 1.6:
			continue
		var dd := Vector2(c.x - front.x, c.z - front.z).length()
		if dd < bd:
			bd = dd
			best = n
	interact_target = best
	actions = best.get_actions(self) if best else []


## Climbs through a window: a short move over the sill, cut by shards now and then.
func climb_through(w: WindowEnt) -> void:
	var local := w.to_local(global_position)
	var side := 1.0 if local.z > 0.0 else -1.0
	_climb = {"from": global_position, "to": w.to_global(Vector3(0, 0, -side * 0.8)), "t": 0.0, "w": w}
	_climb.to.y = global_position.y
	collision_mask = 0
	Sound.play_at("climb", w.center())
	Game.make_noise(w.center(), 4.0, self)


func _do_climb(delta: float) -> void:
	_climb.t = float(_climb.t) + delta / Tune.v("climb_seconds")
	var t: float = minf(1.0, _climb.t)
	var p: Vector3 = (_climb.from as Vector3).lerp(_climb.to, t)
	p.y += sin(t * PI) * 0.9
	global_position = p
	rig.animate(delta, {"speed": 0.0, "mode": "climb"})
	if t >= 1.0:
		var w: WindowEnt = _climb.w
		if w.shards and randf() < Tune.v("window_glass_cut_chance"):
			take_damage(6.0, null, "Serpihan kaca")
			bleeding += 0.6
			Game.say("Serpihan kaca menghiris anda!", "bad")
		_climb = {}
		collision_mask = 1 | 8


## Moves the player out of whatever holds it: a nearby free spot, else the nearest navmesh point.
func unstuck() -> void:
	var space := get_world_3d().direct_space_state
	var shape := CapsuleShape3D.new()
	shape.radius = 0.33
	shape.height = 1.7
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = shape
	q.collision_mask = 1 | 8
	for r in [0.4, 0.8, 1.2, 1.8, 2.5]:
		for k in 12:
			var a := k / 12.0 * TAU
			var p := global_position + Vector3(cos(a) * r, 0.0, sin(a) * r)
			p.y = maxf(p.y, Game.world.height(p.x, p.z))
			q.transform = Transform3D(Basis(), p + Vector3(0, 0.95, 0))
			if space.intersect_shape(q, 1).is_empty():
				global_position = p + Vector3(0, 0.05, 0)
				Game.say("Anda melepaskan diri.", "info")
				return
	var map := get_world_3d().navigation_map
	var np := NavigationServer3D.map_get_closest_point(map, global_position)
	if np != Vector3.ZERO:
		global_position = np + Vector3(0, 0.1, 0)
		Game.say("Anda melepaskan diri.", "info")


# ---------------------------------------------------------------- combat
func _stats() -> Dictionary:
	return WeaponMesh.STATS[weapon]


func _attack() -> void:
	var s := _stats()
	if weapon == "tangan":
		_shove()
		return
	var tired := stamina < float(s.stam)
	_atk_t = 0.001
	_atk_dur = float(s.cd) * (1.5 if tired else 1.0)
	_atk_hit = false
	stamina = maxf(0.0, stamina - float(s.stam))
	Sound.play_at("swing", global_position, 0.7)


func _resolve_melee() -> void:
	var s := _stats()
	var reach: float = s.reach
	var arc := deg_to_rad(float(s.arc)) * 0.5
	var targets: Array = []
	for z in get_tree().get_nodes_in_group("zombie"):
		if not z.alive:
			continue
		var to: Vector3 = z.global_position - global_position
		to.y = 0
		if to.length() > reach + 0.35:
			continue
		if to.length() > 0.6 and _aim.angle_to(to.normalized()) > arc:
			continue
		targets.append(z)
	targets.sort_custom(func(a: Node3D, b: Node3D) -> bool: return a.global_position.distance_to(global_position) < b.global_position.distance_to(global_position))
	var hits := 0
	for z in targets:
		var dmg := float(s.dmg) * randf_range(0.85, 1.15) * (0.6 if stamina < 5.0 else 1.0)
		var head := randf() < 0.12
		if z.is_down():
			dmg = maxf(dmg * 2.6, Tune.v("stomp_damage"))
			head = true
		elif not z.is_hunting():
			dmg *= Tune.v("sneak_attack_mul")
			head = true
		z.take_hit(dmg, _aim, float(s.knock), float(s.heavy), head, self)
		hits += 1
		if float(s.heavy) < 0.2 or hits >= 2:
			break
	if hits > 0:
		Sound.play_at("hit_metal" if weapon in ["paip", "linggis"] else "hit_flesh", global_position)
		Game.make_noise(global_position, Tune.v("noise_melee_m"), self)
		weapon_dur -= 1
		if weapon_dur <= 0 and weapon != "tangan":
			Game.say("%s anda patah!" % s.name, "bad")
			Sound.play_at("break_wood", global_position)
			weapon = "tangan"
			_weapon_mi.mesh = null
	else:
		# a swing at a window or door in front
		for n in get_tree().get_nodes_in_group("interactable"):
			if (n is WindowEnt or n is Door) and (n.center() as Vector3).distance_to(global_position + _aim * 0.9 + Vector3(0, 1, 0)) < 0.9:
				n.bash(float(s.dmg) * 0.5, self)
				break


func _shove() -> void:
	if stamina < 4.0:
		return
	_shove_t = 0.001
	_cd = 0.65
	stamina = maxf(0.0, stamina - Tune.v("shove_stamina"))
	Sound.play_at("swing", global_position, 0.5)
	for z in get_tree().get_nodes_in_group("zombie"):
		if not z.alive:
			continue
		var to: Vector3 = z.global_position - global_position
		to.y = 0
		if to.length() > 1.45 or (to.length() > 0.5 and _aim.angle_to(to.normalized()) > 1.1):
			continue
		z.shove(to.normalized(), Tune.v("shove_knockdown_chance"))
	if weapon == "tangan":
		for z in get_tree().get_nodes_in_group("zombie"):
			if z.alive and z.global_position.distance_to(global_position) < 1.3:
				z.take_hit(Tune.v("punch_damage"), _aim, 0.1, 0.0, false, self)
				break
	Game.make_noise(global_position, 4.0, self)


## Damage from a zombie or the world. Bites make the player bleed.
func take_damage(amount: float, from: Node3D, what := "Dibaham zombie") -> void:
	if not alive:
		return
	hp -= amount
	hurt_t = 1.0
	hurt.emit(amount)
	Sound.play_at("hurt", global_position)
	var d := Vector3.ZERO
	if from:
		d = (global_position - from.global_position).normalized()
	Fx.blood(global_position + Vector3(0, 1.1, 0), d, 1.2)
	if from and randf() < 0.45:
		bleeding += 0.5
	if hp <= 0.0:
		die(what)


func die(why: String) -> void:
	if not alive:
		return
	alive = false
	cause = why
	_light.visible = false
	var rd := Ragdoll.from_rig(rig, Game.world, Vector3(randf_range(-1, 1), 1.0, randf_range(-1, 1)))
	rig = null
	Fx.blood_pool(global_position)
	Game.player_died.emit(why)
	collision_layer = 0
	if rd:
		rd.add_to_group("player_corpse")


## Whether the player's flashlight is lit (zombies see it from farther at night).
func light_on() -> bool:
	return flashlight
