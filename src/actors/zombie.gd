class_name Zombie
extends CharacterBody3D
## A walker or runner. Sees in a cone (less at night, more toward a lit flashlight), hears
## noises, remembers where it last saw you, walks the navmesh, bashes doors and windows that
## stand between, climbs through broken windows, and falls as a ragdoll.

var kind := "walker"
var alive := true
var hp := 70.0
var level := 1
var state := "wander"  # wander, investigate, chase, attack, bash, climb, down
var target: Node3D = null
var last_seen := Vector3.ZERO
var memory := 0.0
var goal := Vector3.ZERO
var rig: HumanRig
var region := "pekan"
var director: Node = null

var _agent: NavigationAgent3D
var _perc := 0.0
var _atk_t := 0.0
var _atk_cd := 0.0
var _down_t := 0.0
var _stun := 0.0
var _groan := 0.0
var _wander_t := 0.0
var _invest_t := 0.0
var _bash_target: Node = null
var _bash_t := 0.0
var _stuck := 0.0
var _climb: Dictionary = {}
var _hurt := 0.0
var _speed_k := 1.0
var _last_pos := Vector3.ZERO
var _repath := 0.0
var _since := 99.0


## Sets the kind and looks. Call before adding to the tree.
func setup(k: String, lk: Dictionary, lvl: int, r: RandomNumberGenerator) -> void:
	kind = k
	level = lvl
	hp = Tune.v("runner_hp" if k == "runner" else "walker_hp") * r.randf_range(0.85, 1.15)
	_speed_k = r.randf_range(0.8, 1.25)
	_groan = r.randf_range(2.0, 9.0)
	rig = HumanRig.new()
	rig.build(k, lk, lvl)


func _ready() -> void:
	collision_layer = 4
	collision_mask = 1 | 8
	floor_snap_length = 0.4
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.3
	cap.height = 1.7
	cs.shape = cap
	cs.position.y = 0.85
	add_child(cs)
	add_child(rig)
	_agent = NavigationAgent3D.new()
	_agent.radius = 0.4
	_agent.height = 1.8
	_agent.path_desired_distance = 0.6
	_agent.target_desired_distance = 0.8
	_agent.avoidance_enabled = false
	add_child(_agent)
	_perc = randf() * 0.25
	add_to_group("zombie")


func is_down() -> bool:
	return state == "down"


## True while it is after someone (no sneak-attack bonus then).
func is_hunting() -> bool:
	return state == "chase" or state == "attack"


func _speed() -> float:
	var night := Game.darkness > 0.55
	if kind == "runner":
		return Tune.v("runner_speed") * (1.0 if night else Tune.v("runner_day_mul"))
	return Tune.v("walker_speed") * _speed_k * (1.0 + (level - 1) * 0.05)


