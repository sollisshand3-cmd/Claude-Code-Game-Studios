class_name WorldGen
extends Node3D
## The whole world: layout of the regions and roads, terrain chunks, water, bridges, buildings,
## street props, vegetation, and the streaming of collision, grass and navigation near the player.

const CHUNK := 64.0
const CHUNKS := 24
const HALF := 768.0
const SURF_ASPHALT := 5
const SURF_DIRT := 1
const SURF_CONCRETE := 9
const SURF_GRASS := 0
const SURF_FARM := 6
const SURF_FOREST := 7
const KEEP := 255

## Regions: id -> {name, rect (world xz), h (flat height), label position}
var regions := {
	"pekan": {"name": "Pekan Lembah", "rect": Rect2(-150, -120, 300, 240), "h": 2.0},
	"bandar": {"name": "Bandar Jaya", "rect": Rect2(300, -240, 400, 380), "h": 2.0},
	"ladang": {"name": "Ladang Seri", "rect": Rect2(-600, 300, 300, 220), "h": 2.0},
	"makmal": {"name": "Makmal BioGen", "rect": Rect2(-70, -610, 140, 100), "h": 20.0},
	"hutan": {"name": "Hutan Simpan", "rect": Rect2(-700, -700, 480, 520), "h": -1.0},
	"paya": {"name": "Paya Bakau", "rect": Rect2(280, 260, 340, 340), "h": -1.0},
}
## Roads: [x0, z0, y0, x1, z1, y1, half width, surface, kind]
var roads: Array = []
var buildings: Array[Building] = []
var lamps: Array = []
var terrain: RefCounted
var map_image: Image
var player_home: Building = null
var player_spawn := Vector3.ZERO

var rng := RandomNumberGenerator.new()
var _nav_boxes: Dictionary = {}  # chunk key -> [[Transform3D, Vector3]]
var _trees: Dictionary = {}  # chunk key -> [[Vector3 pos, float radius]]
var _coll: Dictionary = {}  # chunk key -> StaticBody3D
var _grass: Dictionary = {}  # chunk key -> MultiMeshInstance3D
var _nav: Dictionary = {}  # chunk key -> NavigationRegion3D
var _nav_queue: Array = []
var _nav_busy := 0
var _props := MeshKit.new()
var _props_metal := MeshKit.new()
var _prop_boxes: Array = []
var _bulbs := MeshKit.new()
var _bulbs_mi: MeshInstance3D
var _grass_mesh: Mesh
var _grass_mat: ShaderMaterial
var _labels: Array = []


static func ckey(cx: int, cz: int) -> int:
	return cx * 1000 + cz


static func chunk_of(p: Vector3) -> Vector2i:
	return Vector2i(clampi(int(floor((p.x + HALF) / CHUNK)), 0, CHUNKS - 1), clampi(int(floor((p.z + HALF) / CHUNK)), 0, CHUNKS - 1))


## Ground height at x, z.
func height(x: float, z: float) -> float:
	return float(terrain.call("Height", x, z))


## Surface id at x, z (see TerrainBuilder.Surf).
func surface(x: float, z: float) -> int:
	return int(terrain.call("Surface", x, z))


var _bgrid: Dictionary = {}


## The building whose ground floor contains p, or null.
func building_at(p: Vector3) -> Building:
	for b: Building in _bgrid.get(Vector2i(int(floor(p.x / 32.0)), int(floor(p.z / 32.0))), []):
		if b.contains(p):
			return b
	return null


## Buildings whose footprint comes within r metres of p.
func buildings_near(p: Vector3, r: float) -> Array[Building]:
	var out: Array[Building] = []
	var seen: Dictionary = {}
	for gx in range(int(floor((p.x - r) / 32.0)), int(floor((p.x + r) / 32.0)) + 1):
		for gz in range(int(floor((p.z - r) / 32.0)), int(floor((p.z + r) / 32.0)) + 1):
			for b: Building in _bgrid.get(Vector2i(gx, gz), []):
				if not seen.has(b):
					seen[b] = true
					out.append(b)
	return out


func _index_buildings() -> void:
	_bgrid.clear()
	for b in buildings:
		var r := b.rect()
		for gx in range(int(floor(r.position.x / 32.0)), int(floor(r.end.x / 32.0)) + 1):
			for gz in range(int(floor(r.position.y / 32.0)), int(floor(r.end.y / 32.0)) + 1):
				(_bgrid.get_or_add(Vector2i(gx, gz), []) as Array).append(b)


## Names to show on the world map: [[text, Vector3]].
func map_labels() -> Array:
	return _labels


## Builds everything. Takes a few seconds; progress goes to the callback (0..1, text).
func generate(seed_v: int, progress: Callable) -> void:
	rng.seed = seed_v
	_layout()
	progress.call(0.05, "Membentuk muka bumi...")
	terrain = load("res://src/world/TerrainBuilder.cs").new()
	terrain.call("Setup", seed_v)
	for id: String in regions.keys():
		var r: Dictionary = regions[id]
		if float(r.h) >= 0.0:
			var rr: Rect2 = r.rect
			var surf := KEEP
			if id == "bandar":
				surf = SURF_CONCRETE
			terrain.call("AddFlat", rr.position.x, rr.position.y, rr.end.x, rr.end.y, float(r.h), 26.0 if id != "makmal" else 40.0, surf)
	for rd: Array in roads:
		terrain.call("AddRoad", rd[0], rd[1], rd[2], rd[3], rd[4], rd[5], rd[6], rd[7])
	terrain.call("Build")
	Game.terrain = terrain
	await get_tree().process_frame
	progress.call(0.25, "Menyusun tanah...")
	var tmat := Mats.get_mat("terrain")
	for cz in CHUNKS:
		for cx in CHUNKS:
			var mi := MeshInstance3D.new()
			mi.mesh = terrain.call("ChunkMesh", cx, cz)
			mi.material_override = tmat
			mi.visibility_range_end = 320.0
			add_child(mi)
		if cz % 6 == 5:
			await get_tree().process_frame
	_make_water()
	progress.call(0.35, "Membina jalan dan jambatan...")
	await get_tree().process_frame
	for rd: Array in roads:
		_road_mesh(rd)
	_bridges()
	progress.call(0.45, "Membina pekan...")
	await get_tree().process_frame
	_town()
	progress.call(0.55, "Membina bandar...")
	await get_tree().process_frame
	_city()
	progress.call(0.65, "Ladang, makmal, hutan dan paya...")
	await get_tree().process_frame
	_farm()
	_lab()
	_outposts()
	_finish_props()
	progress.call(0.75, "Menanam pokok...")
	await get_tree().process_frame
	_vegetation()
	progress.call(0.9, "Melukis peta...")
	await get_tree().process_frame
	_make_map()
	_grass_setup()
	_index_buildings()
	progress.call(1.0, "Siap.")


