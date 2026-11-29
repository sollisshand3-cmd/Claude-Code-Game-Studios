class_name BuildingGen
extends RefCounted
## Generates buildings on a 1 m grid in local space (front wall at -Z), then places them.
## Walls sit on cell edges; a plan says which edges are walls, doors, windows or open gaps.
## Static geometry merges into a few meshes per building; walls merge into long collision boxes.

const WALL_H := 2.9
const CUT_H := 1.05
const T := 0.18

const HOUSE_COLS := [Color("d9c9a8"), Color("a8c0c9"), Color("c9a8a8"), Color("b5c9a0"), Color("e0d6c0"), Color("9fb2c4"), Color("d4b48c"), Color("c4b7d4")]
const ROOF_COLS := [Color("8a3c2c"), Color("4a4f57"), Color("2f4a3a"), Color("3a4a6a"), Color("6a3a2a"), Color("5a5a5a")]

const NAMES := {
	"rumah": "Rumah", "kedai": "Kedai Runcit", "farmasi": "Farmasi", "apartmen": "Apartmen", "hospital": "Hospital Daerah",
	"polis": "Balai Polis", "pasaraya": "Pasar Raya", "sekolah": "Sekolah", "gudang": "Gudang", "kios": "Kios Stesen Minyak",
	"makmal": "Makmal BioGen", "rumah_ladang": "Rumah Ladang", "bangsal": "Bangsal", "jelapang": "Jelapang",
}

var rng: RandomNumberGenerator
var world: Node  # world_gen.gd: add_nav_box(), add_pickup()

var _walls_lo := MeshKit.new()
var _walls_hi := MeshKit.new()
var _floor := MeshKit.new()
var _furn := MeshKit.new()
var _roof := MeshKit.new()
var _above := MeshKit.new()
var _boxes: Array = []  # [Transform3D local, Vector3 size]
var _b: Building
var _plan: Dictionary


func _init(r: RandomNumberGenerator, w_ctx: Node) -> void:
	rng = r
	world = w_ctx


func _pick(a: Array) -> Variant:
	return a[rng.randi() % a.size()]


## Builds a building of kind, w x d cells, `floors` storeys, centred at pos, turned by yaw
## (multiples of PI/2; the front faces local -Z), into parent. Returns the Building.
func make(kind: String, parent: Node3D, pos: Vector3, yaw: float, w: int, d: int, floors := 1, region := "pekan") -> Building:
	_walls_lo = MeshKit.new()
	_walls_hi = MeshKit.new()
	_floor = MeshKit.new()
	_furn = MeshKit.new()
	_roof = MeshKit.new()
	_above = MeshKit.new()
	_boxes = []
	_b = Building.new()
	_b.kind = kind
	_b.display_name = NAMES.get(kind, kind)
	_b.w = w
	_b.d = d
	_b.floors = floors
	_b.region = region
	_b.position = pos
	_b.rotation.y = yaw
	parent.add_child(_b)
	_plan = _make_plan(kind, w, d)
	var ext_col: Color = _plan.ext_col
	var in_col: Color = _plan.in_col
	# exterior edges
	for i in w:
		_edge("H", i, 0, ext_col, true)
		_edge("H", i, d, ext_col, true)
	for j in d:
		_edge("V", 0, j, ext_col, true)
		_edge("V", w, j, ext_col, true)
	for e: Array in _plan.inner:
		_edge(e[0], e[1], e[2], in_col, false)
	# floors of each room
	for r: Dictionary in _plan.rooms:
		var rr: Rect2 = r.rect
		var c: Color = r.get("floor", Color("9a7048"))
		_floor.boxp(Vector3(rr.size.x, 0.1, rr.size.y), Vector3(rr.position.x - w * 0.5 + rr.size.x * 0.5, 0.03, rr.position.y - d * 0.5 + rr.size.y * 0.5), c)
		_furnish(r)
	_boxes.append([Transform3D(Basis(), Vector3(0, -0.2, 0)), Vector3(w, 0.5, d)])
	_make_roof(kind, w, d, floors)
	_commit()
	if kind != "bangsal" and kind != "jelapang":
		var l := OmniLight3D.new()
		l.position = Vector3(0, WALL_H - 0.4, 0)
		l.omni_range = maxf(w, d) * 0.8
		l.light_energy = 1.4
		l.light_color = Color(1.0, 0.82, 0.6) if kind != "makmal" else Color(0.5, 1.0, 0.6)
		l.shadow_enabled = false
		l.distance_fade_enabled = true
		l.distance_fade_begin = 70.0
		l.visible = false
		_b.add_child(l)
		_b.interior_light = l
	return _b


