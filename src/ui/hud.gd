class_name Hud
extends CanvasLayer
## The in-game interface: clock and weather, the day's objectives, health and stamina, the held
## weapon, the actions on offer (E / Q / T), a message log, the minimap and a hurt vignette.

var clock_l: Label
var sub_l: Label
var phase_l: Label
var obj_box: VBoxContainer
var obj_panel: PanelContainer
var hp_bar: ProgressBar
var st_bar: ProgressBar
var bleed_l: Label
var weapon_l: Label
var mat_l: Label
var status_l: Label
var prompt: VBoxContainer
var log_box: VBoxContainer
var toast: Label
var fps_l: Label
var minimap: Control
var vignette: ColorRect
var region_now := ""
var _logs: Array = []
var _toast_t := 0.0
var _hurt := 0.0
var _map_tex: ImageTexture


func _ready() -> void:
	layer = 5
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = UiTheme.get_theme()
	add_child(root)
	vignette = ColorRect.new()
	vignette.set_anchors_preset(Control.PRESET_FULL_RECT)
	vignette.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sh := Shader.new()
	sh.code = """
shader_type canvas_item;
uniform float hurt = 0.0;
uniform float low = 0.0;
void fragment() {
	vec2 d = UV - 0.5;
	float r = length(d * vec2(1.6, 1.0));
	float v = smoothstep(0.35, 0.95, r);
	COLOR = vec4(0.45, 0.0, 0.0, v * clamp(hurt + low, 0.0, 0.85));
}
"""
	var sm := ShaderMaterial.new()
	sm.shader = sh
	vignette.material = sm
	root.add_child(vignette)
	# top-left: clock, weather, phase, objectives
	var tl := VBoxContainer.new()
	tl.position = Vector2(16, 16)
	tl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(tl)
	var cp := PanelContainer.new()
	tl.add_child(cp)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 2)
	cp.add_child(cv)
	clock_l = UiTheme.label("Hari 1  07:00", 24, UiTheme.INK, true)
	cv.add_child(clock_l)
	sub_l = UiTheme.label("Cerah", 15, UiTheme.DIM)
	cv.add_child(sub_l)
	phase_l = UiTheme.label("HARI SEBELUM", 14, Color("b8e0a8"))
	cv.add_child(phase_l)
	obj_panel = PanelContainer.new()
	tl.add_child(obj_panel)
	obj_box = VBoxContainer.new()
	obj_box.add_theme_constant_override("separation", 3)
	obj_panel.add_child(obj_box)
	# bottom-left: body and gear
	var bl := PanelContainer.new()
	bl.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	bl.position = Vector2(16, -150)
	bl.grow_vertical = Control.GROW_DIRECTION_BEGIN
	bl.custom_minimum_size = Vector2(280, 0)
	root.add_child(bl)
	var bv := VBoxContainer.new()
	bv.add_theme_constant_override("separation", 5)
	bl.add_child(bv)
	hp_bar = _bar(bv, "Kesihatan", Color("c23a2e"))
	st_bar = _bar(bv, "Stamina", Color("5ac85a"))
	bleed_l = UiTheme.label("", 14, Color("ff8a7a"))
	bv.add_child(bleed_l)
	weapon_l = UiTheme.label("Tangan kosong", 16)
	bv.add_child(weapon_l)
	var row := HBoxContainer.new()
	bv.add_child(row)
	mat_l = UiTheme.label("Papan: 0", 14, UiTheme.DIM)
	row.add_child(mat_l)
	status_l = UiTheme.label("", 14, UiTheme.WARN)
	row.add_child(status_l)
	# bottom centre: the actions on offer
	prompt = VBoxContainer.new()
	prompt.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	prompt.position = Vector2(-160, -150)
	prompt.custom_minimum_size = Vector2(320, 0)
	prompt.alignment = BoxContainer.ALIGNMENT_END
	prompt.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(prompt)
	# left middle: the log
	log_box = VBoxContainer.new()
	log_box.set_anchors_preset(Control.PRESET_CENTER_LEFT)
	log_box.position = Vector2(16, 10)
	log_box.custom_minimum_size = Vector2(380, 0)
	log_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	log_box.add_theme_constant_override("separation", 4)
	root.add_child(log_box)
	# top-right: minimap and region
	var tr := VBoxContainer.new()
	tr.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr.position = Vector2(-216, 16)
	root.add_child(tr)
	var mp := PanelContainer.new()
	mp.add_theme_stylebox_override("panel", UiTheme.box(UiTheme.BG, 6, UiTheme.LINE, 4))
	tr.add_child(mp)
	minimap = Control.new()
	minimap.custom_minimum_size = Vector2(192, 192)
	minimap.clip_contents = true
	minimap.draw.connect(_draw_minimap)
	mp.add_child(minimap)
	toast = UiTheme.label("", 30, UiTheme.INK, true)
	toast.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast.position = Vector2(-300, 90)
	toast.custom_minimum_size = Vector2(600, 0)
	toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast.modulate.a = 0.0
	root.add_child(toast)
	fps_l = UiTheme.label("", 14, UiTheme.DIM)
	fps_l.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	fps_l.position = Vector2(-90, -30)
	root.add_child(fps_l)
	Game.message.connect(add_log)