func _physics_process(delta: float) -> void:
	if not alive or Game.paused:
		return
	_hurt = maxf(0.0, _hurt - delta * 4.0)
	_since += delta
	_stun -= delta
	_atk_cd -= delta
	if not _climb.is_empty():
		_do_climb(delta)
		return
	if state == "down":
		_down_t -= delta
		velocity = Vector3.ZERO
		rig.animate(delta, {"mode": "down", "down_t": minf(1.0, (2.4 - _down_t) * 3.0)})
		if _down_t <= 0.0:
			state = "chase" if target else "wander"
		return
	_perc -= delta
	if _perc <= 0.0:
		_perc = 0.25
		_perceive()
	_hear()
	_groan -= delta
	if _groan <= 0.0:
		_groan = randf_range(4.0, 12.0)
		Sound.play_at("shriek" if kind == "runner" and state == "chase" else "groan", global_position, 1.0 if state == "chase" else 0.7)
	var mode := "walk"
	var want := Vector3.ZERO
	var spd := _speed()
	match state:
		"chase":
			if target == null or not is_instance_valid(target) or not target.get("alive"):
				state = "wander"
				target = null
			else:
				var seen := _since < 0.4
				memory -= delta
				if memory <= 0.0:
					state = "investigate"
					goal = last_seen
					_invest_t = 5.0
				else:
					var tp := target.global_position if seen else last_seen
					var d := global_position.distance_to(tp)
					if d < Tune.v("zombie_reach_m") and seen:
						state = "attack"
						_atk_t = 0.0
					else:
						want = _nav_dir(tp, delta) * (spd if seen or kind != "runner" else spd * 0.7)
						_try_window(tp)
		"attack":
			mode = "attack"
			_atk_t += delta / Tune.v("zombie_attack_windup_s")
			_face(target.global_position if target else global_position, delta)
			if _atk_t >= 1.0:
				_atk_t = 0.0
				_atk_cd = Tune.v("zombie_attack_cooldown_s")
				if target and is_instance_valid(target) and target.global_position.distance_to(global_position) < Tune.v("zombie_reach_m") + 0.35 and target.get("alive"):
					target.take_damage(Tune.v("zombie_damage") * randf_range(0.7, 1.3), self)
				state = "chase"
		"investigate":
			var d2 := global_position.distance_to(goal)
			if d2 > 1.2:
				want = _nav_dir(goal, delta) * spd * 0.8
			else:
				_invest_t -= delta
				if _invest_t <= 0.0:
					state = "wander"
		"bash":
			mode = "bash"
			if _bash_target == null or not is_instance_valid(_bash_target) or not _blocking(_bash_target):
				state = "chase" if target else "wander"
			else:
				_face(_bash_target.center(), delta)
				_bash_t += delta
				if _bash_t > 1.4:
					_bash_t = 0.0
					_bash_target.bash(Tune.v("door_bash_damage") * randf_range(0.7, 1.3), self)
				if _bash_target is WindowEnt and (_bash_target as WindowEnt).passable():
					_start_climb(_bash_target)
		_:
			_wander_t -= delta
			if _wander_t <= 0.0:
				_wander_t = randf_range(4.0, 10.0)
				goal = global_position + Vector3(randf_range(-6, 6), 0, randf_range(-6, 6))
			if global_position.distance_to(goal) > 0.6 and randf() < 0.995:
				want = (goal - global_position).normalized() * spd * 0.45
				want.y = 0
	if _stun > 0.0:
		want *= 0.2
	# keep a little apart from other zombies, then move
	if want.length() > 0.05:
		for o in get_tree().get_nodes_in_group("zombie"):
			if o == self:
				continue
			var off: Vector3 = global_position - (o as Node3D).global_position
			off.y = 0
			var dd := off.length()
			if dd < 0.85 and dd > 0.001:
				want += off / dd * (0.85 - dd) * 3.0
	_apply_move(Vector3(want.x, 0, want.z) if state != "attack" and state != "bash" else Vector3.ZERO, delta)
	if want.length() > 0.1:
		_face(global_position + want, delta)
	# pressed against a closed door or a window on the way: bash it
	var moved := global_position.distance_to(_last_pos)
	_last_pos = global_position
	if (state == "chase" or state == "investigate") and want.length() > 0.3 and moved < want.length() * delta * 0.25:
		_stuck += delta
		if _stuck > 0.5:
			_stuck = 0.0
			var blocker := _blocker_ahead()
			if blocker:
				state = "bash"
				_bash_target = blocker
				_bash_t = 1.0
	else:
		_stuck = maxf(0.0, _stuck - delta)
	rig.animate(delta, {"speed": Vector2(velocity.x, velocity.z).length(), "mode": mode, "atk": _atk_t if mode == "attack" else fmod(_bash_t, 1.4) / 1.4, "hurt": _hurt})


func _apply_move(v: Vector3, delta: float) -> void:
	velocity.x = v.x
	velocity.z = v.z
	velocity.y = velocity.y - 18.0 * delta if not is_on_floor() else -1.0
	move_and_slide()