# ---------------------------------------------------------------- plans
func _make_plan(kind: String, w: int, d: int) -> Dictionary:
	var p := {"open": {}, "inner": [], "rooms": [], "ext_col": _pick(HOUSE_COLS), "in_col": Color("efe8d8")}
	var open: Dictionary = p.open
	match kind:
		"rumah", "rumah_ladang":
			var px := int(max(4, floor(w * 0.55)))
			var pz := int(floor(d / 2.0))
			_room(p, 0, 0, px, pz, "tamu", Color("9a7048"))
			_room(p, 0, pz, px, d - pz, "dapur", Color("c9c5b8"))
			_room(p, px, 0, w - px, pz, "tidur", Color("8a6a4a"))
			_room(p, px, pz, w - px, d - pz, "mandi" if w - px < 4 else "tidur", Color("b8c4c8"))
			for j in d:
				if j == pz - 1:
					p.inner.append(["V", px, j, "door"])
				else:
					p.inner.append(["V", px, j, "wall"])
			for i in w:
				var t := "wall"
				if i == 1 or i == px + 1:
					t = "door" if i == px + 1 else "gap"
				p.inner.append(["H", i, pz, t])
			open["H,%d,0" % int(px / 2)] = "door"
			open["H,1,%d" % d] = "door"
			for i in range(1, w - 1):
				if i != int(px / 2) and i % 2 == 1:
					open["H,%d,0" % i] = "window"
			open["H,%d,%d" % [w - 2, d]] = "window"
			for j in range(1, d - 1, 2):
				open["V,0,%d" % j] = "window"
				open["V,%d,%d" % [w, j]] = "window"
			if kind == "rumah_ladang":
				p.ext_col = Color("e8e2d4")
		"bangsal":
			p.ext_col = Color("8a6a48")
			_room(p, 0, 0, w, d, "bangsal", Color("6a5a48"))
			open["H,%d,0" % int(w / 2)] = "door"
		"jelapang":
			p.ext_col = Color("9a2e22")
			_room(p, 0, 0, w, d, "jelapang", Color("7a6a48"))
			for i in range(int(w / 2) - 2, int(w / 2) + 2):
				open["H,%d,0" % i] = "gap"
		_:
			# large buildings: a front hall and a row of back rooms
			var back := 5 if d >= 12 else 4
			var hall_t: String = {"kedai": "jualan", "farmasi": "farmasi", "pasaraya": "pasaraya", "gudang": "gudang", "hospital": "wad", "polis": "pejabat",
				"sekolah": "kelas", "makmal": "makmal", "apartmen": "lobi", "kios": "jualan"}.get(kind, "dewan")
			var floor_c := Color("c9c5b8") if kind != "gudang" else Color("8a8a84")
			p.ext_col = {"polis": Color("3d5a80"), "hospital": Color("e8ecef"), "makmal": Color("d6dcd8"), "gudang": Color("8b949c"),
				"sekolah": Color("e0c98a"), "pasaraya": Color("d9d9d9"), "apartmen": _pick([Color("c9b8a0"), Color("a8b4bc"), Color("d4c4a8"), Color("b8a898")])}.get(kind, _pick(HOUSE_COLS))
			if d <= 6:
				_room(p, 0, 0, w, d, hall_t, floor_c)
			else:
				_room(p, 0, 0, w, d - back, hall_t, floor_c)
				var rw := 5
				var x := 0
				var n := 0
				while x < w:
					var ww := mini(rw, w - x)
					var rt := "stor"
					if kind == "hospital":
						rt = "bilik_rawatan"
					elif kind == "sekolah":
						rt = "kelas"
					elif kind == "makmal":
						rt = "makmal2"
					elif kind == "polis":
						rt = "loker"
					_room(p, x, d - back, ww, back, rt, floor_c)
					for i in range(x, x + ww):
						p.inner.append(["H", i, d - back, "gap" if i == x + 1 else "wall"])
					if x > 0:
						for j in range(d - back, d):
							p.inner.append(["V", x, j, "wall"])
					x += ww
					n += 1
			var mid := int(w / 2)
			open["H,%d,0" % mid] = "door"
			if w >= 14:
				open["H,%d,0" % (mid - 1)] = "door"
			open["H,1,%d" % d] = "door"
			var glass_front := kind in ["kedai", "farmasi", "pasaraya", "kios"]
			for i in range(0, w):
				if open.has("H,%d,0" % i):
					continue
				if glass_front or i % 2 == 1:
					open["H,%d,0" % i] = "window"
				if i % 3 == 1 and i > 2 and i < w - 2 and kind != "gudang":
					open["H,%d,%d" % [i, d]] = "window"
			if kind != "gudang":
				for j in range(1, d - 1, 2):
					open["V,0,%d" % j] = "window"
					open["V,%d,%d" % [w, j]] = "window"
	return p