# ---------------------------------------------------------------- layout
func _layout() -> void:
	roads.clear()
	var R := func(x0: float, z0: float, y0: float, x1: float, z1: float, y1: float, hw: float, surf: int, kind: String) -> void:
		roads.append([x0, z0, y0, x1, z1, y1, hw, surf, kind])
	# highway west - town - city - east
	R.call(-760, 0, 14, -150, 0, 2, 5.0, SURF_ASPHALT, "lebuhraya")
	R.call(-150, 0, 2, 300, 0, 2, 5.0, SURF_ASPHALT, "lebuhraya")
	R.call(300, 0, 2, 700, 0, 2, 5.0, SURF_ASPHALT, "lebuhraya")
	R.call(700, 0, 2, 760, 0, 18, 5.0, SURF_ASPHALT, "lebuhraya")
	# town streets
	for z in [-90, -40, 45, 95]:
		R.call(-150, z, 2, 150, z, 2, 3.5, SURF_ASPHALT, "jalan")
	for x in [-120, -60, 0, 60, 120]:
		R.call(x, -120, 2, x, 120, 2, 3.5, SURF_ASPHALT, "jalan")
	# city streets
	for z in [-200, -110, 90]:
		R.call(300, z, 2, 700, z, 2, 4.5, SURF_ASPHALT, "jalan")
	for x in [320, 410, 500, 590, 680]:
		R.call(x, -240, 2, x, 140, 2, 4.5, SURF_ASPHALT, "jalan")
	# north to the lab, south across the river to the farm, roads to the swamp and the forest
	R.call(0, -120, 2, 0, -520, 20, 4.0, SURF_ASPHALT, "jalan")
	R.call(0, 120, 2, 0, 300, 2, 4.0, SURF_ASPHALT, "jalan")
	R.call(0, 300, 2, -300, 400, 2, 3.5, SURF_ASPHALT, "jalan")
	R.call(-300, 400, 2, -580, 400, 2, 3.0, SURF_DIRT, "tanah")
	R.call(500, 140, 2, 470, 330, 0.8, 3.0, SURF_DIRT, "tanah")
	R.call(-150, -60, 2, -430, -360, 13, 2.8, SURF_DIRT, "tanah")
	_labels = [
		["Pekan Lembah", Vector3(0, 0, -20)], ["Bandar Jaya", Vector3(500, 0, -60)], ["Ladang Seri", Vector3(-450, 0, 420)],
		["Makmal BioGen", Vector3(0, 0, -560)], ["Hutan Simpan", Vector3(-470, 0, -460)], ["Paya Bakau", Vector3(450, 0, 430)],
		["Sungai Lembah", Vector3(-300, 0, 200)],
	]


