extends Node3D
## Sound made in code at start-up: footsteps, blows, glass, doors, groans, thunder, and looping
## beds for rain, wind, crickets and a tension drone. Positional sounds play from a pool.

const RATE := 22050

var bank: Dictionary = {}
var _pool: Array[AudioStreamPlayer3D] = []
var _pi := 0
var _ui: Array[AudioStreamPlayer] = []
var _loops: Dictionary = {}
var _rng := RandomNumberGenerator.new()
var _bird_t := 0.0
var _tension := 0.0


func _ready() -> void:
	for bus: String in ["Music", "SFX", "Ambient"]:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			var i := AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, bus)
			AudioServer.set_bus_send(i, "Master")
	_rng.seed = 77
	_build_bank()
	for k in 24:
		var p := AudioStreamPlayer3D.new()
		p.bus = "SFX"
		p.max_distance = 60.0
		p.unit_size = 6.0
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
		add_child(p)
		_pool.append(p)
	for k in 4:
		var u := AudioStreamPlayer.new()
		u.bus = "SFX"
		add_child(u)
		_ui.append(u)
	for name_id: String in ["rain", "wind", "crickets", "drone"]:
		var lp := AudioStreamPlayer.new()
		lp.stream = bank[name_id]
		lp.bus = "Music" if name_id == "drone" else "Ambient"
		lp.volume_db = -80.0
		add_child(lp)
		lp.play()
		_loops[name_id] = lp


# ---------------------------------------------------------------- synthesis
func _noise() -> float:
	return _rng.randf() * 2.0 - 1.0


