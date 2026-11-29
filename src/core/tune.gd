extends Node
## Tuning values from assets/data/game_tuning.json. Every gameplay number is read through here.

const PATH := "res://assets/data/game_tuning.json"
var _values: Dictionary = {}


func _init() -> void:
	load_file(PATH)


## Loads (or reloads) a tuning file. Unknown keys read as 0.
func load_file(path: String) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("Tune: cannot open %s" % path)
		return
	var data: Variant = JSON.parse_string(f.get_as_text())
	if data is Dictionary:
		_values = data
	else:
		push_error("Tune: %s is not a JSON object" % path)


## A float tuning value.
func v(key: String) -> float:
	if not _values.has(key):
		push_warning("Tune: missing key %s" % key)
		return 0.0
	return float(_values[key])


## An integer tuning value.
func i(key: String) -> int:
	return int(v(key))
