class_name UiTheme
extends RefCounted
## The interface look: dark translucent panels, warm off-white text, blood-red accent,
## toxic-green for the virus. One Theme for every screen.

const BG := Color(0.05, 0.06, 0.07, 0.86)
const BG_SOLID := Color(0.07, 0.08, 0.09, 0.97)
const LINE := Color(1, 1, 1, 0.09)
const INK := Color("e8e2d4")
const DIM := Color("a8a296")
const BLOOD := Color("b3281e")
const BLOOD_HI := Color("d8453a")
const TOXIC := Color("7aff5a")
const WARN := Color("e8c83a")
const GOOD := Color("7fdc7a")

static var _theme: Theme
static var body_font: SystemFont
static var title_font: SystemFont


static func box(bg: Color, radius := 6, border := LINE, pad := 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.border_color = border
	s.set_border_width_all(1)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = pad * 0.6
	s.content_margin_bottom = pad * 0.6
	s.shadow_color = Color(0, 0, 0, 0.35)
	s.shadow_size = 6
	return s


## The shared Theme (built once).
static func get_theme() -> Theme:
	if _theme:
		return _theme
	body_font = SystemFont.new()
	body_font.font_names = PackedStringArray(["Inter", "Noto Sans", "DejaVu Sans", "Liberation Sans", "Arial", "Sans-Serif"])
	body_font.antialiasing = TextServer.FONT_ANTIALIASING_GRAY
	title_font = SystemFont.new()
	title_font.font_names = PackedStringArray(["Impact", "Bebas Neue", "Oswald", "DejaVu Sans Condensed", "DejaVu Sans", "Sans-Serif"])
	title_font.font_weight = 800
	var t := Theme.new()
	t.default_font = body_font
	t.default_font_size = 16
	t.set_color("font_color", "Label", INK)
	t.set_stylebox("panel", "PanelContainer", box(BG))
	t.set_stylebox("panel", "Panel", box(BG))
	for st in ["normal", "hover", "pressed", "focus", "disabled"]:
		var c := Color(0.13, 0.15, 0.16, 0.95)
		var b := Color(0.25, 0.27, 0.29)
		if st == "hover":
			c = Color(0.18, 0.2, 0.22, 0.97)
			b = Color(0.4, 0.42, 0.44)
		elif st == "pressed":
			c = BLOOD
			b = BLOOD_HI
		elif st == "focus":
			c = Color(0, 0, 0, 0)
			b = WARN
		elif st == "disabled":
			c = Color(0.1, 0.1, 0.1, 0.6)
		var sb := box(c, 5, b, 14)
		sb.shadow_size = 0
		for cls in ["Button", "OptionButton", "CheckBox", "CheckButton"]:
			t.set_stylebox(st, cls, sb)
	for cls in ["Button", "OptionButton", "CheckBox", "CheckButton"]:
		t.set_color("font_color", cls, INK)
		t.set_color("font_hover_color", cls, Color.WHITE)
		t.set_color("font_pressed_color", cls, Color.WHITE)
		t.set_color("font_disabled_color", cls, DIM)
		t.set_font_size("font_size", cls, 16)
	t.set_stylebox("panel", "PopupMenu", box(BG_SOLID))
	t.set_stylebox("hover", "PopupMenu", box(BLOOD, 3))
	t.set_color("font_color", "PopupMenu", INK)
	var slider := StyleBoxFlat.new()
	slider.bg_color = Color(1, 1, 1, 0.12)
	slider.set_corner_radius_all(3)
	slider.content_margin_top = 3
	slider.content_margin_bottom = 3
	t.set_stylebox("slider", "HSlider", slider)
	var fill := slider.duplicate() as StyleBoxFlat
	fill.bg_color = BLOOD
	t.set_stylebox("grabber_area", "HSlider", fill)
	t.set_stylebox("grabber_area_highlight", "HSlider", fill)
	var pb := StyleBoxFlat.new()
	pb.bg_color = Color(1, 1, 1, 0.1)
	pb.set_corner_radius_all(4)
	t.set_stylebox("background", "ProgressBar", pb)
	var pf := pb.duplicate() as StyleBoxFlat
	pf.bg_color = BLOOD
	t.set_stylebox("fill", "ProgressBar", pf)
	t.set_stylebox("panel", "TabContainer", box(BG_SOLID, 6, LINE, 14))
	t.set_stylebox("tab_selected", "TabContainer", box(BLOOD, 4, BLOOD_HI, 12))
	t.set_stylebox("tab_unselected", "TabContainer", box(Color(0.12, 0.13, 0.14), 4, LINE, 12))
	t.set_stylebox("tab_hovered", "TabContainer", box(Color(0.2, 0.21, 0.23), 4, LINE, 12))
	t.set_color("font_selected_color", "TabContainer", Color.WHITE)
	t.set_color("font_unselected_color", "TabContainer", DIM)
	t.set_stylebox("normal", "LineEdit", box(Color(0.03, 0.03, 0.04, 0.9), 4, Color(0.3, 0.3, 0.32), 8))
	t.set_stylebox("focus", "LineEdit", box(Color(0.03, 0.03, 0.04, 0.9), 4, WARN, 8))
	t.set_color("font_color", "LineEdit", INK)
	t.set_constant("separation", "VBoxContainer", 8)
	t.set_constant("separation", "HBoxContainer", 8)
	_theme = t
	return t


## A label with a size and colour.
static func label(text: String, size := 16, color := INK, title := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if title:
		l.add_theme_font_override("font", title_font)
	return l


## A button that calls fn when pressed.
static func button(text: String, fn: Callable, primary := false, min_w := 0.0) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(min_w, 40)
	b.pressed.connect(func() -> void:
		Sound.play_ui("click", 0.6)
		fn.call())
	if primary:
		var sb := box(BLOOD, 5, BLOOD_HI, 14)
		sb.shadow_size = 0
		b.add_theme_stylebox_override("normal", sb)
		var sh := box(BLOOD_HI, 5, Color("ff7a6a"), 14)
		sh.shadow_size = 0
		b.add_theme_stylebox_override("hover", sh)
	return b
