extends Node
## Boot and game flow: builds the world behind a loading screen, shows the main menu over it,
## starts, pauses and ends games, drives the isometric camera, the cut-away view and streaming.
## Command-line options after `--`: --autoplay, --mode=wabak, --hour=H, --weather=hujan,
## --zoom=M, --angle=DEG, --seed=N, --zombies-here (test: spawn a group by the player).

const ELEV := deg_to_rad(38.0)
## How far the camera sits from what it looks at (orthographic: only fog, shadows and clipping care).
const CAM_DIST := 70.0

var world: WorldGen
var day_night: DayNight
var director: ZombieDirector
var hud: Hud
var menus: Menus
var cam: Camera3D
var listener: AudioListener3D
var cam_angle := PI * 0.25
var cam_angle_target := PI * 0.25
var zoom := 24.0
var zoom_target := 24.0
var cam_focus := Vector3.ZERO
var world_seed := 1
var world_used := false
var _stream_t := 0.0
var _death_t := -1.0
var _menu_t := 0.0
var _args: Dictionary = {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=")
		_args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	_setup_input()
	zoom = Tune.v("cam_zoom_m")
	zoom_target = zoom
	if _args.has("zoom"):
		zoom = float(_args.zoom)
		zoom_target = zoom
	if _args.has("angle"):
		cam_angle = deg_to_rad(float(_args.angle))
		cam_angle_target = cam_angle
	menus = Menus.new()
	add_child(menus)
	menus.start_game.connect(_on_start)
	menus.resume.connect(_resume)
	menus.to_menu.connect(_to_menu)
	menus.quit_game.connect(func() -> void: get_tree().quit())
	menus.unstuck.connect(func() -> void:
		if Game.player:
			(Game.player as Player).unstuck()
		_resume())
	cam = Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = zoom
	cam.near = 1.0
	cam.far = 500.0
	add_child(cam)
	cam.make_current()
	Game.camera = cam
	listener = AudioListener3D.new()
	add_child(listener)
	listener.make_current()
	day_night = DayNight.new()
	day_night.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(day_night)
	Settings.apply()
	world_seed = int(_args.get("seed", "1"))
	await _build_world(world_seed)
	if _args.has("autoplay"):
		_on_start(String(_args.get("mode", "survival")), world_seed)
	else:
		_to_menu()
	if _args.has("screen"):
		await get_tree().create_timer(1.0).timeout
		if String(_args.screen) == "map":
			get_tree().paused = true
		menus.show_screen(String(_args.screen))
	if _args.has("shot"):
		# test hook: wait, save what is on screen, quit
		await get_tree().create_timer(float(_args.get("shot-after", "6")), true, false, true).timeout
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(String(_args.shot))
		print("SHOT ", _args.shot)
		get_tree().quit()


func _setup_input() -> void:
	var keys := {
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT], "move_up": [KEY_W, KEY_UP], "move_down": [KEY_S, KEY_DOWN],
		"run": [KEY_SHIFT], "sneak": [KEY_CTRL, KEY_C], "act_1": [KEY_E], "act_2": [KEY_Q], "act_3": [KEY_T], "flashlight": [KEY_F],
		"map": [KEY_M], "cam_left": [KEY_Z], "cam_right": [KEY_X], "pause": [KEY_ESCAPE, KEY_P], "shove": [KEY_SPACE],
	}
	for action: String in keys.keys():
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for k: int in keys[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = k
			InputMap.action_add_event(action, ev)
	for spec: Array in [["attack", MOUSE_BUTTON_LEFT], ["shove", MOUSE_BUTTON_RIGHT]]:
		if not InputMap.has_action(spec[0]):
			InputMap.add_action(spec[0])
		var mb := InputEventMouseButton.new()
		mb.button_index = spec[1]
		InputMap.action_add_event(spec[0], mb)
	# gamepad (partial): left stick moves, triggers fight, face buttons act
	var pads := {"attack": JOY_BUTTON_RIGHT_SHOULDER, "shove": JOY_BUTTON_B, "act_1": JOY_BUTTON_A, "act_2": JOY_BUTTON_X, "act_3": JOY_BUTTON_Y,
		"pause": JOY_BUTTON_START, "map": JOY_BUTTON_BACK, "cam_left": JOY_BUTTON_DPAD_LEFT, "cam_right": JOY_BUTTON_DPAD_RIGHT, "run": JOY_BUTTON_LEFT_STICK, "flashlight": JOY_BUTTON_DPAD_UP}
	for action: String in pads.keys():
		var jb := InputEventJoypadButton.new()
		jb.button_index = pads[action]
		InputMap.action_add_event(action, jb)
	for spec2: Array in [["move_left", JOY_AXIS_LEFT_X, -1.0], ["move_right", JOY_AXIS_LEFT_X, 1.0], ["move_up", JOY_AXIS_LEFT_Y, -1.0], ["move_down", JOY_AXIS_LEFT_Y, 1.0]]:
		var jm := InputEventJoypadMotion.new()
		jm.axis = spec2[1]
		jm.axis_value = spec2[2]
		InputMap.action_add_event(spec2[0], jm)


func _build_world(seed_v: int) -> void:
	menus.show_screen("loading")
	if world:
		world.queue_free()
		await get_tree().process_frame
	if hud:
		hud.queue_free()
		hud = null
	world = WorldGen.new()
	add_child(world)
	world.set_meta("day_night", day_night)
	Game.world = world
	await world.generate(seed_v, func(f: float, t: String) -> void: menus.set_loading(f, t))
	world.process_mode = Node.PROCESS_MODE_PAUSABLE
	if director:
		director.queue_free()
	director = ZombieDirector.new()
	director.world = world
	director.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(director)
	menus.set_map(world.map_image, world.map_labels())
	world_seed = seed_v
	world_used = false


func _to_menu() -> void:
	get_tree().paused = false
	Game.running = false
	if Game.player:
		Game.player.queue_free()
		Game.player = null
	if hud:
		hud.visible = false
	Game.time = 18.7
	day_night.forced = "hujan"
	day_night.reset("hujan")
	Game.weather.wet = 0.8
	cam_focus = Vector3(0, 2, 0)
	menus.show_screen("main")
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _on_start(mode: String, seed_v: int) -> void:
	get_tree().paused = false
	if seed_v != world_seed or world_used:
		await _build_world(seed_v)
	world_used = true
	Game.mode = mode
	zoom_target = float(_args.get("zoom", str(Tune.v("cam_zoom_m"))))
	zoom = zoom_target
	Game.time = Tune.v("start_hour") if mode == "survival" else Tune.v("outbreak_hour") + 1.0
	if _args.has("hour"):
		Game.time = float(_args.hour) + (24.0 if Game.time >= 24.0 and float(_args.hour) < 24.0 else 0.0)
	Game.kills = 0
	Game.start_time = Game.time
	day_night.forced = String(_args.get("weather", ""))
	day_night.reset("cerah" if day_night.forced == "" else day_night.forced)
	director.reset(seed_v)
	if Game.player:
		Game.player.queue_free()
	var p := Player.new()
	world.add_child(p)
	p.global_position = world.player_spawn
	Game.player = p
	p.hurt.connect(func(a: float) -> void:
		if hud:
			hud.flash_hurt(a))
	if mode == "wabak":
		p.equip_weapon("kayu_besbol", p.global_position)
	if hud == null:
		hud = Hud.new()
		add_child(hud)
		hud.process_mode = Node.PROCESS_MODE_PAUSABLE
	hud.visible = true
	hud.set_map(world.map_image)
	Game.running = true
	_death_t = -1.0
	if not Game.player_died.is_connected(_on_died):
		Game.player_died.connect(_on_died)
	if _args.has("pos"):
		var xz := String(_args.pos).split(",")
		p.global_position = Vector3(float(xz[0]), world.height(float(xz[0]), float(xz[1])) + 0.3, float(xz[1]))
	cam_focus = p.global_position
	menus.show_screen("")
	world.stream(p.global_position)
	Game.say("Hari %d, %02d:00. %s" % [Game.day(), int(Game.hour()), "Hari yang biasa di Pekan Lembah." if mode == "survival" else "Pekan Lembah sudah jatuh."], "info")
	if _args.has("zombies-here"):
		Game.time = maxf(Game.time, Tune.v("outbreak_hour") + 0.5)
		await get_tree().create_timer(1.5).timeout
		for k in 6:
			var a := k / 6.0 * TAU
			director._spawn(p.global_position + Vector3(cos(a) * 7.0, 0, sin(a) * 7.0), "pekan")
		if _args.has("kill-test"):
			await get_tree().create_timer(2.5).timeout
			var n := 0
			for z in get_tree().get_nodes_in_group("zombie"):
				if n < 3 and z.global_position.distance_to(p.global_position) < 12.0:
					z.take_hit(999.0, (z.global_position - p.global_position).normalized(), 0.0, 1.0, n == 0, p)
					n += 1
			print("KILLTEST killed ", n, " corpses ", get_tree().get_nodes_in_group("corpse").size())
		if _args.has("debug-zombies"):
			for t in 6:
				await get_tree().create_timer(1.5).timeout
				for z in get_tree().get_nodes_in_group("zombie"):
					print("Z ", z.state, " d=", snappedf(z.global_position.distance_to(p.global_position), 0.1), " vel=", z.velocity.snapped(Vector3.ONE * 0.1), " next=", z._agent.get_next_path_position().snapped(Vector3.ONE * 0.1), " pos=", z.global_position.snapped(Vector3.ONE * 0.1), " p=", p.global_position.snapped(Vector3.ONE * 0.1), " rot=", snappedf(z.rig.rotation.y, 0.1))


func _on_died(cause: String) -> void:
	_death_t = 3.5
	menus.set_meta("cause", cause)


func _resume() -> void:
	get_tree().paused = false
	menus.show_screen("")


func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP:
			zoom_target = clampf(zoom_target - 2.0, Tune.v("cam_zoom_min_m"), Tune.v("cam_zoom_max_m"))
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			zoom_target = clampf(zoom_target + 2.0, Tune.v("cam_zoom_min_m"), Tune.v("cam_zoom_max_m"))
	if not Game.running:
		return
	if e.is_action_pressed("pause"):
		var cur := menus.current()
		if cur == "map":
			menus.show_screen("")
			get_tree().paused = false
		elif cur == "" and Game.player and (Game.player as Player).alive:
			get_tree().paused = true
			menus.show_screen("pause")
		elif cur == "pause":
			_resume()
	elif e.is_action_pressed("map"):
		if menus.current() == "map":
			_resume()
		elif menus.current() == "":
			get_tree().paused = true
			menus.show_screen("map")
	elif e.is_action_pressed("cam_left"):
		cam_angle_target += PI * 0.5
	elif e.is_action_pressed("cam_right"):
		cam_angle_target -= PI * 0.5


func _process(delta: float) -> void:
	if world == null:
		return
	var paused := get_tree().paused
	if Game.running and not paused:
		Game.time += delta / Tune.v("hour_seconds")
	if not Game.running:
		_menu_t += delta
		cam_angle_target = PI * 0.25 + _menu_t * 0.04
		cam_angle = cam_angle_target
		zoom_target = 42.0
		cam_focus = Vector3(sin(_menu_t * 0.05) * 30.0, 4.0, 10.0)
	elif Game.player and (Game.player as Player).alive:
		cam_focus = cam_focus.lerp((Game.player as Node3D).global_position + Vector3(0, 0.6, 0), minf(1.0, delta * Tune.v("cam_follow")))
	_camera(delta)
	if hud:
		hud.visible = Game.running and menus.current() == ""
	if Game.player and Game.running:
		var pp: Vector3 = (Game.player as Node3D).global_position
		listener.global_position = pp + Vector3(0, 1.6, 0)
		listener.global_basis = Basis(Vector3.UP, cam_angle)
		_stream_t -= delta
		if _stream_t <= 0.0:
			_stream_t = 0.5
			world.stream(pp)
			_region_toast(pp)
			var hunting := 0
			for z in get_tree().get_nodes_in_group("zombie"):
				if z.state == "chase" and z.global_position.distance_to(pp) < 30.0:
					hunting += 1
			Sound.set_tension(hunting / 4.0)
		_cutaway(pp)
	if _death_t > 0.0:
		_death_t -= delta
		if _death_t <= 0.0:
			Game.running = false
			menus.show_over(String(menus.get_meta("cause", "Mati")), (Game.time - Game.start_time) / 24.0, Game.kills)


func _camera(delta: float) -> void:
	cam_angle = lerp_angle(cam_angle, cam_angle_target, minf(1.0, delta * 7.0))
	zoom = lerpf(zoom, zoom_target, minf(1.0, delta * 8.0))
	var d := CAM_DIST
	var off := Vector3(sin(cam_angle) * cos(ELEV), sin(ELEV), cos(cam_angle) * cos(ELEV)) * d
	cam.global_position = cam_focus + off
	cam.look_at(cam_focus, Vector3.UP)
	cam.size = zoom


var _cut_b: Building = null
var _hidden: Array[Building] = []


func _cutaway(pp: Vector3) -> void:
	var inside: Building = world.building_at(pp)
	if inside != _cut_b:
		if _cut_b and is_instance_valid(_cut_b):
			_cut_b.set_cut(false)
		_cut_b = inside
		if inside:
			inside.set_cut(true)
	# buildings between the camera and the player lose their roof and upper floors
	var toward := Vector2(sin(cam_angle), cos(cam_angle))
	var now: Array[Building] = []
	for b in world.buildings_near(pp, 26.0):
		if b == inside:
			continue
		var r := b.rect().grow(0.5)
		for s in [1.5, 4.0, 7.0, 10.0, 14.0]:
			var q: Vector2 = Vector2(pp.x, pp.z) + toward * float(s)
			if r.has_point(q):
				now.append(b)
				break
	for b in _hidden:
		if is_instance_valid(b) and not now.has(b):
			b.set_hidden_for_view(false)
	for b in now:
		b.set_hidden_for_view(true)
	_hidden = now


func _region_toast(pp: Vector3) -> void:
	var r := director.region_at(pp)
	if r != hud.region_now:
		hud.region_now = r
		if world.regions.has(r):
			hud.show_toast(world.regions[r].name)