func _room(p: Dictionary, x: int, z: int, rw: int, rd: int, t: String, floor_c: Color) -> void:
	p.rooms.append({"rect": Rect2(x, z, rw, rd), "type": t, "floor": floor_c})


# ---------------------------------------------------------------- walls
func _edge(dir: String, i: int, j: int, col: Color, exterior: bool) -> void:
	var w := _b.w
	var d := _b.d
	var key := "%s,%d,%d" % [dir, i, j]
	var t: String = _plan.open.get(key, "wall") if exterior else "wall"
	if not exterior:
		for e: Array in _plan.inner:
			if e[0] == dir and e[1] == i and e[2] == j:
				t = e[3]
	if t == "gap":
		return
	var c: Vector3
	var along: Vector3
	if dir == "H":
		c = Vector3(i - w * 0.5 + 0.5, 0, j - d * 0.5)
		along = Vector3.RIGHT
	else:
		c = Vector3(i - w * 0.5, 0, j - d * 0.5 + 0.5)
		along = Vector3.BACK
	var size_along := 1.0 + (T if exterior else 0.0)
	var sz := func(h: float) -> Vector3:
		return Vector3(size_along, h, T) if dir == "H" else Vector3(T, h, size_along)
	match t:
		"wall":
			_wall_piece(c, 0.0, WALL_H, sz, col)
			_boxes.append([Transform3D(Basis(), c + Vector3(0, WALL_H * 0.5, 0)), sz.call(WALL_H)])
		"door":
			_wall_piece(c, 2.15, WALL_H, sz, col)
			var door := Door.new()
			var dc: Color = Color("6b4428") if exterior else Color("c8b090")
			if _b.kind in ["hospital", "polis", "pasaraya", "kedai", "farmasi", "sekolah", "makmal", "apartmen", "kios"] and exterior:
				dc = Color("4a5a64")
			door.position = c - along * 0.5
			door.rotation.y = 0.0 if dir == "H" else -PI * 0.5
			_b.add_child(door)
			door.setup(1.0, 2.12, dc)
			door.building = _b
			_b.doors.append(door)
			if _b.kind == "makmal" and exterior:
				door.set_open(true)
		"window":
			_wall_piece(c, 0.0, 0.9, sz, col)
			_wall_piece(c, 2.05, WALL_H, sz, col)
			var trim := Color("f2f2f2")
			var fs: Vector3 = sz.call(0.08)
			_walls_lo.boxp(fs + Vector3(0, 0, 0.06) if dir == "H" else fs + Vector3(0.06, 0, 0), c + Vector3(0, 0.92, 0), trim)
			_walls_hi.boxp(fs, c + Vector3(0, 2.02, 0), trim)
			_boxes.append([Transform3D(Basis(), c + Vector3(0, 0.45, 0)), sz.call(0.9)])
			_boxes.append([Transform3D(Basis(), c + Vector3(0, (2.05 + WALL_H) * 0.5, 0)), sz.call(WALL_H - 2.05)])
			var wnd := WindowEnt.new()
			wnd.position = c
			var yaw := 0.0
			if exterior:
				if dir == "H":
					yaw = PI if j == 0 else 0.0
				else:
					yaw = -PI * 0.5 if i == 0 else PI * 0.5
			wnd.rotation.y = yaw
			_b.add_child(wnd)
			wnd.setup(1.0)
			wnd.building = _b
			_b.windows.append(wnd)
			if _b.kind == "makmal" and rng.randf() < 0.4:
				wnd.break_glass()


