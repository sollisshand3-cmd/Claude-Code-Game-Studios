class_name ZombieDirector
extends Node
## Keeps the right number of zombies near the player from each region's population: none on the
## day before, then walkers from day 2, runners at night from the evening of day 2. Far zombies go
## back to their region's pool; the dead leave it for good. Corpses beyond the limit are cleared.

var world: WorldGen
var pools: Dictionary = {}
var rng := RandomNumberGenerator.new()
var _t := 0.0
var _corpses: Array[Node] = []


## Fills the regions' populations for a new game.
func reset(seed_v: int) -> void:
	rng.seed = seed_v + 99
	pools = {"pekan": Tune.i("zombies_town"), "bandar": Tune.i("zombies_city"), "ladang": Tune.i("zombies_farm"),
		"hutan": Tune.i("zombies_forest"), "paya": Tune.i("zombies_swamp"), "makmal": Tune.i("zombies_lab"), "liar": Tune.i("zombies_wild")}
	for z in get_tree().get_nodes_in_group("zombie"):
		z.queue_free()
	for c in _corpses:
		if is_instance_valid(c):
			c.queue_free()
	_corpses.clear()


## The region id a point lies in ("liar" for the wilds between).
func region_at(p: Vector3) -> String:
	for id: String in world.regions.keys():
		if (world.regions[id].rect as Rect2).has_point(Vector2(p.x, p.z)):
			return id
	return "liar"


func _physics_process(delta: float) -> void:
	if world == null or Game.player == null or not Game.running or Game.paused:
		return
	_t -= delta
	if _t > 0.0:
		return
	_t = 0.5
	var pp: Vector3 = Game.player.global_position
	var active := get_tree().get_nodes_in_group("zombie")
	# send far, idle zombies home
	for z: Zombie in active:
		if z.global_position.distance_to(pp) > Tune.v("active_zombie_radius_m") + 30.0 and z.state != "chase":
			pools[z.region] = int(pools.get(z.region, 0)) + 1
			z.queue_free()
	if not Game.outbreak():
		return
	var count := active.size()
	var cap := Tune.i("max_active_zombies")
	var tries := 0
	while count < cap and tries < 6:
		tries += 1
		var a := rng.randf() * TAU
		var r := rng.randf_range(28.0, Tune.v("active_zombie_radius_m"))
		var p := pp + Vector3(cos(a) * r, 0, sin(a) * r)
		p.y = world.height(p.x, p.z)
		if p.y < 0.2 or absf(p.x) > 740 or absf(p.z) > 740:
			continue
		var reg := region_at(p)
		var left := int(pools.get(reg, 0))
		if left <= 0:
			continue
		# how crowded each region is near the player
		var local_cap := Tune.i("near_cap_" + reg)
		if _in_region(active, reg) >= local_cap:
			continue
		if _in_view(p):
			continue
		pools[reg] = left - 1
		_spawn(p, reg)
		count += 1


func _in_region(list: Array, reg: String) -> int:
	var n := 0
	for z: Zombie in list:
		if is_instance_valid(z) and z.region == reg:
			n += 1
	return n


func _in_view(p: Vector3) -> bool:
	var cam := Game.camera
	if cam == null:
		return false
	return cam.is_position_in_frustum(p + Vector3(0, 1, 0))


func _spawn(p: Vector3, reg: String) -> Zombie:
	var z := Zombie.new()
	var night := Game.darkness > 0.55
	var kind := "runner" if night and Game.time >= Tune.v("runner_from_hour") and rng.randf() < Tune.v("runner_chance") else "walker"
	var lvl := clampi(1 + int(maxf(0.0, Game.time - 48.0) / 48.0) + (1 if reg == "makmal" else 0), 1, 5)
	z.setup(kind, HumanRig.random_look(rng), lvl, rng)
	z.region = reg
	z.director = self
	world.add_child(z)
	var map := world.get_world_3d().navigation_map
	var np := NavigationServer3D.map_get_closest_point(map, p)
	z.global_position = np if np != Vector3.ZERO and np.distance_to(p) < 6.0 else p + Vector3(0, 0.2, 0)
	z.rig.rotation.y = rng.randf() * TAU
	return z


## A zombie that spots prey calls the ones around it.
func alert_near(src: Zombie, pos: Vector3) -> void:
	for z: Zombie in get_tree().get_nodes_in_group("zombie"):
		if z != src and z.global_position.distance_to(src.global_position) < 9.0:
			z.alert(pos)


## Keeps the corpse count bounded.
func on_zombie_died(_z: Zombie, corpse: Node) -> void:
	if corpse:
		_corpses.append(corpse)
	while _corpses.size() > Tune.i("corpse_limit"):
		var c: Node = _corpses.pop_front()
		if is_instance_valid(c):
			c.queue_free()
