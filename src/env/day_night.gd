class_name DayNight
extends Node3D
## Sun and moon, sky, fog and ambient light by the hour; weather (clear, cloudy, rain, storm,
## fog) with rain particles, lightning and thunder, wet roads; lamps on at night.

# hour, sun colour, sun energy, ambient colour, ambient energy, fog colour
const KEYS := [
	[0.0, Color("7a90d0"), 0.32, Color("5a6ca0"), 0.95, Color("0f1830")],
	[4.6, Color("7a90d0"), 0.3, Color("5a6ca0"), 0.9, Color("101a32")],
	[5.7, Color("ff8a5c"), 0.45, Color("5a4a6e"), 0.27, Color("4a3a52")],
	[6.7, Color("ffb27a"), 1.2, Color("9ab0d0"), 0.36, Color("d2a688")],
	[8.5, Color("fff0d8"), 1.9, Color("bcd4ff"), 0.45, Color("b8c6d2")],
	[12.0, Color("fff6e8"), 2.2, Color("c6dcff"), 0.48, Color("bfcbd6")],
	[16.0, Color("ffe6c0"), 1.9, Color("bccfee"), 0.45, Color("c0c0c0")],
	[17.8, Color("ff9a52"), 1.3, Color("9d8ab8"), 0.36, Color("d28a5a")],
	[18.8, Color("ff6a4a"), 0.55, Color("5e4a80"), 0.288, Color("5a3a5e")],
	[19.8, Color("7a90d0"), 0.3, Color("5a6ca0"), 0.9, Color("141a30")],
	[24.0, Color("7a90d0"), 0.32, Color("5a6ca0"), 0.95, Color("0f1830")],
]
const KINDS := {
	"cerah": {"cloud": 0.05, "rain": 0.0, "fog": 0.05, "storm": 0.0, "name": "Cerah"},
	"mendung": {"cloud": 0.65, "rain": 0.0, "fog": 0.12, "storm": 0.0, "name": "Mendung"},
	"hujan": {"cloud": 0.85, "rain": 0.6, "fog": 0.18, "storm": 0.0, "name": "Hujan"},
	"ribut": {"cloud": 1.0, "rain": 1.0, "fog": 0.25, "storm": 1.0, "name": "Ribut Petir"},
	"kabus": {"cloud": 0.45, "rain": 0.0, "fog": 0.85, "storm": 0.0, "name": "Berkabus"},
}
const NEXT := {
	"cerah": [["cerah", 4], ["mendung", 4], ["kabus", 1]],
	"mendung": [["cerah", 3], ["hujan", 4], ["ribut", 1], ["kabus", 1]],
	"hujan": [["mendung", 4], ["hujan", 2], ["ribut", 2]],
	"ribut": [["hujan", 3], ["mendung", 1]],
	"kabus": [["cerah", 2], ["mendung", 2]],
}
const DAY1 := [[7.0, "cerah"], [13.0, "mendung"], [15.0, "hujan"], [17.2, "ribut"], [18.3, "hujan"], [20.0, "mendung"]]

var sun: DirectionalLight3D
var env: Environment
var world_env: WorldEnvironment
var rain: GPUParticles3D
var target := "cerah"
var next_change := 22.0
var forced := ""
var _lit := false
var _flash := 0.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 90.0
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.2
	sun.light_angular_distance = 0.5
	add_child(sun)
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.92
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_depth_begin = 100.0
	env.fog_depth_end = 260.0
	env.ssao_radius = 1.2
	env.ssao_intensity = 1.6
	env.glow_intensity = 0.6
	env.glow_bloom = 0.05
	env.glow_hdr_threshold = 1.2
	env.volumetric_fog_density = 0.008
	env.volumetric_fog_length = 80.0
	env.volumetric_fog_albedo = Color(0.85, 0.85, 0.9)
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.2
	env.adjustment_contrast = 1.12
	env.ssr_max_steps = 48
	env.sdfgi_use_occlusion = true
	world_env = WorldEnvironment.new()
	world_env.environment = env
	add_child(world_env)
	Settings.env = env
	Settings.sun = sun
	_make_rain()
	_rng.seed = 4242


func _make_rain() -> void:
	rain = GPUParticles3D.new()
	rain.amount = 6000
	rain.lifetime = 1.3
	rain.local_coords = false
	rain.visibility_aabb = AABB(Vector3(-40, -40, -40), Vector3(80, 80, 80))
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(32, 1, 32)
	pm.direction = Vector3(0.1, -1, 0.05)
	pm.spread = 3.0
	pm.initial_velocity_min = 18.0
	pm.initial_velocity_max = 22.0
	pm.gravity = Vector3(0, -9.8, 0)
	rain.process_material = pm
	var dm := BoxMesh.new()
	dm.size = Vector3(0.015, 0.55, 0.015)
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(0.75, 0.82, 0.9, 0.35)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dm.material = mat
	rain.draw_pass_1 = dm
	rain.emitting = false
	add_child(rain)


## Picks the weather for a new game (day 1 follows the forecast: sun, then a storm at dusk).
func reset(start_kind := "cerah") -> void:
	target = start_kind
	next_change = 22.0
	var w := Game.weather
	var k: Dictionary = KINDS[start_kind]
	for key in ["cloud", "rain", "fog", "storm"]:
		w[key] = k[key]
	w.kind = start_kind


