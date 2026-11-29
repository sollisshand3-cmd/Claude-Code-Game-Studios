class_name Ragdoll
extends Node3D
## A physics body made from a HumanRig at the moment of death: one rigid body per limb,
## joined by 6-DOF joints with human-ish limits, pushed by the killing blow.

const LIMBS := [
	# part, parent part, pivot name for the joint, mass, limits deg [x_lo, x_hi, y, z]
	["hips", "", "", 10.0, []],
	["torso", "hips", "torso", 14.0, [-30, 60, 30, 20]],
	["head", "torso", "neck", 4.0, [-40, 40, 50, 30]],
	["uarm_l", "torso", "arm_l", 2.5, [-160, 60, 40, 80]],
	["uarm_r", "torso", "arm_r", 2.5, [-160, 60, 40, 80]],
	["farm_l", "uarm_l", "elbow_l", 1.8, [-140, 0, 5, 5]],
	["farm_r", "uarm_r", "elbow_r", 1.8, [-140, 0, 5, 5]],
	["thigh_l", "hips", "leg_l", 5.0, [-110, 40, 20, 30]],
	["thigh_r", "hips", "leg_r", 5.0, [-110, 40, 20, 30]],
	["shin_l", "thigh_l", "knee_l", 3.5, [0, 140, 5, 5]],
	["shin_r", "thigh_r", "knee_r", 3.5, [0, 140, 5, 5]],
]

var bodies: Dictionary = {}
var age := 0.0


## Builds the ragdoll from rig into parent, then frees the rig. impulse: world-space push.
static func from_rig(rig: HumanRig, parent: Node3D, impulse: Vector3) -> Ragdoll:
	var rd := Ragdoll.new()
	parent.add_child(rd)
	for limb: Array in LIMBS:
		var name_id: String = limb[0]
		if not rig.parts.has(name_id):
			continue
		var mi: MeshInstance3D = rig.parts[name_id][0]
		var size: Vector3 = rig.parts[name_id][1]
		var body := RigidBody3D.new()
		body.collision_layer = 16
		body.collision_mask = 1 | 8 | 16
		body.mass = limb[3]
		body.linear_damp = 0.15
		body.angular_damp = 2.0
		rd.add_child(body)
		body.global_transform = mi.global_transform
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = size * 0.95
		cs.shape = bs
		body.add_child(cs)
		# every mesh that hangs off this limb's pivot (but not the next limb's pivot) rides along
		var pivot := mi.get_parent() as Node3D
		var carry: Array[Node3D] = []
		for ch in pivot.get_children():
			if ch is MeshInstance3D:
				carry.append(ch)
			elif ch is Node3D and name_id.begins_with("farm"):
				for gch in ch.get_children():
					if gch is MeshInstance3D:
						carry.append(gch)
		for m: Node3D in carry:
			var gx := m.global_transform
			m.get_parent().remove_child(m)
			body.add_child(m)
			m.global_transform = gx
		rd.bodies[name_id] = body
	for limb: Array in LIMBS:
		var name_id: String = limb[0]
		var parent_id: String = limb[1]
		if parent_id == "" or not rd.bodies.has(name_id) or not rd.bodies.has(parent_id):
			continue
		var j := Generic6DOFJoint3D.new()
		rd.add_child(j)
		var piv: Node3D = rig.p.get(limb[2])
		j.global_transform = piv.global_transform if piv else (rd.bodies[name_id] as Node3D).global_transform
		var lim: Array = limb[4]
		j.set("angular_limit_x/lower_angle", deg_to_rad(lim[0]))
		j.set("angular_limit_x/upper_angle", deg_to_rad(lim[1]))
		j.set("angular_limit_y/lower_angle", deg_to_rad(-lim[2]))
		j.set("angular_limit_y/upper_angle", deg_to_rad(lim[2]))
		j.set("angular_limit_z/lower_angle", deg_to_rad(-lim[3]))
		j.set("angular_limit_z/upper_angle", deg_to_rad(lim[3]))
		j.node_a = j.get_path_to(rd.bodies[parent_id])
		j.node_b = j.get_path_to(rd.bodies[name_id])
	for key: String in ["torso", "head", "hips"]:
		if rd.bodies.has(key):
			(rd.bodies[key] as RigidBody3D).apply_central_impulse(impulse * (1.4 if key == "torso" else 0.7))
	rig.queue_free()
	rd.add_to_group("corpse")
	return rd


func _physics_process(delta: float) -> void:
	age += delta
	# settle after a while so dozens of corpses cost nothing
	if age > 8.0 and age - delta <= 8.0:
		for b: RigidBody3D in bodies.values():
			b.freeze = true
