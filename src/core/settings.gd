extends Node
## Graphics, audio and interface settings, saved to user://settings.cfg and applied live.

signal changed

const FILE := "user://settings.cfg"
const PRESETS := {
	"rendah": {"scale": 0.75, "upscale": 1, "shadows": 0, "ssao": false, "ssil": false, "ssr": false, "sdfgi": false, "vfog": false, "glow": true, "aa": 0, "grass": 0.25, "shadow_dist": 50.0},
	"sederhana": {"scale": 1.0, "upscale": 0, "shadows": 1, "ssao": true, "ssil": false, "ssr": false, "sdfgi": false, "vfog": false, "glow": true, "aa": 1, "grass": 0.55, "shadow_dist": 70.0},
	"tinggi": {"scale": 1.0, "upscale": 0, "shadows": 2, "ssao": true, "ssil": false, "ssr": true, "sdfgi": false, "vfog": true, "glow": true, "aa": 2, "grass": 0.8, "shadow_dist": 90.0},
	"ultra": {"scale": 1.0, "upscale": 0, "shadows": 3, "ssao": true, "ssil": true, "ssr": true, "sdfgi": true, "vfog": true, "glow": true, "aa": 3, "grass": 1.0, "shadow_dist": 120.0},
}

## Current values. Keys: quality, window (0 windowed, 1 fullscreen, 2 borderless), res, scale,
## upscale (0 bilinear, 1 FSR1, 2 FSR2), shadows (0 off .. 3 ultra), shadow_dist, ssao, ssil,
## ssr (water mirror), sdfgi, vfog, glow, aa (0 off, 1 FXAA, 2 SMAA, 3 MSAA4+TAA), vsync,
## fps (0 = unlimited), grass (0..1), ui_scale, master, music, sfx, ambient.
var s: Dictionary = {
	"quality": "tinggi", "window": 0, "res": "1280x720", "scale": 1.0, "upscale": 0, "shadows": 2,
	"shadow_dist": 90.0, "ssao": true, "ssil": false, "ssr": true, "sdfgi": false, "vfog": true, "glow": true,
	"aa": 2, "vsync": true, "fps": 60, "show_fps": false, "grass": 0.8, "ui_scale": 1.0,
	"master": 0.8, "music": 0.6, "sfx": 0.9, "ambient": 0.8,
}
var env: Environment = null
var sun: DirectionalLight3D = null


func _ready() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(FILE) == OK:
		for k: String in s.keys():
			s[k] = cfg.get_value("s", k, s[k])


## Writes the settings to disk.
func save() -> void:
	var cfg := ConfigFile.new()
	for k: String in s.keys():
		cfg.set_value("s", k, s[k])
	cfg.save(FILE)


## Sets one value, applies everything and saves.
func set_value(key: String, value: Variant) -> void:
	s[key] = value
	if key == "quality" and PRESETS.has(value):
		for k: String in PRESETS[value].keys():
			s[k] = PRESETS[value][k]
	apply()
	save()
	changed.emit()


## Applies window, viewport, environment, light and audio settings.
func apply() -> void:
	var root := get_tree().root
	match int(s.window):
		1: DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_EXCLUSIVE_FULLSCREEN)
		2: DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
		_:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
			var parts: PackedStringArray = String(s.res).split("x")
			if parts.size() == 2:
				DisplayServer.window_set_size(Vector2i(int(parts[0]), int(parts[1])))
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_ENABLED if s.vsync else DisplayServer.VSYNC_DISABLED)
	Engine.max_fps = int(s.fps)
	root.scaling_3d_scale = float(s.scale)
	root.scaling_3d_mode = [Viewport.SCALING_3D_MODE_BILINEAR, Viewport.SCALING_3D_MODE_FSR, Viewport.SCALING_3D_MODE_FSR2][clampi(int(s.upscale), 0, 2)]
	var aa := int(s.aa)
	root.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	root.msaa_3d = Viewport.MSAA_DISABLED
	root.use_taa = false
	if aa == 1:
		root.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA
	elif aa == 2:
		root.screen_space_aa = Viewport.SCREEN_SPACE_AA_SMAA
	elif aa == 3:
		root.msaa_3d = Viewport.MSAA_4X
		root.use_taa = true
	root.content_scale_factor = float(s.ui_scale)
	if env:
		env.ssao_enabled = bool(s.ssao)
		env.ssil_enabled = bool(s.ssil)
		env.ssr_enabled = bool(s.ssr)
		env.sdfgi_enabled = bool(s.sdfgi)
		env.volumetric_fog_enabled = bool(s.vfog)
		env.glow_enabled = bool(s.glow)
	if sun:
		var sh := int(s.shadows)
		sun.shadow_enabled = sh > 0
		sun.directional_shadow_max_distance = float(s.shadow_dist) + 70.0  # the camera sits 70 m back
		RenderingServer.directional_shadow_atlas_set_size([1024, 2048, 4096, 8192][clampi(sh, 0, 3)], true)
		RenderingServer.directional_soft_shadow_filter_set_quality([RenderingServer.SHADOW_QUALITY_HARD, RenderingServer.SHADOW_QUALITY_SOFT_LOW, RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, RenderingServer.SHADOW_QUALITY_SOFT_HIGH][clampi(sh, 0, 3)])
	for bus: String in ["Master", "Music", "SFX", "Ambient"]:
		var idx := AudioServer.get_bus_index(bus)
		if idx >= 0:
			var key := "master" if bus == "Master" else bus.to_lower()
			AudioServer.set_bus_volume_db(idx, linear_to_db(maxf(0.0001, float(s[key]))))