func _key(h: float, idx: int) -> Variant:
	var k := 0
	while k < KEYS.size() - 2 and float(KEYS[k + 1][0]) <= h:
		k += 1
	var a: Array = KEYS[k]
	var b: Array = KEYS[k + 1]
	var t := (h - float(a[0])) / (float(b[0]) - float(a[0]))
	if a[idx] is Color:
		return (a[idx] as Color).lerp(b[idx], t)
	return lerpf(a[idx], b[idx], t)


func _process(delta: float) -> void:
	var h := Game.hour()
	var w := Game.weather
	if not Game.paused:
		_weather_step(delta)
	var day := h > 5.7 and h < 19.2
	var t := (h - 5.7) / (19.2 - 5.7) if day else fmod(h + 24.0 - 19.2, 24.0) / (24.0 - 19.2 + 5.7)
	var el := maxf(0.25, sin(t * PI)) * 1.05
	var az := PI * (0.2 + t * 0.6)
	sun.rotation = Vector3(-el, az, 0)
	var cloud: float = w.cloud
	var sun_c: Color = _key(h, 1)
	var sun_e: float = _key(h, 2)
	sun.light_color = sun_c.lerp(Color("9aa4b0"), cloud * 0.6)
	sun.light_energy = sun_e * (1.0 - cloud * 0.7) + _flash * 6.0
	var amb: Color = _key(h, 3)
	env.ambient_light_color = amb.lerp(Color("8a949e") if day else Color("3a4458"), cloud * 0.4)
	env.ambient_light_energy = float(_key(h, 4)) * (1.0 - cloud * 0.2) + _flash * 3.0
	var fog: Color = _key(h, 5)
	var fogw: float = w.fog
	var fc := fog.lerp(Color("8c949a") if day else Color("161a20"), maxf(cloud * 0.5, fogw * 0.7))
	env.fog_light_color = fc
	env.background_color = fc.darkened(0.3)
	env.fog_density = 0.002 + fogw * 0.02 + float(w.rain) * 0.004
	# the camera sits 70 m back from the ground it looks at
	env.fog_depth_begin = 100.0 - fogw * 40.0 - float(w.rain) * 10.0
	env.fog_depth_end = 260.0 - fogw * 150.0 - float(w.rain) * 40.0
	env.volumetric_fog_density = 0.004 + fogw * 0.05 + float(w.rain) * 0.01
	env.volumetric_fog_albedo = fc.lightened(0.3)
	Game.darkness = clampf(1.0 - sun.light_energy / 2.0, 0.0, 1.0)
	env.tonemap_exposure = lerpf(0.92, 1.35, Game.darkness)
	_flash = maxf(0.0, _flash - delta * 5.0)
	# rain follows the view
	var focus: Vector3 = Game.player.global_position if Game.player else Vector3.ZERO
	rain.global_position = focus + Vector3(0, 18, 0)
	rain.amount_ratio = clampf(float(w.rain), 0.0, 1.0)
	rain.emitting = float(w.rain) > 0.03
	Mats.set_wetness(float(w.wet))
	if Game.world:
		Game.world.set_wind(float(w.wind))
		var night_lights := Game.darkness > 0.45
		if night_lights != _lit:
			_lit = night_lights
			Game.world.set_night_lights(_lit)
	Sound.set_ambient(float(w.rain), float(w.wind), not day, Game.player != null and Game.player.get("house") != null)


func _weather_step(delta: float) -> void:
	var w := Game.weather
	var hours := delta / Tune.v("hour_seconds")
	if forced != "":
		target = forced
	elif Game.time < 22.0 and Game.mode == "survival":
		var k := "cerah"
		for e: Array in DAY1:
			if Game.time >= float(e[0]):
				k = e[1]
		target = k
		next_change = 22.0
	elif Game.time >= next_change:
		var opts: Array = NEXT[target]
		var tot := 0.0
		for o: Array in opts:
			tot += float(o[1])
		var r := _rng.randf() * tot
		for o: Array in opts:
			r -= float(o[1])
			if r <= 0.0:
				target = o[0]
				break
		var hr := Game.hour()
		if hr > 3.0 and hr < 7.0 and _rng.randf() < 0.4:
			target = "kabus"
		next_change = Game.time + _rng.randf_range(2.0, 6.0)
	var T: Dictionary = KINDS[target]
	var k2 := minf(1.0, hours * 1.2 + delta * 0.02)
	for key in ["cloud", "rain", "fog", "storm"]:
		w[key] = lerpf(float(w[key]), float(T[key]), k2)
	w.kind = "ribut" if float(w.rain) > 0.75 and float(w.storm) > 0.5 else ("hujan" if float(w.rain) > 0.2 else ("kabus" if float(w.fog) > 0.5 else ("mendung" if float(w.cloud) > 0.45 else "cerah")))
	w.wind = 0.15 + float(w.storm) * 0.8 + float(w.rain) * 0.2
	w.wet = clampf(float(w.wet) + (float(w.rain) * 1.2 - (1.0 - float(w.cloud)) * 0.25 - 0.05) * hours, 0.0, 1.0)
	if float(w.storm) > 0.6 and _rng.randf() < delta * 0.06:
		_flash = 1.0
		var delay := _rng.randf_range(0.6, 2.8)
		get_tree().create_timer(delay, false).timeout.connect(func() -> void: Sound.play_ui("thunder"))


## Name of the current weather, in Malay.
func weather_name() -> String:
	return KINDS[Game.weather.kind].name