func _wav(samples: PackedFloat32Array, loop := false) -> AudioStreamWAV:
	var data := PackedByteArray()
	data.resize(samples.size() * 2)
	for k in samples.size():
		data.encode_s16(k * 2, int(clampf(samples[k], -1.0, 1.0) * 32000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.data = data
	if loop:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = samples.size()
	return w


## Filtered noise with an attack/decay envelope. lp: 0..1 low-pass amount (higher = darker).
func _hit(dur: float, lp: float, tone_f: float, tone_amt: float, decay: float) -> PackedFloat32Array:
	var n := int(dur * RATE)
	var out := PackedFloat32Array()
	out.resize(n)
	var y := 0.0
	for k in n:
		var t := float(k) / RATE
		y += (_noise() - y) * (1.0 - lp)
		var env := exp(-t * decay) * minf(1.0, t * 400.0)
		var tn := sin(TAU * tone_f * t * (1.0 - t * 0.6)) * tone_amt if tone_f > 0.0 else 0.0
		out[k] = (y * (1.0 - tone_amt) + tn) * env
	return out


func _mix(a: PackedFloat32Array, b: PackedFloat32Array, offset := 0, gain := 1.0) -> PackedFloat32Array:
	var out := a.duplicate()
	if out.size() < b.size() + offset:
		out.resize(b.size() + offset)
	for k in b.size():
		out[k + offset] += b[k] * gain
	return out


func _groan(base: float, dur: float, screech := false) -> PackedFloat32Array:
	var n := int(dur * RATE)
	var out := PackedFloat32Array()
	out.resize(n)
	var ph := 0.0
	var f1 := 0.0
	var f2 := 0.0
	for k in n:
		var t := float(k) / RATE
		var f := base * (1.0 - t / dur * 0.25) + sin(t * 30.0) * base * 0.05
		if screech:
			f = base * (1.0 + sin(t / dur * PI) * 0.6)
		ph += f / RATE
		var saw := fmod(ph, 1.0) * 2.0 - 1.0
		saw += _noise() * (0.35 if screech else 0.15)
		f1 += (saw - f1) * 0.18
		f2 += (f1 - f2) * 0.3
		var env := sin(clampf(t / dur, 0.0, 1.0) * PI)
		out[k] = (f1 - f2 * 0.6) * env * 0.9
	return out


func _loop_noise(dur: float, lp: float, gain: float) -> PackedFloat32Array:
	var n := int(dur * RATE)
	var out := PackedFloat32Array()
	out.resize(n)
	var y := 0.0
	for k in n:
		y += (_noise() - y) * (1.0 - lp)
		out[k] = y * gain
	# crossfade the ends so the loop does not click
	var fade := int(0.1 * RATE)
	for k in fade:
		var a := float(k) / fade
		out[k] = out[k] * a + out[n - fade + k] * (1.0 - a)
	return out


func _build_bank() -> void:
	bank["step"] = _wav(_hit(0.07, 0.6, 0, 0.0, 60.0))
	bank["step_wood"] = _wav(_hit(0.08, 0.85, 140.0, 0.4, 55.0))
	bank["step_wet"] = _wav(_hit(0.1, 0.3, 0, 0.0, 40.0))
	bank["swing"] = _wav(_hit(0.2, 0.45, 0, 0.0, 14.0))
	bank["hit_flesh"] = _wav(_mix(_hit(0.16, 0.8, 110.0, 0.55, 25.0), _hit(0.12, 0.2, 0, 0.0, 30.0), 400, 0.4))
	bank["hit_metal"] = _wav(_mix(_hit(0.5, 0.2, 820.0, 0.6, 7.0), _hit(0.4, 0.1, 1240.0, 0.5, 9.0), 0, 0.4))
	bank["bash_wood"] = _wav(_hit(0.22, 0.88, 90.0, 0.5, 18.0))
	var br := _hit(0.6, 0.7, 0, 0.0, 6.0)
	for k in 5:
		br = _mix(br, _hit(0.1, 0.5, 300.0 + k * 90.0, 0.3, 30.0), int(_rng.randf() * 0.4 * RATE), 0.6)
	bank["break_wood"] = _wav(br)
	var gl := _hit(0.35, 0.05, 0, 0.0, 9.0)
	for k in 7:
		gl = _mix(gl, _hit(0.14, 0.0, 3000.0 + _rng.randf() * 3000.0, 0.8, 25.0), int(_rng.randf() * 0.3 * RATE), 0.35)
	bank["glass"] = _wav(gl)
	bank["door_open"] = _wav(_mix(_hit(0.3, 0.85, 220.0, 0.2, 9.0), _hit(0.08, 0.6, 0, 0.0, 40.0), 0, 0.3))
	bank["door_close"] = _wav(_hit(0.2, 0.9, 120.0, 0.5, 20.0))
	bank["door_locked"] = _wav(_hit(0.12, 0.3, 900.0, 0.5, 30.0))
	bank["click"] = _wav(_hit(0.04, 0.2, 1800.0, 0.6, 80.0))
	bank["window_slide"] = _wav(_hit(0.35, 0.5, 0, 0.0, 6.0))
	bank["climb"] = _wav(_hit(0.4, 0.7, 0, 0.0, 6.0))
	bank["hammer"] = _wav(_mix(_hit(0.1, 0.3, 1600.0, 0.5, 40.0), _hit(0.12, 0.85, 180.0, 0.5, 25.0)))
	bank["pickup"] = _wav(_hit(0.08, 0.3, 900.0, 0.7, 30.0))
	bank["hurt"] = _wav(_mix(_hit(0.2, 0.7, 220.0, 0.4, 14.0), _groan(220.0, 0.25), 0, 0.4))
	bank["groan"] = _wav(_groan(95.0, 1.4))
	bank["groan2"] = _wav(_groan(78.0, 1.7))
	bank["shriek"] = _wav(_groan(380.0, 0.9, true))
	bank["thunder"] = _wav(_hit(3.5, 0.985, 0, 0.0, 1.2))
	bank["rain"] = _wav(_loop_noise(2.0, 0.55, 0.5), true)
	bank["wind"] = _wav(_loop_noise(3.0, 0.97, 1.6), true)
	var cr := PackedFloat32Array()
	cr.resize(int(2.0 * RATE))
	for k in cr.size():
		var t := float(k) / RATE
		var chirp := 1.0 if fmod(t * 7.0, 1.0) < 0.35 and fmod(t, 0.9) < 0.5 else 0.0
		cr[k] = sin(TAU * 4600.0 * t) * chirp * 0.08
	bank["crickets"] = _wav(cr, true)
	var dr := PackedFloat32Array()
	dr.resize(int(6.0 * RATE))
	var lpv := 0.0
	for k in dr.size():
		var t := float(k) / RATE
		var s := 0.0
		for f in [41.2, 41.7, 61.7, 82.4]:
			s += fmod(t * f, 1.0) * 2.0 - 1.0
		lpv += (s * 0.2 - lpv) * (0.02 + 0.01 * sin(t * TAU / 6.0))
		dr[k] = lpv
	bank["drone"] = _wav(dr, true)
	var bd := PackedFloat32Array()
	bd.resize(int(0.6 * RATE))
	for k in bd.size():
		var t := float(k) / RATE
		var on := fmod(t, 0.12) < 0.07
		bd[k] = sin(TAU * (2600.0 + sin(t * 60.0) * 500.0) * t) * (0.12 if on else 0.0) * exp(-t * 2.0)
	bank["bird"] = _wav(bd)


# ---------------------------------------------------------------- playback
## Plays a bank sound at a world position. vol: 0..1.
func play_at(name_id: String, pos: Vector3, vol := 1.0) -> void:
	if name_id == "groan" and _rng.randf() < 0.5:
		name_id = "groan2"
	if not bank.has(name_id):
		return
	var p := _pool[_pi % _pool.size()]
	_pi += 1
	p.stream = bank[name_id]
	p.global_position = pos
	p.volume_db = linear_to_db(maxf(0.001, vol))
	p.pitch_scale = _rng.randf_range(0.9, 1.1)
	p.play()


## Plays a bank sound without position (interface, thunder).
func play_ui(name_id: String, vol := 1.0) -> void:
	if not bank.has(name_id):
		return
	for u in _ui:
		if not u.playing:
			u.stream = bank[name_id]
			u.volume_db = linear_to_db(maxf(0.001, vol))
			u.play()
			return


## How tense it is (0..1): the drone rises with nearby hunters.
func set_tension(t: float) -> void:
	_tension = clampf(t, 0.0, 1.0)


## Weather and time of day beds. indoors muffles the rain.
func set_ambient(rain: float, wind: float, night: bool, indoors: bool) -> void:
	var lv := func(x: float) -> float: return linear_to_db(maxf(0.0001, x))
	(_loops.rain as AudioStreamPlayer).volume_db = lv.call(rain * (0.35 if indoors else 0.8))
	(_loops.wind as AudioStreamPlayer).volume_db = lv.call(0.1 + wind * 0.5)
	(_loops.crickets as AudioStreamPlayer).volume_db = lv.call(0.5 if night and rain < 0.3 and not indoors else 0.0)
	var dr: AudioStreamPlayer = _loops.drone
	dr.volume_db = lerpf(dr.volume_db, lv.call(0.12 + _tension * 0.7 + (0.15 if night else 0.0)), 0.02)


func _process(delta: float) -> void:
	_bird_t -= delta
	if _bird_t <= 0.0:
		_bird_t = _rng.randf_range(1.5, 6.0)
		if Game.player and Game.darkness < 0.4 and float(Game.weather.rain) < 0.3 and not Game.outbreak():
			var pp: Vector3 = Game.player.global_position
			play_at("bird", pp + Vector3(_rng.randf_range(-25, 25), 6, _rng.randf_range(-25, 25)), 0.6)