func _wall_piece(c: Vector3, y0: float, y1: float, sz: Callable, col: Color) -> void:
	# split at the cut height so the upper part can be hidden
	if y0 < CUT_H:
		var top := minf(y1, CUT_H)
		_walls_lo.boxp(sz.call(top - y0), c + Vector3(0, (y0 + top) * 0.5, 0), col)
	if y1 > CUT_H:
		var bot := maxf(y0, CUT_H)
		_walls_hi.boxp(sz.call(y1 - bot), c + Vector3(0, (bot + y1) * 0.5, 0), col)


# ---------------------------------------------------------------- roof and upper floors
func _make_roof(kind: String, w: int, d: int, floors: int) -> void:
	var top := WALL_H
	if floors > 1:
		var fh := 3.2
		var col: Color = _plan.ext_col
		var hgt := fh * (floors - 1)
		_above.boxp(Vector3(w + 0.2, hgt, d + 0.2), Vector3(0, WALL_H + hgt * 0.5, 0), col)
		_boxes.append([Transform3D(Basis(), Vector3(0, WALL_H + hgt * 0.5, 0)), Vector3(w + 0.2, hgt, d + 0.2)])
		# floor bands and window rows on every side
		var lit := MeshKit.new()
		var dark := MeshKit.new()
		for f in range(1, floors):
			var y := WALL_H + (f - 1) * fh
			_above.boxp(Vector3(w + 0.35, 0.18, d + 0.35), Vector3(0, y + 0.05, 0), col.darkened(0.2))
			for side in 4:
				var n := w if side < 2 else d
				for k in range(1, n - 1, 2):
					var pos: Vector3
					var size: Vector3
					if side == 0:
						pos = Vector3(k - w * 0.5 + 0.5, y + 1.5, -d * 0.5 - 0.11); size = Vector3(1.0, 1.2, 0.05)
					elif side == 1:
						pos = Vector3(k - w * 0.5 + 0.5, y + 1.5, d * 0.5 + 0.11); size = Vector3(1.0, 1.2, 0.05)
					elif side == 2:
						pos = Vector3(-w * 0.5 - 0.11, y + 1.5, k - d * 0.5 + 0.5); size = Vector3(0.05, 1.2, 1.0)
					else:
						pos = Vector3(w * 0.5 + 0.11, y + 1.5, k - d * 0.5 + 0.5); size = Vector3(0.05, 1.2, 1.0)
					if rng.randf() < 0.35:
						lit.boxp(size, pos, Color.WHITE)
					else:
						dark.boxp(size, pos, Color("1f2a33"))
		top = WALL_H + hgt
		var dm := dark.commit()
		if dm:
			_above.mesh(dm, Transform3D.IDENTITY, Color("1f2a33"))
		var lm := lit.commit()
		if lm:
			var mi := MeshInstance3D.new()
			mi.mesh = lm
			mi.material_override = Mats.get_mat("glass_lit")
			mi.set_meta("lit_windows", true)
			mi.visible = false
			_b.above = Node3D.new()
			_b.add_child(_b.above)
			_b.above.add_child(mi)
	var flat := kind not in ["rumah", "rumah_ladang", "bangsal", "jelapang"]
	if flat:
		_roof.boxp(Vector3(w + 0.3, 0.3, d + 0.3), Vector3(0, top + 0.15, 0), Color("6a6a6a"))
		for s in [-1, 1]:
			_roof.boxp(Vector3(w + 0.3, 0.6, 0.2), Vector3(0, top + 0.5, s * (d * 0.5 + 0.05)), Color("8a8a8a"))
			_roof.boxp(Vector3(0.2, 0.6, d + 0.3), Vector3(s * (w * 0.5 + 0.05), top + 0.5, 0), Color("8a8a8a"))
		if w > 10:
			_roof.boxp(Vector3(2, 1.2, 1.6), Vector3(-w * 0.25, top + 0.9, -d * 0.2), Color("9a9a9a"))
			_roof.boxp(Vector3(1.4, 0.8, 1.4), Vector3(w * 0.25, top + 0.7, d * 0.2), Color("7a7a7a"))
		if kind == "hospital":
			_roof.boxp(Vector3(4, 0.1, 1.2), Vector3(0, top + 0.35, 0), Color("c23a2e"))
			_roof.boxp(Vector3(1.2, 0.1, 4), Vector3(0, top + 0.35, 0), Color("c23a2e"))
		_boxes.append([Transform3D(Basis(), Vector3(0, top + 0.15, 0)), Vector3(w + 0.3, 0.3, d + 0.3)])
	else:
		var col: Color = _pick(ROOF_COLS) if kind != "jelapang" else Color("5a5a5a")
		var o := 0.45
		var rise := minf(2.2, minf(w, d) * 0.5 * 0.6)
		var along_x := w >= d
		var x0 := -w * 0.5 - o
		var x1 := w * 0.5 + o
		var z0 := -d * 0.5 - o
		var z1 := d * 0.5 + o
		var y := top
		if along_x:
			var zm := 0.0
			_roof.quad(Vector3(x0, y, z0), Vector3(x0, y + rise, zm), Vector3(x1, y + rise, zm), Vector3(x1, y, z0), col)
			_roof.quad(Vector3(x1, y, z1), Vector3(x1, y + rise, zm), Vector3(x0, y + rise, zm), Vector3(x0, y, z1), col.darkened(0.15))
			_roof.tri(Vector3(-w * 0.5, y, -d * 0.5), Vector3(-w * 0.5, y + rise - 0.05, 0), Vector3(-w * 0.5, y, d * 0.5), _plan.ext_col)
			_roof.tri(Vector3(w * 0.5, y, d * 0.5), Vector3(w * 0.5, y + rise - 0.05, 0), Vector3(w * 0.5, y, -d * 0.5), _plan.ext_col)
		else:
			var xm := 0.0
			_roof.quad(Vector3(x0, y, z1), Vector3(xm, y + rise, z1), Vector3(xm, y + rise, z0), Vector3(x0, y, z0), col)
			_roof.quad(Vector3(x1, y, z0), Vector3(xm, y + rise, z0), Vector3(xm, y + rise, z1), Vector3(x1, y, z1), col.darkened(0.15))
			_roof.tri(Vector3(w * 0.5, y, -d * 0.5), Vector3(0, y + rise - 0.05, -d * 0.5), Vector3(-w * 0.5, y, -d * 0.5), _plan.ext_col)
			_roof.tri(Vector3(-w * 0.5, y, d * 0.5), Vector3(0, y + rise - 0.05, d * 0.5), Vector3(w * 0.5, y, d * 0.5), _plan.ext_col)
		if kind != "jelapang" and rng.randf() < 0.6:
			_roof.boxp(Vector3(0.6, 1.6, 0.6), Vector3(w * 0.3, y + rise * 0.6 + 0.3, -d * 0.15), Color("8a5a4a"))
		_boxes.append([Transform3D(Basis(), Vector3(0, top + 0.1, 0)), Vector3(w, 0.2, d)])