func _bar(parent: Control, name_t: String, col: Color) -> ProgressBar:
	var h := HBoxContainer.new()
	parent.add_child(h)
	var l := UiTheme.label(name_t, 14, UiTheme.DIM)
	l.custom_minimum_size = Vector2(80, 0)
	h.add_child(l)
	var pb := ProgressBar.new()
	pb.custom_minimum_size = Vector2(170, 12)
	pb.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	pb.show_percentage = false
	var f := StyleBoxFlat.new()
	f.bg_color = col
	f.set_corner_radius_all(4)
	pb.add_theme_stylebox_override("fill", f)
	h.add_child(pb)
	return pb


## The world map image for the minimap.
func set_map(img: Image) -> void:
	_map_tex = ImageTexture.create_from_image(img)


## Adds a line to the log (kind: info, good, warn, bad).
func add_log(text: String, kind := "info") -> void:
	var col: Color = {"bad": Color("ffb8aa"), "good": UiTheme.GOOD, "warn": Color("f2e2a0")}.get(kind, UiTheme.INK)
	var pc := PanelContainer.new()
	var sb := UiTheme.box(Color(0.04, 0.04, 0.04, 0.72), 3, {"bad": UiTheme.BLOOD, "good": UiTheme.GOOD, "warn": UiTheme.WARN}.get(kind, Color(0.5, 0.5, 0.5)), 8)
	sb.border_width_left = 3
	sb.border_width_top = 0
	sb.border_width_right = 0
	sb.border_width_bottom = 0
	sb.shadow_size = 0
	pc.add_theme_stylebox_override("panel", sb)
	var l := UiTheme.label(text, 15, col)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(360, 0)
	pc.add_child(l)
	log_box.add_child(pc)
	_logs.append([pc, 0.0])
	while _logs.size() > 6:
		(_logs.pop_front()[0] as Node).queue_free()


## Shows a region's name in large letters for a moment.
func show_toast(text: String) -> void:
	toast.text = text
	_toast_t = 3.5


## A flash of red when hurt.
func flash_hurt(amount: float) -> void:
	_hurt = minf(1.0, _hurt + amount / 25.0)


