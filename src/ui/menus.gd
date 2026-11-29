class_name Menus
extends CanvasLayer
## Full-screen interface: loading, main menu, new world, settings, controls, pause, world map and
## the end screen. Each button calls back into main.gd, which owns the game.

signal start_game(mode: String, seed_v: int)
signal resume
signal to_menu
signal quit_game
signal unstuck

var root: Control
var screens: Dictionary = {}
var loading_bar: ProgressBar
var loading_l: Label
var map_view: Control
var map_tex: ImageTexture
var markers: Array[Vector2] = []
var map_labels: Array = []
var _settings_back := "main"
var _seed_edit: LineEdit
var _mode := "survival"
var _over_l: Label
var _over_stats: Label


func _ready() -> void:
	layer = 10
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.theme = UiTheme.get_theme()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	_build_loading()
	_build_main()
	_build_new()
	_build_settings()
	_build_controls()
	_build_pause()
	_build_over()
	_build_map()
	show_screen("loading")


func _screen(id: String, dim := 0.55) -> Control:
	var c := ColorRect.new()
	c.color = Color(0, 0, 0, dim)
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.visible = false
	root.add_child(c)
	screens[id] = c
	return c


func _center_panel(parent: Control, min_w := 520.0) -> VBoxContainer:
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	parent.add_child(cc)
	var pc := PanelContainer.new()
	pc.add_theme_stylebox_override("panel", UiTheme.box(UiTheme.BG_SOLID, 8, UiTheme.LINE, 22))
	pc.custom_minimum_size = Vector2(min_w, 0)
	cc.add_child(pc)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	pc.add_child(v)
	return v


## Shows one screen by id ("" hides them all).
func show_screen(id: String) -> void:
	for k: String in screens.keys():
		(screens[k] as Control).visible = k == id
	if id == "map":
		map_view.queue_redraw()


func current() -> String:
	for k: String in screens.keys():
		if (screens[k] as Control).visible:
			return k
	return ""


