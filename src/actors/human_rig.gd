class_name HumanRig
extends Node3D
## A jointed low-poly figure built from boxes on pivot nodes, animated in code, and turned
## into a physics ragdoll on death. Kinds: player, npc, walker, runner.

const SKINS := [Color("e0b08a"), Color("c68c5e"), Color("9a6640"), Color("7a4c2c"), Color("f0c8a0")]
const SHIRTS := [Color("3a5a8a"), Color("b33a2e"), Color("4a7a4a"), Color("d9c9a8"), Color("5a4a6a"), Color("e8e8e8"), Color("2b2b2b"), Color("c98a2a"), Color("8a3a6a"), Color("2e7a8a")]
const PANTS := [Color("2a3a5a"), Color("3a3a3a"), Color("5a4a3a"), Color("6a6a5a"), Color("1f2a3a")]
const HAIRS := [Color("1a1410"), Color("3a2a1a"), Color("5a3a1a"), Color("9a9a9a"), Color("c9a26a")]

static var _mesh_cache: Dictionary = {}
static var _mat_cache: Dictionary = {}

var kind := "walker"
var look: Dictionary = {}
## Pivots by name: hips, torso, neck, head, arm_l, arm_r, elbow_l, elbow_r, hand_r, leg_l, leg_r, knee_l, knee_r
var p: Dictionary = {}
## Part meshes and their sizes for the ragdoll: name -> [MeshInstance3D, Vector3 size]
var parts: Dictionary = {}
var phase := 0.0
var missing: Dictionary = {}
var eyes: Array[MeshInstance3D] = []


static func random_look(r: RandomNumberGenerator) -> Dictionary:
	return {"skin": SKINS[r.randi() % SKINS.size()], "shirt": SHIRTS[r.randi() % SHIRTS.size()], "pants": PANTS[r.randi() % PANTS.size()],
		"hair": HAIRS[r.randi() % HAIRS.size()], "female": r.randf() < 0.5, "sleeves": r.randf() < 0.4}


static func box_mesh(s: Vector3) -> BoxMesh:
	var k := "%.3f,%.3f,%.3f" % [s.x, s.y, s.z]
	if not _mesh_cache.has(k):
		var b := BoxMesh.new()
		b.size = s
		_mesh_cache[k] = b
	return _mesh_cache[k]


static func mat(c: Color, emission := Color.BLACK, energy := 0.0) -> StandardMaterial3D:
	var k := c.to_html() + emission.to_html() + str(energy)
	if not _mat_cache.has(k):
		var m := StandardMaterial3D.new()
		m.albedo_color = c
		m.roughness = 0.85
		if energy > 0.0:
			m.emission_enabled = true
			m.emission = emission
			m.emission_energy_multiplier = energy
		_mat_cache[k] = m
	return _mat_cache[k]


func _piv(parent: Node3D, pos: Vector3) -> Node3D:
	var n := Node3D.new()
	n.position = pos
	parent.add_child(n)
	return n


func _part(parent: Node3D, size: Vector3, pos: Vector3, c: Color, name_id := "", m: Material = null) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = box_mesh(size)
	mi.material_override = m if m else mat(c)
	mi.position = pos
	mi.layers = 2  # blood decals paint the ground, not people
	parent.add_child(mi)
	if name_id != "":
		parts[name_id] = [mi, size]
	return mi


