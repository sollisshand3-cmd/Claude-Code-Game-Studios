class_name Pickup
extends Node3D
## Something lying on the ground the player can take: a weapon or building material.

const INFO := {
	"kayu_besbol": {"name": "Kayu Besbol", "weapon": true},
	"paip": {"name": "Paip Besi", "weapon": true},
	"kapak": {"name": "Kapak", "weapon": true},
	"parang": {"name": "Parang", "weapon": true},
	"linggis": {"name": "Linggis", "weapon": true},
	"kayu_berpaku": {"name": "Kayu Berpaku", "weapon": true},
	"papan": {"name": "Papan Kayu x3", "material": "papan", "count": 3},
}

var item := "papan"


## Builds the look for item id.
func setup(id: String) -> void:
	item = id
	var mi := MeshInstance3D.new()
	if INFO[id].get("weapon", false):
		mi.mesh = WeaponMesh.make(id)
		mi.material_override = Mats.get_mat("plain")
		mi.rotation = Vector3(PI * 0.5, randf_range(0, TAU), 0)
		mi.position.y = 0.06
	else:
		var bm := BoxMesh.new()
		bm.size = Vector3(1.1, 0.12, 0.3)
		mi.mesh = bm
		mi.material_override = Mats.get_mat("wood_board")
		mi.position.y = 0.08
	add_child(mi)
	add_to_group("interactable")
	add_to_group("pickup")


func center() -> Vector3:
	return global_position + Vector3(0, 0.3, 0)


func get_actions(_who: Node) -> Array:
	return [["Ambil %s" % INFO[item].name, "take"]]


func do_action(_id: String, who: Node) -> void:
	if INFO[item].get("weapon", false):
		who.equip_weapon(item, global_position)
	else:
		who.add_material(INFO[item].material, int(INFO[item].count))
		Game.say("Dapat %s." % INFO[item].name, "good")
	Sound.play_at("pickup", global_position)
	queue_free()