# ---------------------------------------------------------------- screens
func _build_loading() -> void:
	var s := _screen("loading", 1.0)
	(s as ColorRect).color = Color("07090b")
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.add_child(cc)
	var v := VBoxContainer.new()
	v.custom_minimum_size = Vector2(520, 0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	cc.add_child(v)
	var t := UiTheme.label("SEHARI SEBELUM", 64, UiTheme.INK, true)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	loading_l = UiTheme.label("Menyediakan dunia...", 16, UiTheme.DIM)
	loading_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(loading_l)
	loading_bar = ProgressBar.new()
	loading_bar.custom_minimum_size = Vector2(520, 10)
	loading_bar.show_percentage = false
	v.add_child(loading_bar)


## Loading progress, 0..1.
func set_loading(f: float, text: String) -> void:
	loading_bar.value = f * 100.0
	loading_l.text = text


func _build_main() -> void:
	var s := _screen("main", 0.25)
	var grad := TextureRect.new()
	var g := Gradient.new()
	g.set_color(0, Color(0, 0, 0, 0.75))
	g.set_color(1, Color(0, 0, 0, 0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_from = Vector2(0, 0)
	gt.fill_to = Vector2(1, 0)
	grad.texture = gt
	grad.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	grad.custom_minimum_size = Vector2(760, 0)
	grad.stretch_mode = TextureRect.STRETCH_SCALE
	grad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	s.add_child(grad)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_CENTER_LEFT)
	v.position = Vector2(90, -230)
	v.add_theme_constant_override("separation", 12)
	s.add_child(v)
	v.add_child(UiTheme.label("PEKAN LEMBAH  ·  24 JAM SEBELUM", 16, Color("ff8a7a")))
	var t := UiTheme.label("SEHARI\nSEBELUM", 92, UiTheme.INK, true)
	t.add_theme_constant_override("line_spacing", -18)
	t.add_theme_color_override("font_shadow_color", Color(0.25, 0.03, 0.02))
	t.add_theme_constant_override("shadow_offset_y", 5)
	v.add_child(t)
	v.add_child(UiTheme.label("Satu hari biasa. Kemudian makmal itu bocor.", 18, Color("d8d0c0")))
	var gap := Control.new()
	gap.custom_minimum_size = Vector2(0, 14)
	v.add_child(gap)
	v.add_child(UiTheme.button("Mula Permainan", func() -> void: show_screen("new"), true, 300))
	v.add_child(UiTheme.button("Tetapan", func() -> void: _open_settings("main"), false, 300))
	v.add_child(UiTheme.button("Kawalan", func() -> void: show_screen("controls"), false, 300))
	v.add_child(UiTheme.button("Keluar", func() -> void: quit_game.emit(), false, 300))


func _build_new() -> void:
	var s := _screen("new")
	var v := _center_panel(s, 640)
	v.add_child(UiTheme.label("DUNIA BAHARU", 30, UiTheme.INK, true))
	var modes := HBoxContainer.new()
	v.add_child(modes)
	var desc := UiTheme.label("", 15, UiTheme.DIM)
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc.custom_minimum_size = Vector2(580, 44)
	var info := {"survival": "Satu hari persediaan dari 07:00. Wabak bermula pagi hari ke-2. Satu nyawa.", "wabak": "Tiada hari persediaan: bermula pagi hari ke-2, wabak sudah merebak."}
	var group := ButtonGroup.new()
	for id: String in ["survival", "wabak"]:
		var b := Button.new()
		b.text = {"survival": "Survival", "wabak": "Wabak"}[id]
		b.toggle_mode = true
		b.button_group = group
		b.custom_minimum_size = Vector2(180, 44)
		b.button_pressed = id == _mode
		b.pressed.connect(func() -> void:
			_mode = id
			desc.text = info[id])
		modes.add_child(b)
	desc.text = info[_mode]
	v.add_child(desc)
	var row := HBoxContainer.new()
	v.add_child(row)
	row.add_child(UiTheme.label("Benih dunia", 16, UiTheme.DIM))
	_seed_edit = LineEdit.new()
	_seed_edit.text = "1"
	_seed_edit.custom_minimum_size = Vector2(140, 36)
	row.add_child(_seed_edit)
	row.add_child(UiTheme.label("(benih lain membina dunia baharu)", 14, UiTheme.DIM))
	var btns := HBoxContainer.new()
	btns.alignment = BoxContainer.ALIGNMENT_END
	v.add_child(btns)
	btns.add_child(UiTheme.button("Kembali", func() -> void: show_screen("main")))
	btns.add_child(UiTheme.button("Mula", func() -> void: start_game.emit(_mode, maxi(1, int(_seed_edit.text))), true, 160))


func _open_settings(back: String) -> void:
	_settings_back = back
	show_screen("settings")


func _option(parent: Control, label_t: String, key: String, items: Array) -> void:
	var h := HBoxContainer.new()
	parent.add_child(h)
	var l := UiTheme.label(label_t, 16)
	l.custom_minimum_size = Vector2(290, 0)
	h.add_child(l)
	var ob := OptionButton.new()
	ob.custom_minimum_size = Vector2(220, 36)
	for it: Array in items:
		ob.add_item(it[0])
	var cur: Variant = Settings.s.get(key)
	for k in items.size():
		if items[k][1] == cur:
			ob.select(k)
	ob.item_selected.connect(func(idx: int) -> void:
		Settings.set_value(key, items[idx][1])
		if key == "quality":
			_refresh_settings())
	h.add_child(ob)


func _slider(parent: Control, label_t: String, key: String, lo: float, hi: float, step: float) -> void:
	var h := HBoxContainer.new()
	parent.add_child(h)
	var l := UiTheme.label(label_t, 16)
	l.custom_minimum_size = Vector2(290, 0)
	h.add_child(l)
	var sl := HSlider.new()
	sl.min_value = lo
	sl.max_value = hi
	sl.step = step
	sl.value = float(Settings.s.get(key, lo))
	sl.custom_minimum_size = Vector2(220, 28)
	var vl := UiTheme.label("%d%%" % int(sl.value * 100.0), 15, UiTheme.DIM)
	sl.value_changed.connect(func(x: float) -> void:
		vl.text = "%d%%" % int(x * 100.0)
		Settings.set_value(key, x))
	h.add_child(sl)
	h.add_child(vl)


func _toggle(parent: Control, label_t: String, key: String) -> void:
	_option(parent, label_t, key, [["Mati", false], ["Hidup", true]])


var _settings_box: Control


func _build_settings() -> void:
	var s := _screen("settings")
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.add_child(cc)
	_settings_box = VBoxContainer.new()
	cc.add_child(_settings_box)
	_refresh_settings()


func _refresh_settings() -> void:
	for c in _settings_box.get_children():
		c.queue_free()
	_settings_box.add_child(UiTheme.label("TETAPAN", 30, UiTheme.INK, true))
	var tabs := TabContainer.new()
	tabs.custom_minimum_size = Vector2(640, 560)
	_settings_box.add_child(tabs)
	var gfx_scroll := ScrollContainer.new()
	gfx_scroll.name = "Grafik"
	tabs.add_child(gfx_scroll)
	var g := VBoxContainer.new()
	g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gfx_scroll.add_child(g)
	_option(g, "Kualiti", "quality", [["Rendah", "rendah"], ["Sederhana", "sederhana"], ["Tinggi", "tinggi"], ["Ultra", "ultra"]])
	_option(g, "Paparan", "window", [["Tetingkap", 0], ["Skrin penuh", 1], ["Tanpa bingkai", 2]])
	_option(g, "Resolusi", "res", [["1280x720", "1280x720"], ["1600x900", "1600x900"], ["1920x1080", "1920x1080"], ["2560x1440", "2560x1440"]])
	_option(g, "Skala render", "scale", [["50%", 0.5], ["67%", 0.67], ["75%", 0.75], ["100%", 1.0], ["125%", 1.25]])
	_option(g, "Penskalaan", "upscale", [["Bilinear", 0], ["FSR 1", 1], ["FSR 2", 2]])
	_option(g, "Anti-alias", "aa", [["Mati", 0], ["FXAA", 1], ["SMAA", 2], ["MSAA 4x + TAA", 3]])
	_option(g, "Bayang", "shadows", [["Mati", 0], ["Rendah", 1], ["Tinggi", 2], ["Ultra", 3]])
	_option(g, "Jarak bayang", "shadow_dist", [["50 m", 50.0], ["70 m", 70.0], ["90 m", 90.0], ["120 m", 120.0]])
	_toggle(g, "Oklusi ambien (SSAO)", "ssao")
	_toggle(g, "Pencahayaan tidak langsung (SSIL)", "ssil")
	_toggle(g, "Pantulan air / cermin (SSR)", "ssr")
	_toggle(g, "Pencahayaan global (SDFGI)", "sdfgi")
	_toggle(g, "Kabus volumetrik", "vfog")
	_toggle(g, "Cahaya berpendar (glow)", "glow")
	_option(g, "Ketumpatan rumput", "grass", [["Tiada", 0.0], ["Rendah", 0.25], ["Sederhana", 0.55], ["Tinggi", 0.8], ["Ultra", 1.0]])
	_toggle(g, "VSync", "vsync")
	_option(g, "Had FPS", "fps", [["30", 30], ["60", 60], ["120", 120], ["Tanpa had", 0]])
	_toggle(g, "Papar FPS", "show_fps")
	var a := VBoxContainer.new()
	a.name = "Bunyi"
	tabs.add_child(a)
	_slider(a, "Utama", "master", 0.0, 1.0, 0.05)
	_slider(a, "Muzik & ketegangan", "music", 0.0, 1.0, 0.05)
	_slider(a, "Kesan bunyi", "sfx", 0.0, 1.0, 0.05)
	_slider(a, "Ambien (hujan, angin, cengkerik)", "ambient", 0.0, 1.0, 0.05)
	var u := VBoxContainer.new()
	u.name = "Antara Muka"
	tabs.add_child(u)
	_option(u, "Saiz antara muka", "ui_scale", [["90%", 0.9], ["100%", 1.0], ["115%", 1.15], ["130%", 1.3]])
	var btns := HBoxContainer.new()
	btns.alignment = BoxContainer.ALIGNMENT_END
	_settings_box.add_child(btns)
	btns.add_child(UiTheme.button("Kembali", func() -> void: show_screen(_settings_back), true, 160))


func _build_controls() -> void:
	var s := _screen("controls")
	var v := _center_panel(s, 640)
	v.add_child(UiTheme.label("KAWALAN", 30, UiTheme.INK, true))
	var rows := [["W A S D", "Bergerak (ikut kamera)"], ["Tetikus", "Menghadap"], ["Klik kiri", "Serang"], ["Klik kanan / Space", "Tolak (jatuhkan, kemudian hentak kepala)"],
		["Shift", "Lari"], ["Ctrl", "Menyelinap"], ["E / Q / T", "Tindakan pertama, kedua, ketiga (pintu, tingkap, ambil)"], ["F", "Lampu suluh"],
		["M", "Peta dunia"], ["Z / X", "Putar kamera"], ["Roda tetikus", "Zum"], ["Esc", "Jeda"]]
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 24)
	grid.add_theme_constant_override("v_separation", 6)
	v.add_child(grid)
	for r: Array in rows:
		grid.add_child(UiTheme.label(r[0], 16, UiTheme.WARN))
		grid.add_child(UiTheme.label(r[1], 16))
	var btns := HBoxContainer.new()
	btns.alignment = BoxContainer.ALIGNMENT_END
	v.add_child(btns)
	btns.add_child(UiTheme.button("Kembali", func() -> void: show_screen(_settings_back if _settings_back == "pause" else "main"), true, 160))


func _build_pause() -> void:
	var s := _screen("pause")
	var v := _center_panel(s, 380)
	v.add_child(UiTheme.label("JEDA", 30, UiTheme.INK, true))
	v.add_child(UiTheme.button("Sambung", func() -> void: resume.emit(), true))
	v.add_child(UiTheme.button("Tersekat? Lepaskan diri", func() -> void: unstuck.emit()))
	v.add_child(UiTheme.button("Tetapan", func() -> void: _open_settings("pause")))
	v.add_child(UiTheme.button("Kawalan", func() -> void:
		_settings_back = "pause"
		show_screen("controls")))
	v.add_child(UiTheme.button("Menu Utama", func() -> void: to_menu.emit()))
	v.add_child(UiTheme.button("Keluar", func() -> void: quit_game.emit()))
	v.add_child(UiTheme.label("Satu nyawa: tiada simpanan dalam pusingan ini.", 14, UiTheme.DIM))


func _build_over() -> void:
	var s := _screen("over", 0.65)
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.add_child(cc)
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	cc.add_child(v)
	var k := UiTheme.label("KISAH ANDA BERAKHIR DI SINI", 16, Color("ff8a7a"))
	k.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(k)
	_over_l = UiTheme.label("", 64, Color("ff9a8a"), true)
	_over_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(_over_l)
	_over_stats = UiTheme.label("", 20)
	_over_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(_over_stats)
	var btns := HBoxContainer.new()
	btns.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_child(btns)
	btns.add_child(UiTheme.button("Main Semula", func() -> void: start_game.emit(_mode, maxi(1, int(_seed_edit.text))), true, 200))
	btns.add_child(UiTheme.button("Menu Utama", func() -> void: to_menu.emit(), false, 200))


## The end screen: what killed you and how long you lasted.
func show_over(cause: String, days: float, kills: int) -> void:
	_over_l.text = cause
	_over_stats.text = "%.1f hari bertahan   ·   %d zombie dibunuh" % [days, kills]
	show_screen("over")


# ---------------------------------------------------------------- world map
func _build_map() -> void:
	var s := _screen("map", 0.8)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.offset_left = 30
	v.offset_right = -30
	v.offset_top = 20
	v.offset_bottom = -20
	s.add_child(v)
	var top := HBoxContainer.new()
	v.add_child(top)
	top.add_child(UiTheme.label("PETA DUNIA", 28, UiTheme.INK, true))
	var hint := UiTheme.label("Klik kiri: letak penanda   ·   Klik kanan: buang penanda   ·   M / Esc: tutup", 15, UiTheme.DIM)
	hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	top.add_child(hint)
	map_view = Control.new()
	map_view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	map_view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	map_view.draw.connect(_draw_map)
	map_view.gui_input.connect(_map_input)
	v.add_child(map_view)


## Sets the map picture and the region names.
func set_map(img: Image, labels: Array) -> void:
	map_tex = ImageTexture.create_from_image(img)
	map_labels = labels


func _map_rect() -> Rect2:
	var sz := map_view.size
	var side := minf(sz.x, sz.y)
	return Rect2((sz.x - side) * 0.5, (sz.y - side) * 0.5, side, side)


func _to_map(p: Vector3) -> Vector2:
	var r := _map_rect()
	return r.position + Vector2((p.x + 768.0) / 1536.0, (p.z + 768.0) / 1536.0) * r.size.x


func _map_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed:
		var r := _map_rect()
		var mp: Vector2 = (e as InputEventMouseButton).position
		if not r.has_point(mp):
			return
		var w := Vector2((mp.x - r.position.x) / r.size.x * 1536.0 - 768.0, (mp.y - r.position.y) / r.size.y * 1536.0 - 768.0)
		if (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
			markers.append(w)
		elif (e as InputEventMouseButton).button_index == MOUSE_BUTTON_RIGHT and not markers.is_empty():
			var best := 0
			for k in markers.size():
				if markers[k].distance_to(w) < markers[best].distance_to(w):
					best = k
			markers.remove_at(best)
		map_view.queue_redraw()


func _draw_map() -> void:
	if map_tex == null:
		return
	var r := _map_rect()
	map_view.draw_texture_rect(map_tex, r, false)
	map_view.draw_rect(r, Color(1, 1, 1, 0.2), false, 2.0)
	for lb: Array in map_labels:
		var p := _to_map(lb[1])
		map_view.draw_string(UiTheme.title_font, p + Vector2(-110, 0), String(lb[0]).to_upper(), HORIZONTAL_ALIGNMENT_CENTER, 220, 15, Color(1, 1, 1, 0.9))
	for m in markers:
		var p2 := _to_map(Vector3(m.x, 0, m.y))
		map_view.draw_colored_polygon(PackedVector2Array([p2, p2 + Vector2(-6, -14), p2 + Vector2(6, -14)]), UiTheme.WARN)
	if Game.player:
		var pp := _to_map(Game.player.global_position)
		map_view.draw_circle(pp, 6.0, Color.WHITE)
		map_view.draw_circle(pp, 3.5, UiTheme.BLOOD)
		if Game.world and Game.world.player_home:
			var hp := _to_map(Game.world.player_home.global_position)
			map_view.draw_rect(Rect2(hp - Vector2(5, 5), Vector2(10, 10)), UiTheme.GOOD, false, 2.0)
			map_view.draw_string(UiTheme.body_font, hp + Vector2(8, 5), "Rumah", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, UiTheme.GOOD)