# ---------------------------------------------------------------- water and roads
func _make_water() -> void:
	var mi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(HALF * 2.0, HALF * 2.0)
	pm.subdivide_width = 64
	pm.subdivide_depth = 64
	mi.mesh = pm
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode cull_disabled;
uniform vec3 deep : source_color = vec3(0.05, 0.16, 0.2);
uniform vec3 shallow : source_color = vec3(0.16, 0.32, 0.34);
uniform float rain = 0.0;
varying vec3 wp;
void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += sin(wp.x * 0.35 + TIME * 1.1) * 0.05 + sin(wp.z * 0.27 - TIME * 0.9) * 0.05;
}
void fragment() {
	float n = sin(wp.x * 1.7 + TIME * 2.0) * sin(wp.z * 1.3 - TIME * 1.6) + sin((wp.x + wp.z) * 4.0 + TIME * 5.0) * 0.3 * (1.0 + rain * 3.0);
	ALBEDO = mix(deep, shallow, 0.35 + n * 0.05);
	ROUGHNESS = 0.04 + rain * 0.1;
	METALLIC = 0.2;
	SPECULAR = 0.8;
	NORMAL_MAP = normalize(vec3(n * 0.08, n * 0.06, 1.0)) * 0.5 + 0.5;
	ALPHA = 0.88;
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mi.material_override = mat
	mi.position.y = 0.0
	mi.set_meta("water", true)
	add_child(mi)


func _road_mesh(rd: Array) -> void:
	var a := Vector2(rd[0], rd[1])
	var b := Vector2(rd[3], rd[4])
	var hw: float = rd[6]
	var col := Color("3a3c40") if int(rd[7]) == SURF_ASPHALT else Color("7a6448")
	var k := MeshKit.new()
	var lines := MeshKit.new()
	var L := a.distance_to(b)
	var n := maxi(1, int(ceil(L / 4.0)))
	var dir := (b - a).normalized()
	var side := Vector2(-dir.y, dir.x)
	for s in n:
		var t0 := float(s) / n
		var t1 := float(s + 1) / n
		var p0 := a.lerp(b, t0)
		var p1 := a.lerp(b, t1)
		var y0 := maxf(height(p0.x, p0.y), _bridge_y(p0, rd)) + 0.06
		var y1 := maxf(height(p1.x, p1.y), _bridge_y(p1, rd)) + 0.06
		var l0 := p0 + side * hw
		var r0 := p0 - side * hw
		var l1 := p1 + side * hw
		var r1 := p1 - side * hw
		k.quad(Vector3(r0.x, y0, r0.y), Vector3(l0.x, y0, l0.y), Vector3(l1.x, y1, l1.y), Vector3(r1.x, y1, r1.y), col)
		if int(rd[7]) == SURF_ASPHALT and s % 2 == 0:
			var m0 := p0 + side * 0.08
			var m1 := p0.lerp(p1, 0.6) + side * 0.08
			var q0 := p0 - side * 0.08
			var q1 := p0.lerp(p1, 0.6) - side * 0.08
			lines.quad(Vector3(q0.x, y0 + 0.01, q0.y), Vector3(m0.x, y0 + 0.01, m0.y), Vector3(m1.x, lerpf(y0, y1, 0.6) + 0.01, m1.y), Vector3(q1.x, lerpf(y0, y1, 0.6) + 0.01, q1.y), Color("d8c25a"))
	var mi := MeshInstance3D.new()
	mi.mesh = k.commit()
	mi.material_override = Mats.get_mat("road")
	mi.visibility_range_end = 300.0
	add_child(mi)
	var lm := lines.commit()
	if lm:
		var mi2 := MeshInstance3D.new()
		mi2.mesh = lm
		mi2.material_override = Mats.get_mat("plain")
		mi2.visibility_range_end = 200.0
		add_child(mi2)


## Height of a bridge deck at point p of road rd, or -INF where there is no bridge.
func _bridge_y(p: Vector2, rd: Array) -> float:
	var rz: float = 190.0 + 32.0 * sin(p.x / 130.0) + 12.0 * sin(p.x / 47.0)
	if absf(p.y - rz) < 24.0:
		var a := Vector2(rd[0], rd[1])
		var b := Vector2(rd[3], rd[4])
		var t := clampf((p - a).dot(b - a) / maxf(1.0, (b - a).length_squared()), 0.0, 1.0)
		return lerpf(rd[2], rd[5], t) + 0.4
	return -INF


func _bridges() -> void:
	for rd: Array in roads:
		var a := Vector2(rd[0], rd[1])
		var b := Vector2(rd[3], rd[4])
		var L := a.distance_to(b)
		var inside := false
		var start := 0.0
		var steps := int(L / 2.0)
		for s in steps + 1:
			var t := float(s) / maxf(1, steps)
			var p := a.lerp(b, t)
			var y := _bridge_y(p, rd)
			var on := y > -1000.0
			if on and not inside:
				inside = true
				start = t
			elif (not on or s == steps) and inside:
				inside = false
				_bridge(rd, start, t)


func _bridge(rd: Array, t0: float, t1: float) -> void:
	var a := Vector2(rd[0], rd[1])
	var b := Vector2(rd[3], rd[4])
	var p0 := a.lerp(b, t0)
	var p1 := a.lerp(b, t1)
	var mid := (p0 + p1) * 0.5
	var L := p0.distance_to(p1) + 2.0
	var hw: float = float(rd[6]) + 1.0
	var y := _bridge_y(mid, rd)
	var yaw := atan2(b.x - a.x, b.y - a.y)
	var k := MeshKit.new()
	var xf := Transform3D(Basis(Vector3.UP, yaw), Vector3(mid.x, y - 0.2, mid.y))
	k.box(Vector3(hw * 2.0, 0.4, L), xf, Color("6e6a64"))
	for s in [-1, 1]:
		k.box(Vector3(0.25, 1.0, L), xf * Transform3D(Basis(), Vector3(s * (hw - 0.1), 0.7, 0)), Color("8a857c"))
		var z := -L * 0.5 + 3.0
		while z < L * 0.5:
			k.box(Vector3(0.6, 5.0, 0.6), xf * Transform3D(Basis(), Vector3(s * (hw - 0.6), -2.6, z)), Color("5a5650"))
			z += 7.0
	var mi := MeshInstance3D.new()
	mi.mesh = k.commit()
	mi.material_override = Mats.get_mat("plain")
	add_child(mi)
	var body := StaticBody3D.new()
	add_child(body)
	for spec: Array in [[Vector3(hw * 2.0, 0.4, L), Vector3(0, 0, 0)], [Vector3(0.3, 1.2, L), Vector3(-(hw - 0.1), 0.7, 0)], [Vector3(0.3, 1.2, L), Vector3(hw - 0.1, 0.7, 0)]]:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = spec[0]
		cs.shape = bs
		cs.transform = xf * Transform3D(Basis(), spec[1])
		body.add_child(cs)
		add_nav_box(cs.transform, spec[0])


# ---------------------------------------------------------------- town
func _lots(block: Rect2, front_n: bool, front_s: bool, lot_w: float) -> Array:
	# splits a block into lots along its north and south streets: [Rect2, facing (0 north, PI south)]
	var out: Array = []
	var rows: Array = []
	if front_n and front_s and block.size.y >= 26:
		rows = [[Rect2(block.position, Vector2(block.size.x, block.size.y * 0.5)), 0.0], [Rect2(block.position + Vector2(0, block.size.y * 0.5), Vector2(block.size.x, block.size.y * 0.5)), PI]]
	else:
		rows = [[block, 0.0 if front_n else PI]]
	for r: Array in rows:
		var rr: Rect2 = r[0]
		var n := maxi(1, int(floor(rr.size.x / lot_w)))
		var lw := rr.size.x / n
		for k in n:
			out.append([Rect2(rr.position.x + k * lw, rr.position.y, lw, rr.size.y), r[1]])
	return out


func _place_building(kind: String, lot: Rect2, facing: float, w: int, d: int, floors: int, region: String, setback := 3.0) -> Building:
	var gen := BuildingGen.new(rng, self)
	w = mini(w, int(lot.size.x) - 2)
	d = mini(d, int(lot.size.y) - 2)
	var cx := lot.position.x + lot.size.x * 0.5
	var cz: float
	if facing == 0.0:
		cz = lot.position.y + setback + d * 0.5
	else:
		cz = lot.end.y - setback - d * 0.5
	var y := height(cx, cz) + 0.02
	var b := gen.make(kind, self, Vector3(cx, y, cz), facing, w, d, floors, region)
	b.set_meta("lit", rng.randf() < (0.95 if kind == "polis" or kind == "hospital" else 0.7))
	buildings.append(b)
	return b


func _town() -> void:
	var xs := [-150, -120, -60, 0, 60, 120, 150]
	var zs := [-120, -90, -40, 0, 45, 95, 120]
	var shops := ["kedai", "farmasi", "kedai", "kedai"]
	for zi in zs.size() - 1:
		for xi in xs.size() - 1:
			var x0: float = xs[xi] + (4.5 if xi > 0 else 0.0)
			var x1: float = xs[xi + 1] - (4.5 if xi < xs.size() - 2 else 0.0)
			var z0: float = zs[zi] + (4.5 if zi > 0 else 2.0)
			var z1: float = zs[zi + 1] - (4.5 if zi < zs.size() - 2 else 2.0)
			var block := Rect2(x0, z0, x1 - x0, z1 - z0)
			if block.size.x < 12 or block.size.y < 12:
				continue
			var has_n := zi > 0
			var has_s := zi < zs.size() - 2
			for lot: Array in _lots(block, has_n, has_s, 16.0):
				var r: Rect2 = lot[0]
				var c := r.get_center()
				if r.size.y < 11:
					continue
				var near_center := absf(c.x) < 70 and absf(c.y) < 60
				var roll := rng.randf()
				if near_center and roll < 0.35 and not shops.is_empty():
					_place_building(shops.pop_back(), r, lot[1], 14, 10, 1, "pekan", 1.5)
				elif roll < 0.08:
					_park(r)
				elif roll < 0.92:
					var b := _place_building("rumah", r, lot[1], rng.randi_range(8, 10), rng.randi_range(7, 8), 1, "pekan")
					_yard(r, b, lot[1])
					if player_home == null and absf(c.x) < 50 and c.y > 5 and c.y < 45 and lot[1] == 0.0:
						player_home = b
		# a gas station on the highway's east end
	_gas_station(Vector2(135, -14), 0.0, "pekan")
	if player_home == null:
		player_home = buildings[0]
	player_spawn = player_home.to_global(Vector3(-1.5, 0.3, -1.0))
	player_home.set_meta("lit", true)
	# the home's shed holds the first tools
	var gen := BuildingGen.new(rng, self)
	var shed := gen.make("bangsal", self, player_home.to_global(Vector3(player_home.w * 0.5 - 1.5, 0, player_home.d * 0.5 + 3.2)), player_home.rotation.y, 3, 3, 1, "pekan")
	buildings.append(shed)
	_lamps_along_streets(Rect2(-150, -120, 300, 240), [-90, -40, 0, 45, 95], [-120, -60, 0, 60, 120], 3.5)


func _yard(lot: Rect2, b: Building, facing: float) -> void:
	# a low picket fence round the back, a bin, a tree
	var back_z := lot.end.y - 0.6 if facing == 0.0 else lot.position.y + 0.6
	if rng.randf() < 0.6:
		_fence_line(Vector2(lot.position.x + 0.6, back_z), Vector2(lot.end.x - 0.6, back_z), Color("e8e2d4"))
	var fz := lot.position.y + 1.0 if facing == 0.0 else lot.end.y - 1.0
	var bx := lot.position.x + 1.2
	_prop_box(Vector3(0.6, 0.9, 0.6), Vector3(bx, height(bx, fz) + 0.45, fz), Color("3a5a3a"), true)
	if rng.randf() < 0.65:
		_tree_spot(Vector2(rng.randf_range(lot.position.x + 2, lot.end.x - 2), lerpf(back_z, b.global_position.z, 0.25)), "oak" if rng.randf() < 0.6 else "palm")


func _park(r: Rect2) -> void:
	for k in 6:
		_tree_spot(Vector2(rng.randf_range(r.position.x + 2, r.end.x - 2), rng.randf_range(r.position.y + 2, r.end.y - 2)), "oak")
	var c := r.get_center()
	for s in [-3, 3]:
		_prop_box(Vector3(1.8, 0.5, 0.6), Vector3(c.x + s, height(c.x, c.y) + 0.25, c.y + 2.0), Color("8a5a32"), true)


func _gas_station(pos: Vector2, yaw: float, region: String) -> void:
	var y := height(pos.x, pos.y)
	var xf := Transform3D(Basis(Vector3.UP, yaw), Vector3(pos.x, y, pos.y))
	_props.box(Vector3(12, 0.4, 8), xf * Transform3D(Basis(), Vector3(0, 4.6, 0)), Color("e8e8e8"))
	_props.box(Vector3(12.2, 0.5, 8.2), xf * Transform3D(Basis(), Vector3(0, 4.2, 0)), Color("c23a26"))
	for sx in [-5, 5]:
		for sz in [-3, 3]:
			_prop_box(Vector3(0.4, 4.2, 0.4), xf * Vector3(sx, 2.1, sz), Color("d8d8d8"), true)
	for sx in [-2, 2]:
		_prop_box(Vector3(0.9, 1.6, 0.6), xf * Vector3(sx, 0.8, 0), Color("d9d9d9"), true)
	var lot := Rect2(pos.x - 6, pos.y - 16, 12, 9)
	_place_building("kios", lot, 0.0, 8, 5, 1, region, 1.0)


func _lamps_along_streets(area: Rect2, zs: Array, xs: Array, hw: float) -> void:
	var s := 1
	for z: float in zs:
		var x := area.position.x + 8.0
		while x < area.end.x - 4.0:
			_lamp(Vector2(x, z + s * (hw + 1.2)))
			s = -s
			x += 22.0
	for x: float in xs:
		var z := area.position.y + 12.0
		while z < area.end.y - 4.0:
			var near := false
			for zz: float in zs:
				if absf(z - zz) < 8.0:
					near = true
			if not near:
				_lamp(Vector2(x + s * (hw + 1.2), z))
				s = -s
			z += 22.0


func _lamp(p: Vector2) -> void:
	var y := height(p.x, p.y)
	_props_metal.boxp(Vector3(0.16, 5.0, 0.16), Vector3(p.x, y + 2.5, p.y), Color("3a3f44"))
	_props_metal.boxp(Vector3(1.0, 0.12, 0.14), Vector3(p.x, y + 4.95, p.y), Color("3a3f44"))
	_bulbs.boxp(Vector3(0.5, 0.14, 0.32), Vector3(p.x, y + 4.82, p.y), Color.WHITE)
	_prop_boxes.append([Transform3D(Basis(), Vector3(p.x, y + 2.5, p.y)), Vector3(0.2, 5.0, 0.2)])
	var l := OmniLight3D.new()
	l.position = Vector3(p.x, y + 4.6, p.y)
	l.omni_range = 13.0
	l.light_energy = 2.2
	l.light_color = Color(1.0, 0.78, 0.48)
	l.distance_fade_enabled = true
	l.distance_fade_begin = 60.0
	l.distance_fade_length = 20.0
	l.visible = false
	add_child(l)
	lamps.append(l)


func _fence_line(a: Vector2, b: Vector2, col: Color) -> void:
	var L := a.distance_to(b)
	var mid := (a + b) * 0.5
	var yaw := atan2(b.x - a.x, b.y - a.y)
	var y := height(mid.x, mid.y)
	var xf := Transform3D(Basis(Vector3.UP, yaw), Vector3(mid.x, y, mid.y))
	_props.box(Vector3(0.06, 0.1, L), xf * Transform3D(Basis(), Vector3(0, 0.75, 0)), col)
	_props.box(Vector3(0.06, 0.1, L), xf * Transform3D(Basis(), Vector3(0, 0.35, 0)), col)
	var n := int(L / 0.5)
	for k in n + 1:
		var t := -L * 0.5 + k * L / maxf(1, n)
		_props.box(Vector3(0.08, 1.0, 0.1), xf * Transform3D(Basis(), Vector3(0, 0.5, t)), col)
	_prop_boxes.append([xf * Transform3D(Basis(), Vector3(0, 0.5, 0)), Vector3(0.12, 1.0, L)])


func _prop_box(size: Vector3, pos: Vector3, col: Color, solid: bool) -> void:
	_props.boxp(size, pos, col)
	if solid:
		_prop_boxes.append([Transform3D(Basis(), pos), size])


# ---------------------------------------------------------------- city
func _city() -> void:
	var xs := [300, 320, 410, 500, 590, 680, 700]
	var zs := [-240, -200, -110, 0, 90, 140]
	var specials := ["hospital", "polis", "pasaraya", "sekolah", "gudang", "gudang", "farmasi", "kedai"]
	for zi in zs.size() - 1:
		for xi in xs.size() - 1:
			var x0: float = xs[xi] + 5.5
			var x1: float = xs[xi + 1] - 5.5
			var z0: float = zs[zi] + 5.5
			var z1: float = zs[zi + 1] - 5.5
			var block := Rect2(x0, z0, x1 - x0, z1 - z0)
			if block.size.x < 14 or block.size.y < 14:
				continue
			_city_block_ground(block)
			var kind := "apartmen"
			if not specials.is_empty() and rng.randf() < 0.45:
				kind = specials.pop_back()
			match kind:
				"hospital":
					_place_building("hospital", block, 0.0, mini(34, int(block.size.x) - 4), mini(22, int(block.size.y) - 4), 3, "bandar", 2.0)
				"polis":
					_place_building("polis", block, 0.0, 20, 14, 2, "bandar", 2.0)
				"pasaraya":
					_place_building("pasaraya", block, 0.0, 30, 22, 1, "bandar", 3.0)
				"sekolah":
					_place_building("sekolah", block, 0.0, 34, 14, 2, "bandar", 2.0)
				"gudang":
					_place_building("gudang", block, PI, 30, 20, 1, "bandar", 2.0)
				_:
					for lot: Array in _lots(block, true, true, 28.0):
						var r: Rect2 = lot[0]
						if r.size.y < 14:
							continue
						_place_building(kind, r, lot[1], rng.randi_range(16, 24), rng.randi_range(12, 16), rng.randi_range(3, 8) if kind == "apartmen" else 1, "bandar", 1.5)
	_gas_station(Vector2(330, 14), PI, "bandar")
	_lamps_along_streets(Rect2(300, -240, 400, 380), [-200, -110, 0, 90], [320, 410, 500, 590, 680], 4.5)
	# parked cars on city and town streets
	for rd: Array in roads:
		if rd[8] != "jalan" and rd[8] != "lebuhraya":
			continue
		var a := Vector2(rd[0], rd[1])
		var b := Vector2(rd[3], rd[4])
		var L := a.distance_to(b)
		var dir := (b - a).normalized()
		var side := Vector2(-dir.y, dir.x)
		var t := rng.randf_range(8, 20)
		while t < L - 6:
			var p := a + dir * t
			var in_built := (regions.pekan.rect as Rect2).has_point(p) or (regions.bandar.rect as Rect2).has_point(p)
			if in_built and rng.randf() < 0.45:
				var s := 1.0 if rng.randf() < 0.5 else -1.0
				var cp := p + side * s * (float(rd[6]) - 1.3)
				_car(cp, atan2(dir.x, dir.y) + (PI if s < 0 else 0.0))
			t += rng.randf_range(10, 26)


func _city_block_ground(block: Rect2) -> void:
	# a kerb, a pavement ring, and a lawn inside with trees and benches
	var y := height(block.get_center().x, block.get_center().y)
	var c := block.get_center()
	_props.boxp(Vector3(block.size.x, 0.12, block.size.y), Vector3(c.x, y + 0.02, c.y), Color("8e8b84"))
	var lawn := block.grow(-3.0)
	_props.boxp(Vector3(lawn.size.x, 0.1, lawn.size.y), Vector3(c.x, y + 0.04, c.y), Color("5d7a36"))
	for k in 6:
		var p := Vector2(rng.randf_range(lawn.position.x + 1.5, lawn.end.x - 1.5), lawn.position.y + 1.5 if k % 2 == 0 else lawn.end.y - 1.5)
		_tree_spot(p, "oak")
	for s in [-1, 1]:
		_prop_box(Vector3(1.8, 0.5, 0.6), Vector3(c.x + s * lawn.size.x * 0.3, y + 0.35, lawn.position.y + 0.9), Color("8a5a32"), true)


func _car(p: Vector2, yaw: float) -> void:
	var col: Color = [Color("b33a2e"), Color("2e5ab3"), Color("d9d9d9"), Color("2b2b2b"), Color("4a7a3a"), Color("c9a227"), Color("7a7a82")][rng.randi() % 7]
	var y := height(p.x, p.y)
	var xf := Transform3D(Basis(Vector3.UP, yaw), Vector3(p.x, y, p.y))
	_props_metal.box(Vector3(1.9, 0.7, 4.3), xf * Transform3D(Basis(), Vector3(0, 0.65, 0)), col)
	_props_metal.box(Vector3(1.75, 0.6, 2.2), xf * Transform3D(Basis(), Vector3(0, 1.25, -0.2)), col)
	_props.box(Vector3(1.8, 0.45, 2.1), xf * Transform3D(Basis(), Vector3(0, 1.25, -0.2)), Color("26323c"))
	for sx in [-1, 1]:
		for sz in [-1, 1]:
			_props.box(Vector3(0.3, 0.6, 0.6), xf * Transform3D(Basis(), Vector3(sx * 0.95, 0.32, sz * 1.35)), Color("1a1a1a"))
	_prop_boxes.append([xf * Transform3D(Basis(), Vector3(0, 0.8, 0)), Vector3(1.9, 1.6, 4.3)])


# ---------------------------------------------------------------- farm, lab, outposts
func _farm() -> void:
	var spots := [Vector2(-520, 340), Vector2(-380, 470), Vector2(-560, 470)]
	for sp: Vector2 in spots:
		var lot := Rect2(sp.x - 9, sp.y - 8, 18, 16)
		var b := _place_building("rumah_ladang", lot, 0.0, 10, 8, 1, "ladang", 2.0)
		var barn_lot := Rect2(sp.x + 14, sp.y - 10, 22, 20)
		_place_building("jelapang", barn_lot, 0.0, 14, 12, 1, "ladang", 2.0)
		var silo := Vector3(sp.x + 40, height(sp.x + 40, sp.y), sp.y)
		var cm := CylinderMesh.new()
		cm.top_radius = 2.4
		cm.bottom_radius = 2.4
		cm.height = 10.0
		cm.radial_segments = 12
		_props_metal.mesh(cm, Transform3D(Basis(), silo + Vector3(0, 5, 0)), Color("b8bcc0"))
		_prop_boxes.append([Transform3D(Basis(), silo + Vector3(0, 5, 0)), Vector3(4.8, 10, 4.8)])
		_fence_line(Vector2(sp.x - 30, sp.y - 20), Vector2(sp.x + 50, sp.y - 20), Color("8a6a48"))
		_fence_line(Vector2(sp.x - 30, sp.y + 22), Vector2(sp.x + 50, sp.y + 22), Color("8a6a48"))
		if b:
			add_pickup("parang", b.to_global(Vector3(2, 0.2, 2)))


func _lab() -> void:
	var r: Rect2 = regions.makmal.rect
	var lab := _place_building("makmal", Rect2(r.position.x + 40, r.position.y + 25, 60, 50), PI, 26, 14, 1, "makmal", 4.0)
	var y := float(regions.makmal.h)
	# chain-link fence round the compound, gate on the road
	var x0 := r.position.x + 10
	var x1 := r.end.x - 10
	var z0 := r.position.y + 10
	var z1 := r.end.y - 6
	_fence_line(Vector2(x0, z0), Vector2(x1, z0), Color("9aa3ab"))
	_fence_line(Vector2(x0, z0), Vector2(x0, z1), Color("9aa3ab"))
	_fence_line(Vector2(x1, z0), Vector2(x1, z1), Color("9aa3ab"))
	_fence_line(Vector2(x0, z1), Vector2(-6, z1), Color("9aa3ab"))
	_fence_line(Vector2(6, z1), Vector2(x1, z1), Color("9aa3ab"))
	# the antenna and its green beacon, seen from everywhere
	var bpos := lab.global_position + Vector3(9, 0, 0)
	_props_metal.boxp(Vector3(0.5, 14, 0.5), bpos + Vector3(0, 7 + 2.9, 0), Color("7a7a7a"))
	var beacon := OmniLight3D.new()
	beacon.position = bpos + Vector3(0, 17.5, 0)
	beacon.omni_range = 40.0
	beacon.light_color = Color(0.3, 1.0, 0.45)
	beacon.light_energy = 3.0
	add_child(beacon)
	beacon.set_meta("beacon", true)
	var orb := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.5
	sm.height = 1.0
	orb.mesh = sm
	orb.material_override = Mats.get_mat("glass_lab")
	orb.position = beacon.position
	add_child(orb)
	var glow := Sprite3D.new()
	glow.texture = _glow_tex()
	glow.modulate = Color(0.4, 1.0, 0.5, 0.8)
	glow.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	glow.pixel_size = 0.08
	glow.position = beacon.position
	glow.no_depth_test = false
	glow.shaded = false
	add_child(glow)
	_lamp(Vector2(-10, z1 + 2))
	_lamp(Vector2(10, z1 + 2))
	add_pickup("linggis", lab.to_global(Vector3(0, 0.2, 3)))


func _outposts() -> void:
	# a ranger's cabin in the forest, stilt huts at the swamp's edge
	var cabin := Rect2(-445, -372, 16, 14)
	var b := _place_building("rumah", cabin, 0.0, 9, 7, 1, "hutan")
	if b:
		add_pickup("kapak", b.to_global(Vector3(-1, 0.2, 1)))
	for p: Vector2 in [Vector2(470, 330), Vector2(420, 340)]:
		_place_building("bangsal", Rect2(p.x - 3, p.y - 3, 6, 6), 0.0, 3, 3, 1, "paya", 0.5)


func _glow_tex() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 64
	t.height = 64
	return t


func _finish_props() -> void:
	for pair in [[_props, "plain"], [_props_metal, "metal"]]:
		var m: ArrayMesh = (pair[0] as MeshKit).commit()
		if m:
			var mi := MeshInstance3D.new()
			mi.mesh = m
			mi.material_override = Mats.get_mat(pair[1])
			add_child(mi)
	_bulbs_mi = MeshInstance3D.new()
	_bulbs_mi.mesh = _bulbs.commit()
	_bulbs_mi.material_override = Mats.get_mat("lamp_off")
	add_child(_bulbs_mi)
	var body := StaticBody3D.new()
	add_child(body)
	for bx: Array in _prop_boxes:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = bx[1]
		cs.shape = bs
		cs.transform = bx[0]
		body.add_child(cs)
		add_nav_box(bx[0], bx[1])


## Street lamps and lit windows follow the night and the power.
func set_night_lights(on: bool) -> void:
	for l: OmniLight3D in lamps:
		l.visible = on
	if _bulbs_mi:
		_bulbs_mi.material_override = Mats.get_mat("lamp_on" if on else "lamp_off")
	for b in buildings:
		b.set_lit(on and b.has_meta("lit") and bool(b.get_meta("lit")))


# ---------------------------------------------------------------- vegetation
func _tree_mesh(kind: String) -> ArrayMesh:
	var k := MeshKit.new()
	match kind:
		"pine":
			var trunk := CylinderMesh.new(); trunk.top_radius = 0.12; trunk.bottom_radius = 0.2; trunk.height = 1.8; trunk.radial_segments = 5
			k.mesh(trunk, Transform3D(Basis(), Vector3(0, 0.9, 0)), Color("5a3e28"))
			for n in 3:
				var cone := CylinderMesh.new(); cone.top_radius = 0.0; cone.bottom_radius = 1.6 - n * 0.35; cone.height = 1.9 - n * 0.2; cone.radial_segments = 6
				k.mesh(cone, Transform3D(Basis(), Vector3(0, 2.2 + n * 1.0, 0)), [Color("2f5a34"), Color("36663a"), Color("3d703e")][n])
		"oak":
			var trunk2 := CylinderMesh.new(); trunk2.top_radius = 0.15; trunk2.bottom_radius = 0.26; trunk2.height = 2.2; trunk2.radial_segments = 5
			k.mesh(trunk2, Transform3D(Basis(), Vector3(0, 1.1, 0)), Color("5a3e28"))
			for spec: Array in [[Vector3(0, 2.9, 0), 1.6, Color("4f7a34")], [Vector3(0.7, 3.4, 0.3), 1.1, Color("5c8a3a")], [Vector3(-0.6, 3.3, -0.4), 1.0, Color("456e2e")]]:
				var sp := SphereMesh.new(); sp.radius = spec[1]; sp.height = float(spec[1]) * 1.7; sp.radial_segments = 6; sp.rings = 3
				k.mesh(sp, Transform3D(Basis(), spec[0]), spec[2])
		"palm":
			for n in 5:
				var seg := CylinderMesh.new(); seg.top_radius = 0.13; seg.bottom_radius = 0.16; seg.height = 0.95; seg.radial_segments = 5
				k.mesh(seg, Transform3D(Basis(Vector3.FORWARD, -0.05 * n), Vector3(n * 0.08, 0.47 + n * 0.9, 0)), Color("7a6248"))
			for n in 7:
				var a := n / 7.0 * TAU
				k.box(Vector3(2.4, 0.05, 0.5), Transform3D(Basis(Vector3.UP, -a) * Basis(Vector3.FORWARD, -0.45), Vector3(cos(a) * 1.0 + 0.4, 4.6, sin(a) * 1.0)), Color("4f8a3a"))
		"dead":
			var trunk3 := CylinderMesh.new(); trunk3.top_radius = 0.08; trunk3.bottom_radius = 0.22; trunk3.height = 3.4; trunk3.radial_segments = 5
			k.mesh(trunk3, Transform3D(Basis(), Vector3(0, 1.7, 0)), Color("4a3e34"))
			k.box(Vector3(0.08, 1.4, 0.08), Transform3D(Basis(Vector3.FORWARD, -0.8), Vector3(0.45, 2.5, 0)), Color("4a3e34"))
			k.box(Vector3(0.08, 1.2, 0.08), Transform3D(Basis(Vector3.FORWARD, 0.9), Vector3(-0.4, 2.1, 0.1)), Color("4a3e34"))
		"bush":
			var sp2 := SphereMesh.new(); sp2.radius = 0.7; sp2.height = 1.0; sp2.radial_segments = 6; sp2.rings = 3
			k.mesh(sp2, Transform3D(Basis(), Vector3(0, 0.45, 0)), Color("4a7a30"))
		"rock":
			var sp3 := SphereMesh.new(); sp3.radius = 0.8; sp3.height = 1.0; sp3.radial_segments = 5; sp3.rings = 2
			k.mesh(sp3, Transform3D(Basis(), Vector3(0, 0.25, 0)), Color("8a8780"))
	return k.commit()


var _veg: Dictionary = {}  # kind -> Array[Transform3D]


func _tree_spot(p: Vector2, kind: String) -> void:
	var y := height(p.x, p.y)
	var s := rng.randf_range(0.8, 1.25)
	var xf := Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s * rng.randf_range(0.9, 1.15), s)), Vector3(p.x, y - 0.05, p.y))
	(_veg.get_or_add(kind, []) as Array).append(xf)
	if kind != "bush":
		var key := ckey(chunk_of(xf.origin).x, chunk_of(xf.origin).y)
		(_trees.get_or_add(key, []) as Array).append([xf.origin, (0.6 if kind == "rock" else 0.28) * s])
		add_nav_box(Transform3D(Basis(), xf.origin + Vector3(0, 1, 0)), Vector3(0.5, 2.0, 0.5) * s)


