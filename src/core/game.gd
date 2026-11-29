extends Node
## The running game's shared state: clock, weather, noises, references to the world and player.
## Systems read it; main.gd owns the lifecycle (new game, pause, death).

signal noise_made(pos: Vector3, radius: float, source: Node)
signal message(text: String, kind: String)
signal player_died(cause: String)

## Game hours since day 1 00:00.
var time := 7.0
var paused := false
var running := false
var mode := "survival"
var seed_value := 1
var rng := RandomNumberGenerator.new()
var world: Node3D = null
var player: Node3D = null
var camera: Camera3D = null
var terrain: RefCounted = null
## Weather: kind name plus 0..1 levels the renderer and AI read.
var weather := {"kind": "cerah", "cloud": 0.05, "rain": 0.0, "fog": 0.05, "storm": 0.0, "wet": 0.0, "wind": 0.2, "lightning": 0.0}
var darkness := 0.0
var kills := 0
var start_time := 7.0
## Recent noises: [{pos, radius, source, t}], kept for 0.3 s so every listener hears them.
var noises: Array[Dictionary] = []


## Day number starting at 1.
func day() -> int:
	return int(floor(time / 24.0)) + 1


## Hour of the day, 0..24.
func hour() -> float:
	return fmod(time, 24.0)


## True once the outbreak has begun (people turn from day 2).
func outbreak() -> bool:
	return time >= Tune.v("outbreak_hour") or mode == "wabak"


## Records a noise at pos that carries radius metres (less in rain).
func make_noise(pos: Vector3, radius: float, source: Node = null) -> void:
	var r := radius * (1.0 - float(weather.rain) * (1.0 - Tune.v("rain_noise_mul")))
	noises.append({"pos": pos, "radius": r, "source": source, "t": 0.3})
	noise_made.emit(pos, r, source)


## Sends a line to the on-screen log. kind: info, good, warn, bad.
func say(text: String, kind := "info") -> void:
	message.emit(text, kind)


func _physics_process(delta: float) -> void:
	for k in range(noises.size() - 1, -1, -1):
		noises[k].t = float(noises[k].t) - delta
		if float(noises[k].t) <= 0.0:
			noises.remove_at(k)