# ---------------------------------------------------------------- furniture
func _furnish(r: Dictionary) -> void:
	var rr: Rect2 = r.rect
	var w := _b.w
	var d := _b.d
	var ox := -w * 0.5
	var oz := -d * 0.5
	var t: String = r.type
	var x0 := rr.position.x
	var z0 := rr.position.y
	var x1 := rr.end.x
	var z1 := rr.end.y
	match t:
		"tamu":
			_place(x0 + 1.4, z0 + 0.6, Vector3(1.8, 0.8, 0.8), Color("6a4a5a"), true)
			_place(x0 + 1.4, z1 - 0.5, Vector3(1.0, 0.5, 0.45), Color("4a3a2a"), true)
			_place(x0 + 1.4, z1 - 0.5 + 0.0, Vector3(0.8, 0.5, 0.06), Color("111111"), false)
			_place(x1 - 0.5, z0 + 0.5, Vector3(0.8, 1.7, 0.35), Color("7a5a3a"), true)
		"dapur":
			for k in range(int(x0) + 1, int(x1) - 1):
				_place(k + 0.5, z1 - 0.4, Vector3(0.95, 0.9, 0.6), Color("c9b48a"), true)
			_place(x1 - 0.6, z0 + 0.5, Vector3(0.8, 1.8, 0.7), Color("e8ecef"), true)
			_place((x0 + x1) * 0.5, (z0 + z1) * 0.5, Vector3(1.2, 0.75, 0.8), Color("8a5a32"), true)
		"tidur":
			_place(x0 + 1.1, (z0 + z1) * 0.5, Vector3(1.4, 0.55, 2.0), Color("e8e2d4"), true)
			_place(x1 - 0.5, z0 + 0.4, Vector3(0.9, 1.9, 0.6), Color("7a5236"), true)
		"mandi":
			_place(x0 + 0.5, z0 + 0.5, Vector3(0.45, 0.45, 0.6), Color("f2f2f2"), true)
			_place(x1 - 0.8, z1 - 0.5, Vector3(1.5, 0.55, 0.75), Color("f2f2f2"), true)
		"bangsal":
			_place(x0 + 0.4, z1 - 0.4, Vector3(0.7, 1.8, 0.45), Color("6a6a6a"), true)
			world.add_pickup(_pick(["kayu_besbol", "paip", "kapak"]), _b.to_global(Vector3(ox + x1 - 0.6, 0.2, oz + z0 + 0.8)))
			world.add_pickup("papan", _b.to_global(Vector3(ox + x0 + 0.8, 0.2, oz + z0 + 0.8)))
		"jelapang":
			for k in 5:
				_place(x0 + 1.2 + k * 1.4, z1 - 1.2, Vector3(1.1, 0.9, 1.1), Color("d8b860"), true)
		"jualan", "farmasi", "pasaraya":
			var zz := z0 + 2.5
			while zz < z1 - 1.5:
				for k in range(int(x0) + 2, int(x1) - 2):
					if (k - int(x0)) % 5 != 4:
						_place(k + 0.5, zz, Vector3(0.95, 1.5, 0.8), Color("d8d8d8"), true)
				zz += 3.0
			_place(x0 + 1.0, z0 + 1.5, Vector3(0.9, 1.0, 2.0), Color("8a6a48"), true)
		"gudang", "stor":
			var zz2 := z0 + 1.0
			while zz2 < z1 - 0.8:
				_place((x0 + x1) * 0.5, zz2, Vector3(maxf(1.0, rr.size.x - 3.0), 2.2 if t == "gudang" else 1.6, 0.8), Color("6a6a6a"), true)
				zz2 += 3.0 if t == "gudang" else 2.5
		"wad", "bilik_rawatan":
			var xx := x0 + 1.0
			while xx < x1 - 1.0:
				_place(xx, z0 + 1.2, Vector3(0.9, 0.6, 2.0), Color("e8ecef"), true)
				xx += 2.2
		"kelas":
			for a in range(1, int(rr.size.x) - 1, 2):
				for b in range(1, int(rr.size.y) - 1, 2):
					_place(x0 + a + 0.5, z0 + b + 0.5, Vector3(0.8, 0.7, 0.6), Color("a07a4a"), true)
		"pejabat", "loker", "lobi":
			for a in range(2, int(rr.size.x) - 1, 4):
				_place(x0 + a, z0 + 2.0, Vector3(1.4, 0.75, 0.8), Color("7a6a5a"), true)
		"makmal", "makmal2":
			for a in range(1, int(rr.size.x) - 1, 3):
				_place(x0 + a + 0.5, z1 - 0.6, Vector3(0.8, 1.9, 0.8), Color("2a6a3a"), true)
				_place(x0 + a + 0.5, (z0 + z1) * 0.5, Vector3(1.6, 0.9, 0.8), Color("d8dcdc"), true)