func _built(p: Vector2) -> bool:
	for id in ["pekan", "bandar", "makmal"]:
		if (regions[id].rect as Rect2).grow(6).has_point(p):
			return true
	for rd: Array in roads:
		var a := Vector2(rd[0], rd[1])
		var b := Vector2(rd[3], rd[4])
		var t := clampf((p - a).dot(b - a) / maxf(1.0, (b - a).length_squared()), 0.0, 1.0)
		if p.distance_to(a.lerp(b, t)) < float(rd[6]) + 3.0:
			return true
	return false


func _vegetation() -> void:
	var step := 5.0
	var z := -HALF + 4.0
	var swamp_c := Vector2(450, 430)
	var lab_c := Vector2(0, -560)
	while z < HALF - 4.0:
		var x := -HALF + 4.0
		while x < HALF - 4.0:
			var p := Vector2(x + rng.randf_range(-2.2, 2.2), z + rng.randf_range(-2.2, 2.2))
			x += step
			var y := height(p.x, p.y)
			if y < 0.3 or _built(p):
				continue
			var s := surface(p.x, p.y)
			if s == SURF_FARM or s == 5 or s == 9:
				continue
			var dens := float(terrain.call("ForestDensity", p.x, p.y))
			var near_lab := p.distance_to(lab_c) < 140.0
			var in_swamp := p.distance_to(swamp_c) < 210.0
			var roll := rng.randf()
			if in_swamp:
				if roll < 0.12:
					_tree_spot(p, "dead" if rng.randf() < 0.5 else "palm")
				elif roll < 0.2:
					_tree_spot(p, "bush")
			elif dens > 0.5 and roll < dens * 0.75:
				_tree_spot(p, "dead" if near_lab and rng.randf() < 0.7 else ("pine" if y > 10.0 or rng.randf() < 0.55 else "oak"))
			elif roll < 0.03:
				_tree_spot(p, "oak" if rng.randf() < 0.6 else "pine")
			elif roll < 0.06:
				_tree_spot(p, "bush")
			elif roll < 0.075 or (s == 4 and roll < 0.2):
				_tree_spot(p, "rock")
		z += step
	var mats := {"pine": "foliage", "oak": "foliage", "palm": "foliage", "dead": "foliage", "bush": "foliage", "rock": "plain"}
	for kind: String in _veg.keys():
		var mesh := _tree_mesh(kind)
		# one multimesh per 256 m block, so far blocks are culled whole
		var groups: Dictionary = {}
		for xf: Transform3D in _veg[kind]:
			var gk := int(floor((xf.origin.x + HALF) / 256.0)) * 100 + int(floor((xf.origin.z + HALF) / 256.0))
			(groups.get_or_add(gk, []) as Array).append(xf)
		for gk: int in groups.keys():
			var list: Array = groups[gk]
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.use_colors = true
			mm.instance_count = list.size()
			mm.mesh = mesh
			for n in list.size():
				mm.set_instance_transform(n, list[n])
				var v := rng.randf_range(0.82, 1.12)
				mm.set_instance_color(n, Color(v, v * rng.randf_range(0.95, 1.05), v))
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			mmi.material_override = Mats.get_mat(mats[kind])
			mmi.visibility_range_end = 300.0
			add_child(mmi)