func _face(p: Vector3, delta: float) -> void:
	var to := p - global_position
	if Vector2(to.x, to.z).length() < 0.05:
		return
	rig.rotation.y = lerp_angle(rig.rotation.y, atan2(to.x, to.z), minf(1.0, delta * (4.0 if kind == "walker" else 9.0)))


func _nav_dir(tp: Vector3, delta: float) -> Vector3:
	_repath -= delta
	if _repath <= 0.0 or _agent.target_position.distance_to(tp) > 1.5:
		_agent.target_position = tp
		_repath = 0.5
	var next := _agent.get_next_path_position()
	var d := next - global_position
	d.y = 0
	if d.length() < 0.05 or _agent.is_navigation_finished():
		d = tp - global_position
		d.y = 0
	return d.normalized()


# ---------------------------------------------------------------- senses
func _sight_range(t: Node3D) -> float:
	var r := Tune.v("sight_night_m") if Game.darkness > 0.55 else Tune.v("sight_day_m")
	if t.has_method("light_on") and t.light_on() and Game.darkness > 0.45:
		r = maxf(r, Tune.v("sight_flashlight_m"))
	if t.get("sneaking"):
		r *= 0.6
	r *= 1.0 - float(Game.weather.fog) * 0.45
	r *= 1.0 - float(Game.weather.rain) * 0.15
	return r + (level - 1) * 0.8


func _can_see(t: Node3D) -> bool:
	var to := t.global_position - global_position
	var d := to.length()
	if d > _sight_range(t):
		return false
	if d > 2.2:
		var fwd := Vector3(sin(rig.rotation.y), 0, cos(rig.rotation.y))
		if fwd.angle_to(Vector3(to.x, 0, to.z).normalized()) > deg_to_rad(Tune.v("fov_deg")) * 0.5:
			return false
	var q := PhysicsRayQueryParameters3D.create(global_position + Vector3(0, 1.55, 0), t.global_position + Vector3(0, 1.3, 0), 1 | 8)
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _perceive() -> void:
	var p: Node3D = Game.player
	if p and p.get("alive") and _can_see(p):
		if state != "chase" and state != "attack" and state != "bash":
			Sound.play_at("shriek" if kind == "runner" else "groan", global_position, 1.0)
			if director:
				director.alert_near(self, p.global_position)
		if state != "attack" and state != "bash":
			state = "chase"
		target = p
		last_seen = p.global_position
		_since = 0.0
		memory = Tune.v("memory_s") + level * 2.0


func _hear() -> void:
	if state == "chase" or state == "attack":
		return
	var best: Dictionary = {}
	var bv := 0.0
	for n: Dictionary in Game.noises:
		if n.source == self:
			continue
		var d := global_position.distance_to(n.pos)
		var r := float(n.radius) * (1.0 + (level - 1) * 0.08)
		if d < r and r - d > bv:
			bv = r - d
			best = n
	if best.is_empty():
		return
	var err := global_position.distance_to(best.pos) * 0.12
	goal = (best.pos as Vector3) + Vector3(randf_range(-err, err), 0, randf_range(-err, err))
	if state != "bash":
		state = "investigate"
	_invest_t = 7.0


## Called by the director when a nearby zombie spots prey.
func alert(pos: Vector3) -> void:
	if state == "wander" or state == "investigate":
		state = "investigate"
		goal = pos + Vector3(randf_range(-2, 2), 0, randf_range(-2, 2))
		_invest_t = 8.0


# ---------------------------------------------------------------- doors and windows
func _blocking(n: Node) -> bool:
	if n is Door:
		return (n as Door).blocks()
	if n is WindowEnt:
		return not (n as WindowEnt).passable()
	return false


func _blocker_ahead() -> Node:
	var best: Node = null
	var bd := 1.6
	for n in get_tree().get_nodes_in_group("interactable"):
		if not (n is Door or n is WindowEnt) or not _blocking(n):
			continue
		var d := global_position.distance_to(n.center() - Vector3(0, 1.0, 0))
		if d < bd:
			bd = d
			best = n
	return best