func _place(lx: float, lz: float, size: Vector3, col: Color, solid: bool) -> void:
	var p := Vector3(-_b.w * 0.5 + lx, size.y * 0.5 + 0.08, -_b.d * 0.5 + lz)
	_furn.boxp(size, p, col)
	if solid:
		_boxes.append([Transform3D(Basis(), p), size])


# ---------------------------------------------------------------- output
func _commit() -> void:
	var lo := _walls_lo.commit()
	if lo:
		var mi := MeshInstance3D.new()
		mi.mesh = lo
		mi.material_override = Mats.get_mat("wall")
		_b.add_child(mi)
	_b.upper = Node3D.new()
	_b.add_child(_b.upper)
	var hi := _walls_hi.commit()
	if hi:
		var mi2 := MeshInstance3D.new()
		mi2.mesh = hi
		mi2.material_override = Mats.get_mat("wall")
		_b.upper.add_child(mi2)
	for pair in [[_floor, "floor"], [_furn, "wall"]]:
		var m: ArrayMesh = (pair[0] as MeshKit).commit()
		if m:
			var mi3 := MeshInstance3D.new()
			mi3.mesh = m
			mi3.material_override = Mats.get_mat(pair[1])
			_b.add_child(mi3)
	_b.roof = Node3D.new()
	_b.add_child(_b.roof)
	var rm := _roof.commit()
	if rm:
		var mi4 := MeshInstance3D.new()
		mi4.mesh = rm
		mi4.material_override = Mats.get_mat("roof")
		_b.roof.add_child(mi4)
	if _b.above == null:
		_b.above = Node3D.new()
		_b.add_child(_b.above)
	var am := _above.commit()
	if am:
		var mi5 := MeshInstance3D.new()
		mi5.mesh = am
		mi5.material_override = Mats.get_mat("wall")
		_b.above.add_child(mi5)
	# collision: one static body, one box per piece; nav source gets the same boxes
	var body := StaticBody3D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	_b.add_child(body)
	for bx: Array in _merge_boxes(_boxes):
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = bx[1]
		cs.shape = bs
		cs.transform = bx[0]
		body.add_child(cs)
		# roofs and upper floors stay out of the navmesh: nobody walks up there
		if (bx[0] as Transform3D).origin.y < WALL_H - 0.1:
			world.add_nav_box(_b.transform * (bx[0] as Transform3D), bx[1])