## Builds the figure. lk: a look from random_look(); level brightens a zombie's eyes.
func build(k: String, lk: Dictionary, level := 1) -> void:
	kind = k
	look = lk
	var z := k == "walker" or k == "runner"
	var skin: Color = Color("8a9a80") if z else lk.skin
	var thin := 0.82 if k == "runner" else 1.0
	p.hips = _piv(self, Vector3(0, 0.95, 0))
	_part(p.hips, Vector3(0.42 * thin, 0.22, 0.25), Vector3.ZERO, lk.pants, "hips")
	p.torso = _piv(p.hips, Vector3(0, 0.08, 0))
	var tw := 0.46 * thin
	var th := 0.58
	_part(p.torso, Vector3(tw, th, 0.26), Vector3(0, th * 0.5, 0), lk.shirt, "torso")
	if z:
		_part(p.torso, Vector3(tw * 0.5, 0.22, 0.02), Vector3(tw * 0.18, 0.2, 0.135), Color("5a1010"))
		_part(p.torso, Vector3(tw * 0.35, 0.18, 0.02), Vector3(-tw * 0.2, 0.42, 0.136), skin)
		_part(p.torso, Vector3(0.02, 0.3, 0.16), Vector3(tw * 0.5 + 0.005, 0.3, 0), Color("4a0a0a"))
	if k == "player":
		_part(p.torso, Vector3(tw + 0.02, 0.1, 0.28), Vector3(0, th - 0.05, 0), Color("2a2a2a"))
	p.neck = _piv(p.torso, Vector3(0, th, 0))
	p.head = _piv(p.neck, Vector3(0, 0.04, 0))
	var hs := 0.28
	_part(p.head, Vector3(hs, hs * 1.05, hs), Vector3(0, hs * 0.5, 0), skin, "head")
	if not z or k == "walker":
		_part(p.head, Vector3(hs + 0.02, 0.1, hs + 0.02), Vector3(0, hs - 0.02, -0.01), lk.hair)
	if lk.get("female", false) and not z:
		_part(p.head, Vector3(hs * 0.9, hs * 0.8, 0.08), Vector3(0, hs * 0.5, -hs * 0.5 - 0.02), lk.hair)
	var eye_c := Color("ff3010") if k == "runner" else Color("c8ff40")
	for s in [-1.0, 1.0]:
		if z:
			eyes.append(_part(p.head, Vector3(0.06, 0.035, 0.02), Vector3(s * 0.065, hs * 0.58, hs * 0.5 + 0.005), Color.BLACK, "", mat(Color("111111"), eye_c, 0.6 + level * 0.5)))
		else:
			_part(p.head, Vector3(0.04, 0.04, 0.02), Vector3(s * 0.065, hs * 0.58, hs * 0.5 + 0.005), Color("1a1a1a"))
	if z:
		_part(p.head, Vector3(0.12, 0.05, 0.02), Vector3(0, hs * 0.25, hs * 0.5 + 0.006), Color("3a1a1a"))
	var aw := 0.13 * thin
	var al := 0.62
	for side in ["l", "r"]:
		var s := -1.0 if side == "l" else 1.0
		var sh := _piv(p.torso, Vector3(s * (tw * 0.5 + aw * 0.5), th - 0.06, 0))
		_part(sh, Vector3(aw, al * 0.5, aw), Vector3(0, -al * 0.25, 0), skin if k == "runner" else lk.shirt, "uarm_" + side)
		var el := _piv(sh, Vector3(0, -al * 0.5, 0))
		_part(el, Vector3(aw * 0.92, al * 0.45, aw * 0.92), Vector3(0, -al * 0.22, 0), skin if z else (lk.shirt if lk.get("sleeves", false) else skin), "farm_" + side)
		var hand := _piv(el, Vector3(0, -al * 0.47, 0))
		_part(hand, Vector3(aw * 0.95, 0.1, aw * 0.95), Vector3(0, -0.03, 0), skin)
		p["arm_" + side] = sh
		p["elbow_" + side] = el
		p["hand_" + side] = hand
	var lw := 0.17 * thin
	var ll := 0.88
	for side in ["l", "r"]:
		var s := -1.0 if side == "l" else 1.0
		var hp := _piv(p.hips, Vector3(s * 0.11 * thin, -0.05, 0))
		_part(hp, Vector3(lw, ll * 0.5, lw), Vector3(0, -ll * 0.25, 0), lk.pants, "thigh_" + side)
		var kn := _piv(hp, Vector3(0, -ll * 0.5, 0))
		_part(kn, Vector3(lw * 0.9, ll * 0.45, lw * 0.9), Vector3(0, -ll * 0.22, 0), lk.pants, "shin_" + side)
		_part(kn, Vector3(lw * 0.95, 0.09, lw * 1.5), Vector3(0, -ll * 0.46, 0.04), Color("2a2420") if z else Color("2a2a2a"))
		p["leg_" + side] = hp
		p["knee_" + side] = kn


## Sets eye glow for a zombie's virus level (1..5).
func set_level(level: int) -> void:
	var eye_c := Color("ff3010") if kind == "runner" else Color("c8ff40")
	for e in eyes:
		e.material_override = mat(Color("111111"), eye_c, 0.6 + level * 0.5)


