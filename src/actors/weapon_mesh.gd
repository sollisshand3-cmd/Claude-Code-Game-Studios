class_name WeaponMesh
extends RefCounted
## Low-poly weapon meshes, built from boxes, held along local -Y from the grip.

const STATS := {
	"tangan": {"name": "Tangan Kosong", "dmg": 7.0, "reach": 1.1, "arc": 80.0, "cd": 0.5, "stam": 5.0, "noise": 3.0, "knock": 0.2, "heavy": 0.0, "dur": 0},
	"kayu_besbol": {"name": "Kayu Besbol", "dmg": 26.0, "reach": 1.7, "arc": 110.0, "cd": 0.75, "stam": 9.0, "noise": 7.0, "knock": 0.35, "heavy": 0.15, "dur": 60},
	"paip": {"name": "Paip Besi", "dmg": 24.0, "reach": 1.6, "arc": 100.0, "cd": 0.85, "stam": 10.0, "noise": 8.0, "knock": 0.3, "heavy": 0.1, "dur": 140},
	"kapak": {"name": "Kapak", "dmg": 42.0, "reach": 1.6, "arc": 90.0, "cd": 1.05, "stam": 14.0, "noise": 7.0, "knock": 0.2, "heavy": 0.45, "dur": 80},
	"parang": {"name": "Parang", "dmg": 34.0, "reach": 1.5, "arc": 100.0, "cd": 0.7, "stam": 9.0, "noise": 5.0, "knock": 0.1, "heavy": 0.4, "dur": 70},
	"linggis": {"name": "Linggis", "dmg": 28.0, "reach": 1.6, "arc": 90.0, "cd": 0.9, "stam": 11.0, "noise": 7.0, "knock": 0.3, "heavy": 0.1, "dur": 160},
	"kayu_berpaku": {"name": "Kayu Berpaku", "dmg": 33.0, "reach": 1.7, "arc": 110.0, "cd": 0.85, "stam": 11.0, "noise": 7.0, "knock": 0.3, "heavy": 0.25, "dur": 45},
}


## The mesh for weapon id (null for bare hands).
static func make(id: String) -> ArrayMesh:
	var k := MeshKit.new()
	var B := func(s: Vector3, p: Vector3, c: Color) -> void: k.boxp(s, p, c)
	match id:
		"kayu_besbol":
			B.call(Vector3(0.05, 0.4, 0.05), Vector3(0, -0.2, 0), Color("c8a26a"))
			B.call(Vector3(0.08, 0.45, 0.08), Vector3(0, -0.6, 0), Color("c8a26a"))
		"kayu_berpaku":
			B.call(Vector3(0.06, 0.85, 0.06), Vector3(0, -0.42, 0), Color("a88452"))
			for n in 5:
				B.call(Vector3(0.16, 0.015, 0.015), Vector3(0, -0.5 - n * 0.07, 0), Color("cfd4d8"))
		"paip":
			B.call(Vector3(0.045, 0.85, 0.045), Vector3(0, -0.4, 0), Color("7b8790"))
		"kapak":
			B.call(Vector3(0.04, 0.75, 0.04), Vector3(0, -0.35, 0), Color("8a5a32"))
			B.call(Vector3(0.03, 0.14, 0.24), Vector3(0, -0.66, 0.1), Color("9aa3ab"))
		"parang":
			B.call(Vector3(0.03, 0.13, 0.04), Vector3(0, -0.06, 0), Color("2b2b2b"))
			B.call(Vector3(0.01, 0.52, 0.08), Vector3(0, -0.38, 0.02), Color("c4cbd1"))
		"linggis":
			B.call(Vector3(0.035, 0.8, 0.035), Vector3(0, -0.38, 0), Color("b53a2c"))
			B.call(Vector3(0.035, 0.035, 0.12), Vector3(0, -0.77, 0.05), Color("b53a2c"))
		_:
			return null
	var m := k.commit()
	return m