## Joins wall boxes that touch end to end along the same line into one longer box.
func _merge_boxes(list: Array) -> Array:
	var out: Array = []
	var walls: Dictionary = {}
	for bx: Array in list:
		var xf: Transform3D = bx[0]
		var s: Vector3 = bx[1]
		var o := xf.origin
		if s.y >= 0.8 and (s.z <= T + 0.01 or s.x <= T + 0.01):
			var along_x := s.z <= T + 0.01 and s.x > s.z
			var key := "%s|%.2f|%.2f|%.2f" % ["x" if along_x else "z", o.z if along_x else o.x, o.y, s.y]
			(walls.get_or_add(key, []) as Array).append([o.x if along_x else o.z, s.x if along_x else s.z, bx])
		else:
			out.append(bx)
	for key: String in walls.keys():
		var segs: Array = walls[key]
		segs.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]))
		var cur: Array = []
		for sg: Array in segs:
			var a0: float = float(sg[0]) - float(sg[1]) * 0.5
			var a1: float = float(sg[0]) + float(sg[1]) * 0.5
			if cur.is_empty():
				cur = [a0, a1, sg[2]]
			elif a0 <= float(cur[1]) + 0.02:
				cur[1] = maxf(float(cur[1]), a1)
			else:
				out.append(_seg_box(key, cur))
				cur = [a0, a1, sg[2]]
		if not cur.is_empty():
			out.append(_seg_box(key, cur))
	return out


func _seg_box(key: String, cur: Array) -> Array:
	var ref: Array = cur[2]
	var xf: Transform3D = ref[0]
	var s: Vector3 = ref[1]
	var mid := (float(cur[0]) + float(cur[1])) * 0.5
	var len_v := float(cur[1]) - float(cur[0])
	var o := xf.origin
	if key.begins_with("x"):
		return [Transform3D(Basis(), Vector3(mid, o.y, o.z)), Vector3(len_v, s.y, s.z)]
	return [Transform3D(Basis(), Vector3(o.x, o.y, mid)), Vector3(s.x, s.y, len_v)]