func _try_window(tp: Vector3) -> void:
	# prey inside a building and the way round is long: go at the nearest window
	if not Game.world:
		return
	var b: Building = Game.world.building_at(tp)
	if b == null or b.contains(global_position):
		return
	if global_position.distance_to(tp) > 9.0:
		return
	var best: WindowEnt = null
	var bd := 99.0
	for w in b.windows:
		var d := w.global_position.distance_to(global_position) + w.global_position.distance_to(tp)
		if d < bd:
			bd = d
			best = w
	if best and best.global_position.distance_to(global_position) < 1.4:
		if best.passable():
			_start_climb(best)
		else:
			state = "bash"
			_bash_target = best
			_bash_t = 0.8
	elif best and _agent.is_navigation_finished():
		_agent.target_position = best.global_position


func _start_climb(w: WindowEnt) -> void:
	var local := w.to_local(global_position)
	var side := 1.0 if local.z > 0.0 else -1.0
	_climb = {"from": global_position, "to": w.to_global(Vector3(0, 0, -side * 0.8)), "t": 0.0}
	_climb.to.y = global_position.y
	collision_mask = 0
	state = "chase" if target else "investigate"


func _do_climb(delta: float) -> void:
	_climb.t = float(_climb.t) + delta / (Tune.v("climb_seconds") * 1.8)
	var t: float = minf(1.0, _climb.t)
	var pos: Vector3 = (_climb.from as Vector3).lerp(_climb.to, t)
	pos.y += sin(t * PI) * 0.8
	global_position = pos
	rig.animate(delta, {"mode": "bash", "atk": t})
	if t >= 1.0:
		_climb = {}
		collision_mask = 1 | 8


# ---------------------------------------------------------------- damage
## A blow: damage, push, maybe a knockdown; death turns the body into a ragdoll.
func take_hit(dmg: float, dir: Vector3, knock: float, heavy: float, head: bool, src: Node3D) -> void:
	if not alive:
		return
	if head:
		dmg *= 1.6
	hp -= dmg
	_hurt = 1.0
	_stun = 0.35
	Fx.blood(global_position + Vector3(0, 1.3, 0), dir, 1.8 if heavy > 0.2 else 1.1)
	if src == Game.player and state != "chase":
		state = "chase"
		target = src
		last_seen = src.global_position
		memory = Tune.v("memory_s") + level * 2.0
	if hp <= 0.0:
		_die(dir, heavy, head)
		return
	velocity += dir * 2.0
	if randf() < knock and state != "down":
		state = "down"
		_down_t = randf_range(1.6, 2.6)


## Pushed by the player: staggers, often falls.
func shove(dir: Vector3, chance: float) -> void:
	if not alive:
		return
	global_position += dir * 0.9
	_stun = 0.8
	_atk_t = 0.0
	if state == "attack":
		state = "chase"
	if randf() < chance * (0.55 if kind == "runner" else 1.0):
		state = "down"
		_down_t = randf_range(1.6, 2.6)


func _die(dir: Vector3, heavy: float, head: bool) -> void:
	alive = false
	remove_from_group("zombie")
	Game.kills += 1
	if heavy > 0.0 and randf() < heavy * (1.4 if head else 1.0):
		var which := "head" if head or randf() < 0.5 else ("arm_l" if randf() < 0.5 else "arm_r")
		var gib := rig.detach(which)
		if gib:
			Fx.gib(gib, dir)
	var rd := Ragdoll.from_rig(rig, Game.world, dir * Tune.v("ragdoll_impulse") * (1.5 if heavy > 0.2 else 1.0) + Vector3(0, 1.5, 0))
	rig = null
	Fx.blood_pool(global_position)
	if director:
		director.on_zombie_died(self, rd)
	queue_free()