func _process(delta: float) -> void:
	var p: Player = Game.player as Player
	if p == null:
		return
	var h := Game.hour()
	clock_l.text = "Hari %d   %02d:%02d" % [Game.day(), int(h), int(fmod(h, 1.0) * 60.0)]
	var dn: DayNight = Game.world.get_meta("day_night") if Game.world and Game.world.has_meta("day_night") else null
	sub_l.text = (dn.weather_name() if dn else "") + ("  ·  Malam" if Game.darkness > 0.55 else "")
	if Game.outbreak():
		phase_l.text = "WABAK"
		phase_l.add_theme_color_override("font_color", Color("ff9a8a"))
	else:
		var left := Tune.v("outbreak_hour") - Game.time
		phase_l.text = "HARI SEBELUM  ·  %d jam lagi" % ceili(left)
		phase_l.add_theme_color_override("font_color", Color("b8e0a8"))
	hp_bar.value = p.hp
	st_bar.value = p.stamina / Tune.v("stamina_max") * 100.0
	bleed_l.text = "Berdarah" if p.bleeding > 0.05 else ""
	var ws: Dictionary = WeaponMesh.STATS[p.weapon]
	weapon_l.text = ws.name + ("" if p.weapon == "tangan" else "   (%d)" % p.weapon_dur)
	mat_l.text = "Papan: %d" % p.material_count("papan")
	var st: Array[String] = []
	if p.sneaking:
		st.append("MENYELINAP")
	if p.flashlight:
		st.append("LAMPU")
	status_l.text = "   ".join(st)
	# actions
	for c in prompt.get_children():
		c.queue_free()
	if p.alive and p.interact_target:
		var keys := ["E", "Q", "T"]
		for k in mini(3, p.actions.size()):
			var pc := PanelContainer.new()
			var l := UiTheme.label("[%s]  %s" % [keys[k], p.actions[k][0]], 17 if k == 0 else 15, UiTheme.INK if k == 0 else UiTheme.DIM)
			pc.add_child(l)
			prompt.add_child(pc)
	# log fade
	for e: Array in _logs:
		e[1] = float(e[1]) + delta
		(e[0] as Control).modulate.a = clampf(1.6 - float(e[1]) / 7.0, 0.0, 1.0)
	# toast and vignette
	_toast_t -= delta
	toast.modulate.a = clampf(_toast_t, 0.0, 1.0)
	_hurt = maxf(0.0, _hurt - delta * 1.2)
	(vignette.material as ShaderMaterial).set_shader_parameter("hurt", _hurt)
	(vignette.material as ShaderMaterial).set_shader_parameter("low", 0.3 if p.hp < 30.0 else 0.0)
	fps_l.text = "%d FPS" % Engine.get_frames_per_second() if Settings.s.get("show_fps", false) else ""
	_update_objectives(p)
	minimap.queue_redraw()


func _update_objectives(p: Player) -> void:
	var show := not Game.outbreak() and Game.mode == "survival"
	obj_panel.visible = show
	if not show:
		return
	var home: Building = Game.world.player_home
	var boarded := 0
	for w in home.windows:
		if w.boards > 0:
			boarded += 1
	var items := [
		["Ambil senjata dari bangsal belakang rumah", p.weapon != "tangan"],
		["Ambil papan kayu (bangsal)", p.material_count("papan") > 0 or boarded > 0],
		["Paku papan pada 2 tingkap rumah  (%d/2)" % mini(2, boarded), boarded >= 2],
		["Kenal pasti jalan ke Bandar Jaya (peta: M)", p.global_position.x > 150.0],
	]
	for c in obj_box.get_children():
		c.queue_free()
	obj_box.add_child(UiTheme.label("Bersedia sebelum wabak", 15, UiTheme.WARN))
	for it: Array in items:
		obj_box.add_child(UiTheme.label(("✔ " if it[1] else "•  ") + str(it[0]), 14, Color("8a8a80") if it[1] else UiTheme.INK))


func _draw_minimap() -> void:
	var p := Game.player
	if p == null or _map_tex == null:
		return
	var sz := minimap.size
	var ppm := 768.0 / 1536.0  # map pixels per metre
	var view_m := 160.0
	var src_size := view_m * ppm
	var c := Vector2(p.global_position.x + 768.0, p.global_position.z + 768.0) * ppm
	minimap.draw_texture_rect_region(_map_tex, Rect2(Vector2.ZERO, sz), Rect2(c - Vector2(src_size, src_size) * 0.5, Vector2(src_size, src_size)))
	var k := sz.x / view_m
	for z in get_tree().get_nodes_in_group("zombie"):
		if z.state == "chase" or z.global_position.distance_to(p.global_position) < 18.0:
			var d: Vector3 = (z.global_position - p.global_position) * k
			minimap.draw_rect(Rect2(sz * 0.5 + Vector2(d.x, d.z) - Vector2(2.5, 2.5), Vector2(5, 5)), Color("e03a2a"))
	var a: float = (p as Player).rig.rotation.y if (p as Player).rig else 0.0
	var tip := sz * 0.5 + Vector2(sin(a), cos(a)) * 8.0
	var l := sz * 0.5 + Vector2(sin(a + 2.5), cos(a + 2.5)) * 6.0
	var r := sz * 0.5 + Vector2(sin(a - 2.5), cos(a - 2.5)) * 6.0
	minimap.draw_colored_polygon(PackedVector2Array([tip, l, sz * 0.5, r]), Color.WHITE)
	minimap.draw_string(UiTheme.body_font, Vector2(sz.x * 0.5 - 5, 16), "U", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, UiTheme.INK)
