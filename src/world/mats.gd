class_name Mats
extends RefCounted
## Shared materials, made once. Vertex colours carry the palette; a noise detail texture in
## world-space triplanar mapping gives surfaces grain when texture quality is high.

static var _cache: Dictionary = {}


static func _noise_tex(freq: float, seed_v: int, contrast: float) -> NoiseTexture2D:
	var n := FastNoiseLite.new()
	n.seed = seed_v
	n.frequency = freq
	n.fractal_octaves = 3
	var t := NoiseTexture2D.new()
	t.width = 256
	t.height = 256
	t.seamless = true
	t.noise = n
	var g := Gradient.new()
	g.set_color(0, Color(1.0 - contrast, 1.0 - contrast, 1.0 - contrast))
	g.set_color(1, Color(1, 1, 1))
	t.color_ramp = g
	return t


## A vertex-coloured material. kind: terrain, wall, roof, floor, wood, metal, plain, foliage.
static func get_mat(kind: String) -> StandardMaterial3D:
	if _cache.has(kind):
		return _cache[kind]
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.9
	match kind:
		"terrain":
			m.albedo_texture = _noise_tex(0.05, 3, 0.35)
			m.uv1_triplanar = true
			m.uv1_world_triplanar = true
			m.uv1_scale = Vector3(0.12, 0.12, 0.12)
			m.roughness = 0.95
		"wall":
			m.albedo_texture = _noise_tex(0.08, 5, 0.18)
			m.uv1_scale = Vector3(0.5, 0.5, 0.5)
		"roof":
			m.albedo_texture = _noise_tex(0.2, 9, 0.3)
			m.roughness = 0.75
		"floor":
			m.albedo_texture = _noise_tex(0.12, 11, 0.2)
			m.roughness = 0.6
		"road":
			m.albedo_texture = _noise_tex(0.25, 17, 0.4)
			m.uv1_scale = Vector3(0.3, 0.3, 0.3)
			m.roughness = 0.85
		"metal":
			m.metallic = 0.6
			m.roughness = 0.45
		"foliage":
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.roughness = 1.0
		"glass":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(0.25, 0.35, 0.42, 0.45)
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.roughness = 0.05
			m.metallic = 0.4
		"glass_lit":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(0.3, 0.25, 0.12)
			m.emission_enabled = true
			m.emission = Color(1.0, 0.78, 0.42)
			m.emission_energy_multiplier = 2.2
		"glass_lab":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(0.06, 0.2, 0.1)
			m.emission_enabled = true
			m.emission = Color(0.25, 1.0, 0.42)
			m.emission_energy_multiplier = 2.5
		"lamp_on":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(1, 0.9, 0.65)
			m.emission_enabled = true
			m.emission = Color(1.0, 0.85, 0.55)
			m.emission_energy_multiplier = 4.0
		"wood_board":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(0.62, 0.46, 0.28)
			m.albedo_texture = _noise_tex(0.3, 23, 0.35)
		"lamp_off":
			m.vertex_color_use_as_albedo = false
			m.albedo_color = Color(0.3, 0.3, 0.3)
	_cache[kind] = m
	return m


## The wettable materials: roughness drops in rain.
static func set_wetness(w: float) -> void:
	for k: String in ["terrain", "road", "roof"]:
		var m := get_mat(k)
		m.roughness = lerpf(0.95 if k == "terrain" else 0.8, 0.25, clampf(w, 0.0, 1.0))
		m.metallic_specular = lerpf(0.5, 0.9, w)