## Animates one frame. st keys: speed (m/s), mode (idle, walk, run, sneak, attack, shove, bash,
## feed, down, climb, panic), atk (0..1), limp (0..1), hurt (0..1).
func animate(delta: float, st: Dictionary) -> void:
	var sp: float = st.get("speed", 0.0)
	var mode: String = st.get("mode", "walk")
	phase += delta * (sp * 3.6 + (1.2 if sp > 0.05 else 0.0))
	var s := sin(phase)
	var c := cos(phase)
	var z := kind == "walker" or kind == "runner"
	var amp := minf(1.0, sp / 2.5) * (1.0 if sp > 3.2 else 0.65)
	if mode == "sneak":
		amp *= 0.6
	var limp: float = st.get("limp", 0.0)
	p.leg_l.rotation.x = s * amp * (1.0 - limp * 0.6)
	p.leg_r.rotation.x = -s * amp
	p.knee_l.rotation.x = maxf(0.0, -c) * amp * 0.9
	p.knee_r.rotation.x = maxf(0.0, c) * amp * 0.9
	p.hips.position.y = 0.95 + absf(c) * 0.04 * amp - (0.2 if mode == "sneak" else 0.0)
	var lean := 0.0
	if kind == "walker":
		lean = 0.35 + sin(phase * 0.5) * 0.05
	elif kind == "runner":
		lean = 0.45 + (0.15 if sp > 2.0 else 0.0)
	elif mode == "run":
		lean = 0.18
	elif mode == "sneak":
		lean = 0.35
	p.torso.rotation.x = lean
	p.torso.rotation.y = sin(phase * 0.5) * 0.12 if kind == "walker" else 0.0
	p.head.rotation.z = sin(phase * 0.33) * 0.25 if kind == "walker" else 0.0
	p.head.rotation.x = -lean * 0.6 if z else 0.0
	var a: float = clampf(st.get("atk", 0.0), 0.0, 1.0)
	if z:
		var reach := 0.6 if kind == "runner" else 1.25
		var ra := -reach - lean + sin(phase * 0.7) * 0.12
		var la := -reach - lean + sin(phase * 0.7 + 1.0) * 0.12
		if kind == "runner":
			ra = -s * 1.1 * amp - 0.4
			la = s * 1.1 * amp - 0.4
		if mode == "attack" or mode == "bash":
			var k := sin(a * PI)
			ra = -1.6 - lean - k * 0.4
			la = ra
			p.torso.rotation.x = lean + k * 0.3
		if mode == "feed":
			ra = -0.6
			la = -0.6
			p.torso.rotation.x = 1.0
		p.arm_r.rotation.x = ra
		p.arm_l.rotation.x = la
		p.arm_r.rotation.z = -0.1
		p.arm_l.rotation.z = 0.1
		p.elbow_r.rotation.x = -0.2
		p.elbow_l.rotation.x = -0.25
	else:
		p.arm_l.rotation.x = -s * amp * 0.9
		p.arm_r.rotation.x = s * amp * 0.9
		p.arm_l.rotation.z = 0.06
		p.arm_r.rotation.z = -0.06
		p.elbow_l.rotation.x = -0.25 - amp * 0.3
		p.elbow_r.rotation.x = -0.25 - amp * 0.3
		match mode:
			"attack":
				var sw := lerpf(-0.3, -2.6, a / 0.35) if a < 0.35 else lerpf(-2.6, -0.1, (a - 0.35) / 0.65)
				p.arm_r.rotation.x = sw
				p.arm_r.rotation.z = -0.3
				p.elbow_r.rotation.x = -0.4
				p.torso.rotation.y = -0.3 * a / 0.35 if a < 0.35 else lerpf(-0.3, 0.5, (a - 0.35) / 0.65)
				p.arm_l.rotation.x = sw * 0.5
			"shove":
				var k2 := sin(a * PI)
				p.arm_r.rotation.x = -1.5 * k2 - 0.2
				p.arm_l.rotation.x = -1.5 * k2 - 0.2
			"climb":
				p.arm_r.rotation.x = -2.4
				p.arm_l.rotation.x = -2.4
				p.leg_l.rotation.x = -1.2
				p.knee_l.rotation.x = 1.5
			"panic":
				p.arm_r.rotation.x = -2.6 + s * 0.3
				p.arm_l.rotation.x = -2.6 - s * 0.3
			"flash":
				p.arm_l.rotation.x = -1.1
				p.elbow_l.rotation.x = -0.2
	var hurt: float = st.get("hurt", 0.0)
	if hurt > 0.0:
		p.torso.rotation.x -= hurt * 0.4
		p.head.rotation.x -= hurt * 0.5
	if mode == "down":
		rotation.x = -PI * 0.5 * clampf(st.get("down_t", 1.0), 0.0, 1.0)
		position.y = 0.15
	else:
		rotation.x = 0.0
		position.y = 0.0


## Cuts off a head or forearm and returns it as a loose node in world space (for a gib).
func detach(which: String) -> Node3D:
	var node: Node3D = {"head": p.head, "arm_l": p.elbow_l, "arm_r": p.elbow_r}.get(which)
	if node == null or missing.has(which):
		return null
	missing[which] = true
	var g := Node3D.new()
	var gx := node.global_transform
	for ch in node.get_children():
		node.remove_child(ch)
		g.add_child(ch)
	g.transform = gx
	if which == "head":
		parts.erase("head")
	else:
		parts.erase("farm_" + which.substr(4))
	return g
