class_name MeshKit
extends RefCounted
## Collects vertex-coloured boxes and shapes into one ArrayMesh, so a building or a prop row is
## one draw call. UVs are in metres so a world-scale detail texture tiles evenly.

var _st := SurfaceTool.new()
var _count := 0


func _init() -> void:
	_st.begin(Mesh.PRIMITIVE_TRIANGLES)


## True when nothing has been added.
func is_empty() -> bool:
	return _count == 0


## Adds an axis box of size at the transform's origin and basis, in colour col.
func box(size: Vector3, xf: Transform3D, col: Color) -> void:
	var h := size * 0.5
	var c := [Vector3(-h.x, -h.y, -h.z), Vector3(h.x, -h.y, -h.z), Vector3(h.x, h.y, -h.z), Vector3(-h.x, h.y, -h.z),
		Vector3(-h.x, -h.y, h.z), Vector3(h.x, -h.y, h.z), Vector3(h.x, h.y, h.z), Vector3(-h.x, h.y, h.z)]
	var faces := [[0, 3, 2, 1, Vector3.FORWARD], [4, 5, 6, 7, Vector3.BACK], [0, 4, 7, 3, Vector3.LEFT],
		[1, 2, 6, 5, Vector3.RIGHT], [3, 7, 6, 2, Vector3.UP], [0, 1, 5, 4, Vector3.DOWN]]
	for f: Array in faces:
		var n: Vector3 = (xf.basis * (f[4] as Vector3)).normalized()
		var p := [xf * (c[f[0]] as Vector3), xf * (c[f[1]] as Vector3), xf * (c[f[2]] as Vector3), xf * (c[f[3]] as Vector3)]
		var shade := col.darkened(0.12) if absf(n.y) < 0.5 and absf(n.x) > absf(n.z) else col
		for t: Array in [[0, 2, 1], [0, 3, 2]]:
			for k: int in t:
				_st.set_normal(n)
				_st.set_color(shade)
				var q: Vector3 = p[k]
				_st.set_uv(Vector2(q.x + q.y * 0.3, q.z + q.y) if absf(n.y) < 0.5 else Vector2(q.x, q.z))
				_st.add_vertex(q)
	_count += 1


## A box at position pos (centre), rotated yaw radians about Y.
func boxp(size: Vector3, pos: Vector3, col: Color, yaw := 0.0) -> void:
	box(size, Transform3D(Basis(Vector3.UP, yaw), pos), col)


## Adds the triangles of an existing mesh, transformed, in colour col.
func mesh(m: Mesh, xf: Transform3D, col: Color) -> void:
	for si in m.get_surface_count():
		var arr := m.surface_get_arrays(si)
		var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var nrm: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX] if arr[Mesh.ARRAY_INDEX] != null else PackedInt32Array()
		var order: PackedInt32Array = idx
		if order.is_empty():
			order.resize(v.size())
			for k in v.size():
				order[k] = k
		for k in order:
			_st.set_normal((xf.basis * nrm[k]).normalized())
			_st.set_color(col)
			var q: Vector3 = xf * v[k]
			_st.set_uv(Vector2(q.x, q.z))
			_st.add_vertex(q)
	_count += 1


## Adds one quad in colour col. Its visible side is the one (b - a) x (d - a) points to.
func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	var n := (b - a).cross(d - a).normalized()
	for q: Vector3 in [a, c, b, a, d, c]:
		_st.set_normal(n)
		_st.set_color(col)
		_st.set_uv(Vector2(q.x + q.y, q.z + q.y))
		_st.add_vertex(q)
	_count += 1


## Adds one triangle in colour col, seen from both sides.
func tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var n := (b - a).cross(c - a).normalized()
	for q: Vector3 in [a, c, b]:
		_st.set_normal(n)
		_st.set_color(col)
		_st.set_uv(Vector2(q.x + q.y, q.z + q.y))
		_st.add_vertex(q)
	n = -n
	for q: Vector3 in [a, b, c]:
		_st.set_normal(n)
		_st.set_color(col)
		_st.set_uv(Vector2(q.x + q.y, q.z + q.y))
		_st.add_vertex(q)
	_count += 1


## Finishes and returns the mesh (null when empty).
func commit() -> ArrayMesh:
	if _count == 0:
		return null
	return _st.commit()