# ---------------------------------------------------------------- grass (streamed)
func _grass_setup() -> void:
	var k := MeshKit.new()
	for n in 5:
		var a := n / 5.0 * PI
		var dx := cos(a) * 0.08
		var dz := sin(a) * 0.08
		var ox := randf_range(-0.12, 0.12)
		var oz := randf_range(-0.12, 0.12)
		k.quad(Vector3(ox - dx, 0, oz - dz), Vector3(ox + dx, 0, oz + dz), Vector3(ox + dx * 0.3, 0.5, oz + dz * 0.3), Vector3(ox - dx * 0.3, 0.5, oz - dz * 0.3), Color("6a8a3a") if n % 2 else Color("7f9a44"))
	_grass_mesh = k.commit()
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode cull_disabled;
uniform float wind = 0.3;
varying vec3 col;
void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float sway = sin(TIME * 1.8 + wp.x * 0.35 + wp.z * 0.27) * wind * VERTEX.y;
	VERTEX.x += sway; VERTEX.z += sway * 0.6;
	col = COLOR.rgb * INSTANCE_CUSTOM.rgb;
}
void fragment() { ALBEDO = col; ROUGHNESS = 1.0; }
"""
	_grass_mat = ShaderMaterial.new()
	_grass_mat.shader = sh


## Grass sway follows the wind.
func set_wind(w: float) -> void:
	if _grass_mat:
		_grass_mat.set_shader_parameter("wind", 0.15 + w * 0.6)


func _make_grass(cx: int, cz: int) -> void:
	var dens := float(Settings.s.grass)
	if dens <= 0.01:
		return
	var n := int(1600 * dens)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = _grass_mesh
	var xs: Array[Transform3D] = []
	var cs: Array[Color] = []
	var r := RandomNumberGenerator.new()
	r.seed = ckey(cx, cz)
	for k in n:
		var x := -HALF + cx * CHUNK + r.randf() * CHUNK
		var z := -HALF + cz * CHUNK + r.randf() * CHUNK
		var s := surface(x, z)
		if s != SURF_GRASS and s != SURF_FOREST and s != SURF_FARM and s != 3:
			continue
		var y := height(x, z)
		if y < 0.2:
			continue
		var sc := r.randf_range(0.7, 1.4)
		xs.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU).scaled(Vector3(sc, sc * r.randf_range(0.8, 1.3), sc)), Vector3(x, y, z)))
		var c := Color(1, 1, 1)
		if s == SURF_FARM:
			c = Color(1.25, 1.1, 0.55)
		elif s == 3:
			c = Color(0.8, 0.85, 0.6)
		elif r.randf() < 0.02:
			c = Color(2.2, 0.8, 0.6)
		cs.append(c)
	mm.instance_count = xs.size()
	for k in xs.size():
		mm.set_instance_transform(k, xs[k])
		mm.set_instance_custom_data(k, cs[k])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = _grass_mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)
	_grass[ckey(cx, cz)] = mmi


# ---------------------------------------------------------------- streaming near the player
## Keeps collision, grass and navigation built within a few chunks of p; frees far ones.
func stream(p: Vector3) -> void:
	var c := chunk_of(p)
	var want: Dictionary = {}
	for dz in range(-2, 3):
		for dx in range(-2, 3):
			var cx := c.x + dx
			var cz := c.y + dz
			if cx < 0 or cz < 0 or cx >= CHUNKS or cz >= CHUNKS:
				continue
			var key := ckey(cx, cz)
			want[key] = true
			if not _coll.has(key):
				_make_collision(cx, cz)
			if absi(dx) <= 1 and absi(dz) <= 1 and not _grass.has(key):
				_make_grass(cx, cz)
			if not _nav.has(key) and not _nav_queue.has(key):
				_nav_queue.append(key)
	for key: int in _coll.keys():
		if not want.has(key):
			(_coll[key] as Node).queue_free()
			_coll.erase(key)
	for key: int in _grass.keys():
		var cx2 := int(key / 1000)
		var cz2 := key % 1000
		if absi(cx2 - c.x) > 2 or absi(cz2 - c.y) > 2:
			(_grass[key] as Node).queue_free()
			_grass.erase(key)
	_pump_nav()


## Rebuilds the grass at the current density setting.
func refresh_grass() -> void:
	for key: int in _grass.keys():
		(_grass[key] as Node).queue_free()
	_grass.clear()


func _make_collision(cx: int, cz: int) -> void:
	var body := StaticBody3D.new()
	body.collision_layer = 1
	var cs := CollisionShape3D.new()
	var hm := HeightMapShape3D.new()
	hm.map_width = 65
	hm.map_depth = 65
	hm.map_data = PackedFloat32Array(terrain.call("CollisionHeights", cx, cz))
	cs.shape = hm
	cs.position = Vector3(-HALF + cx * CHUNK + 32.0, 0, -HALF + cz * CHUNK + 32.0)
	body.add_child(cs)
	for t: Array in _trees.get(ckey(cx, cz), []):
		var tcs := CollisionShape3D.new()
		var cyl := CylinderShape3D.new()
		cyl.radius = t[1]
		cyl.height = 3.0
		tcs.shape = cyl
		tcs.position = (t[0] as Vector3) + Vector3(0, 1.5, 0)
		body.add_child(tcs)
	add_child(body)
	_coll[ckey(cx, cz)] = body


# ---------------------------------------------------------------- navigation
## Registers a solid box (world transform, size) as navigation source geometry.
func add_nav_box(xf: Transform3D, size: Vector3) -> void:
	var ext := (xf.basis.get_scale() * size).length() * 0.5
	var c0 := chunk_of(xf.origin - Vector3(ext, 0, ext))
	var c1 := chunk_of(xf.origin + Vector3(ext, 0, ext))
	for cx in range(c0.x, c1.x + 1):
		for cz in range(c0.y, c1.y + 1):
			(_nav_boxes.get_or_add(ckey(cx, cz), []) as Array).append([xf, size])


## Adds a pickup at a world position.
func add_pickup(id: String, pos: Vector3) -> void:
	var pk := Pickup.new()
	add_child(pk)
	pk.global_position = Vector3(pos.x, height(pos.x, pos.z) if pos.y < height(pos.x, pos.z) + 0.1 else pos.y, pos.z)
	pk.setup(id)


func _pump_nav() -> void:
	while _nav_busy < 2 and not _nav_queue.is_empty():
		var key: int = _nav_queue.pop_front()
		_bake_nav(int(key / 1000), key % 1000)


func _bake_nav(cx: int, cz: int) -> void:
	var key := ckey(cx, cz)
	var region := NavigationRegion3D.new()
	add_child(region)
	_nav[key] = region
	var nm := NavigationMesh.new()
	nm.agent_radius = 0.5
	nm.agent_height = 1.75
	nm.agent_max_climb = 0.25
	nm.agent_max_slope = 40.0
	nm.cell_size = 0.25
	nm.cell_height = 0.25
	nm.border_size = 0.5
	var x0 := -HALF + cx * CHUNK
	var z0 := -HALF + cz * CHUNK
	nm.filter_baking_aabb = AABB(Vector3(x0, -10, z0), Vector3(CHUNK, 120, CHUNK))
	var src := NavigationMeshSourceGeometryData3D.new()
	var faces := PackedVector3Array()
	var m := 4.0
	var step := 2.0
	var x := x0 - m
	while x < x0 + CHUNK + m:
		var z := z0 - m
		while z < z0 + CHUNK + m:
			var a := Vector3(x, height(x, z), z)
			var b := Vector3(x + step, height(x + step, z), z)
			var c := Vector3(x + step, height(x + step, z + step), z + step)
			var d := Vector3(x, height(x, z + step), z + step)
			if minf(minf(a.y, b.y), minf(c.y, d.y)) > -0.5:
				faces.append_array([a, b, c, a, c, d])
			z += step
		x += step
	src.add_faces(faces, Transform3D.IDENTITY)
	for bx: Array in _nav_boxes.get(key, []):
		src.add_faces(_box_faces(bx[1]), bx[0])
	_nav_busy += 1
	NavigationServer3D.bake_from_source_geometry_data_async(nm, src, func() -> void:
		_nav_busy -= 1
		if is_instance_valid(region):
			region.navigation_mesh = nm
		_pump_nav()
	)


static var _face_cache: Dictionary = {}


static func _box_faces(size: Vector3) -> PackedVector3Array:
	var k := "%.2f,%.2f,%.2f" % [size.x, size.y, size.z]
	if not _face_cache.has(k):
		var h := size * 0.5
		var c := [Vector3(-h.x, -h.y, -h.z), Vector3(h.x, -h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(-h.x, h.y, -h.z),
			Vector3(-h.x, -h.y, h.z), Vector3(h.x, -h.y, h.z), Vector3(h.x, h.y, h.z), Vector3(-h.x, h.y, h.z)]
		var f := PackedVector3Array()
		for q: Array in [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]]:
			f.append_array([c[q[0]], c[q[2]], c[q[1]], c[q[0]], c[q[3]], c[q[2]]])
		_face_cache[k] = f
	return _face_cache[k]


# ---------------------------------------------------------------- map
func _make_map() -> void:
	map_image = terrain.call("MapImage", 768)
	var px := func(x: float, z: float) -> Vector2i:
		return Vector2i(int((x + HALF) / (HALF * 2.0) * 768.0), int((z + HALF) / (HALF * 2.0) * 768.0))
	for rd: Array in roads:
		var a := Vector2(rd[0], rd[1])
		var b := Vector2(rd[3], rd[4])
		var n := int(a.distance_to(b) / 1.5)
		var col := Color("38393c") if int(rd[7]) == SURF_ASPHALT else Color("8a7050")
		for s in n + 1:
			var p := a.lerp(b, float(s) / maxf(1, n))
			var q: Vector2i = px.call(p.x, p.y)
			var r := 1 if float(rd[6]) > 4.0 else 0
			for oy in range(-r, r + 1):
				for ox in range(-r, r + 1):
					if q.x + ox >= 0 and q.y + oy >= 0 and q.x + ox < 768 and q.y + oy < 768:
						map_image.set_pixel(q.x + ox, q.y + oy, col)
	for b in buildings:
		var r: Rect2 = b.rect()
		var p0: Vector2i = px.call(r.position.x, r.position.y)
		var p1: Vector2i = px.call(r.end.x, r.end.y)
		var col: Color = {"hospital": Color("e8ecef"), "polis": Color("3d5a80"), "makmal": Color("40ff70"), "pasaraya": Color("2e7ab3"), "kedai": Color("2e7ab3"), "farmasi": Color("3aa35a"), "sekolah": Color("e0c98a"), "gudang": Color("8b949c")}.get(b.kind, Color("a8968a"))
		for yy in range(p0.y, maxi(p0.y + 1, p1.y)):
			for xx in range(p0.x, maxi(p0.x + 1, p1.x)):
				if xx >= 0 and yy >= 0 and xx < 768 and yy < 768:
					map_image.set_pixel(xx, yy, col)
