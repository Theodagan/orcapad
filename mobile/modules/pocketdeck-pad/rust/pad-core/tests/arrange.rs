//! Arranging a wheel: what a wrong answer here would do (lose an entry for good, run one while it is being edited,
//! leave a wheel that cannot be closed).

use pad_core::navigation::{Arrangement, WheelItem, MIN_ENTRIES};
use pad_core::PadCore;
use serde_json::{json, Value};

fn item(id: &str) -> Value {
    json!({ "id": id, "label": id, "kind": "shortcut" })
}

fn passing(id: &str) -> Value {
    json!({ "id": id, "label": id, "kind": "session", "transient": true })
}

fn items(entries: &[Value]) -> Vec<WheelItem> {
    entries.iter().map(|e| serde_json::from_value(e.clone()).unwrap()).collect()
}

fn ids(items: &[WheelItem]) -> Vec<&str> {
    items.iter().map(|i| i.id.as_str()).collect()
}

#[test]
fn no_sequence_of_edits_loses_or_repeats_an_entry() {
    let all = items(&["a", "b", "c", "d", "e"].map(item));
    let mut arranged = Arrangement::default();
    let mut seed = 7_usize;
    let mut next = |n: usize| {
        seed = seed.wrapping_mul(1_103_515_245).wrapping_add(12_345) % 2_147_483_648;
        (seed >> 16) % n
    };
    let mut hidden: Vec<String> = vec![];
    for _ in 0..500 {
        let shown = arranged.ring(&all, true);
        let at = next(shown.len());
        match next(4) {
            0 => {
                arranged.shift(&shown, at, if next(2) == 0 { -1 } else { 1 });
            }
            1 => arranged.toggle_pin(&shown[at].id),
            2 => {
                if arranged.hide(&shown[at].id, shown.len()) {
                    hidden.push(shown[at].id.clone());
                }
            }
            _ => {
                if !hidden.is_empty() {
                    arranged.show(&hidden.remove(next(hidden.len())));
                }
            }
        }
        let ring = arranged.ring(&all, true);
        let mut every: Vec<&str> = ids(&ring);
        every.extend(hidden.iter().map(String::as_str));
        every.sort_unstable();
        assert_eq!(every, ["a", "b", "c", "d", "e"], "{arranged:?}");
        assert!(ring.len() >= MIN_ENTRIES);
    }
}

#[test]
fn unknown_missing_and_passing_entries_find_their_places() {
    let arranged: Arrangement = serde_json::from_value(json!({ "order": ["c", "gone", "a", "b"] })).unwrap();
    // `new` is unknown: it follows `b`, its default neighbour. `gone` is not offered here.
    let screen = items(&[passing("s0"), item("a"), passing("s1"), passing("s2"), item("b"), item("new"), item("c")]);
    assert_eq!(ids(&arranged.ring(&screen, true)), ["c", "a", "b", "new"]);
    assert_eq!(ids(&arranged.ring(&screen, false)), ["s0", "c", "a", "s1", "s2", "b", "new"]);
    // The entry a session follows is hidden: it follows the one before that, else comes first.
    let mut hidden = arranged.clone();
    hidden.hidden = vec!["a".into()];
    assert_eq!(ids(&hidden.ring(&screen, false)), ["s0", "s1", "s2", "c", "b", "new"]);
    // Hidden one by one on fuller screens: a screen left with nothing shows its entries anyway.
    assert_eq!(ids(&hidden.ring(&items(&[item("a"), passing("s")]), false)), ["a", "s"]);
}

fn send(core: &mut PadCore, request: &Value) -> Value {
    let reply: Value = serde_json::from_str(&core.request(&request.to_string())).unwrap();
    assert!(reply.get("error").is_none(), "{request}: {reply}");
    reply
}

struct Pad {
    core: PadCore,
    t: u64,
}

impl Pad {
    fn new(actions: &[Value]) -> Self {
        let mut pad = Self { core: PadCore::default(), t: 0 };
        send(&mut pad.core, &json!({ "type": "viewport", "width": 853, "height": 480 }));
        pad.context(actions, "en");
        pad
    }

    fn context(&mut self, actions: &[Value], locale: &str) -> Value {
        let context = json!({
            "go": [], "do": actions, "launch": null, "inTui": false, "hasTextTarget": false,
            "requestFocused": false,
            "panels": { "left": { "open": false, "width": 184 }, "right": null, "focused": null },
            "reduceMotion": false, "locale": locale,
        });
        send(&mut self.core, &json!({ "type": "context", "context": context }))
    }

    fn input(&mut self, event: Value) -> Value {
        self.t += 20;
        send(&mut self.core, &json!({ "type": "input", "t": self.t, "event": event }))
    }

    /// The right stick, pushed up or at rest.
    fn stick(&mut self, y: f64) -> Value {
        self.input(json!({ "stick": "right", "x": 0.0, "y": y }))
    }

    /// A press and release; the reply to the press.
    fn tap(&mut self, button: &str) -> Value {
        let reply = self.input(json!({ "button": button, "pressed": true }));
        self.input(json!({ "button": button, "pressed": false }));
        reply
    }

    fn y_x(&mut self) -> Value {
        self.input(json!({ "button": "Y", "pressed": true }));
        let reply = self.tap("X");
        self.input(json!({ "button": "Y", "pressed": false }));
        reply
    }

    fn touch(&mut self, action: &str) -> Value {
        send(&mut self.core, &json!({ "type": "touch", "action": action, "side": "right", "t": self.t }))
    }
}

fn of<'a>(reply: &'a Value, kind: &str) -> Option<&'a Value> {
    reply["intents"].as_array().unwrap().iter().find(|i| i["type"] == kind)
}

fn title(reply: &Value) -> &str {
    reply["dial"]["card"]["title"].as_str().unwrap()
}

#[test]
fn an_edit_moves_pins_hides_and_undoes_and_nothing_runs_meanwhile() {
    let mut pad = Pad::new(&["a", "b", "c"].map(item));
    pad.stick(1.0);
    let reply = pad.y_x();
    assert_eq!(of(&reply, "wheel.edit").unwrap()["status"]["wheel"], "editing");
    assert_eq!(reply["dial"]["summoned"]["kind"], "edit");
    assert_eq!(reply["dial"]["card"]["validate"], "");

    let moved = pad.tap("Down");
    assert_eq!(title(&moved), "a");
    assert_eq!(of(&moved, "wheel.arranged").unwrap()["arrangements"]["do"]["order"], json!(["b", "a", "c"]));
    let pinned = pad.tap("A");
    assert_eq!(pinned["dial"]["card"]["pinned"], true);
    assert_eq!(of(&pinned, "wheel.arranged").unwrap()["arrangements"]["do"]["pinned"], json!(["a"]));

    // Neither trigger nor touch runs the entry.
    let validated = pad.input(json!({ "trigger": "left", "value": 1.0 }));
    assert!(of(&validated, "wheel.run").is_none() && validated["wheelOpen"] == true, "{validated}");
    pad.input(json!({ "trigger": "left", "value": 0.0 }));
    assert!(of(&pad.touch("validate"), "wheel.run").is_none());

    let hidden = pad.tap("X");
    assert_eq!(of(&hidden, "wheel.edit").unwrap()["status"]["undo"], "a");
    // Two entries are left: the next hide is refused.
    let refused = pad.tap("X");
    assert_eq!(of(&refused, "wheel.edit").unwrap()["status"]["hideRefused"], true);
    assert!(of(&refused, "wheel.arranged").is_none());

    let undone = pad.y_x();
    assert_eq!(title(&undone), "a");
    assert_eq!(of(&undone, "wheel.arranged").unwrap()["arrangements"]["do"]["hidden"], json!([]));
    assert_eq!(of(&undone, "wheel.edit").unwrap()["status"]["wheel"], "editing");

    // The stick rests: the wheel stays until the edit ends, then closes.
    assert_eq!(pad.stick(0.0)["wheelOpen"], true);
    assert_eq!(pad.touch("dismiss")["wheelOpen"], false);
}

#[test]
fn an_edit_ends_under_a_held_stick_and_outlives_a_context_update() {
    let mut pad = Pad::new(&[item("a"), passing("s"), item("b"), item("c")]);
    pad.stick(1.0);
    let editing = pad.y_x();
    assert_eq!(editing["dial"]["slots"].as_array().unwrap().len(), 3, "the session is left out");
    pad.tap("Right");
    let updated = pad.context(&[item("a"), item("b"), item("c"), item("d")], "en");
    assert_eq!((title(&updated), &updated["dial"]["summoned"]["kind"]), ("b", &json!("edit")));
    let ended = pad.tap("B");
    assert!(ended["wheelOpen"] == true && ended["dial"]["summoned"].is_null(), "{ended}");
    assert_eq!(pad.stick(0.0)["wheelOpen"], false);
}

#[test]
fn a_hidden_entry_is_offered_back_until_a_tick_ends_the_offer() {
    let mut pad = Pad::new(&["a", "b", "c"].map(item));
    pad.touch("open");
    pad.y_x();
    let hidden = pad.tap("X");
    let until = hidden["nextDeadline"].as_u64().unwrap();
    assert_eq!(until, pad.t - 20 + 5_000);
    pad.touch("close");
    let expired = send(&mut pad.core, &json!({ "type": "tick", "t": until }));
    assert_eq!(of(&expired, "wheel.edit").unwrap()["status"]["undo"], Value::Null);
    assert_eq!(expired["nextDeadline"], Value::Null);
    pad.t = until;
    assert!(of(&pad.y_x(), "wheel.arranged").is_none());
    assert_eq!(pad.touch("open")["dial"]["slots"].as_array().unwrap().len(), 2, "it stays hidden");
}

#[test]
fn a_summoned_key_wheel_is_edited_and_a_decision_wheel_is_not() {
    let mut pad = Pad::new(&[item("a")]);
    let keys = ["k1", "k2", "k3"].map(item);
    let summon = |kind: &str, items: &[Value]| json!({ "type": "summon", "wheel": { "kind": kind, "side": "right", "title": "t", "note": "n", "items": items } });

    send(&mut pad.core, &summon("decision", &keys));
    let reply = pad.y_x();
    assert!(reply["dial"]["card"]["validate"] == "L2" && reply["dial"]["summoned"]["kind"] == "decision", "{reply}");

    let loaded =
        send(&mut pad.core, &json!({ "type": "arrange", "arrangements": { "keysRight": { "hidden": ["k2"] } } }));
    assert!(of(&loaded, "wheel.arranged").is_none());
    let opened = send(&mut pad.core, &summon("tui", &keys));
    assert_eq!(opened["dial"]["slots"].as_array().unwrap().len(), 2);
    pad.y_x();
    pad.tap("A");
    // Y + B closes it, edited or not held: it is never stuck.
    pad.input(json!({ "button": "Y", "pressed": true }));
    let closed = pad.tap("B");
    assert_eq!(closed["wheelOpen"], false);
}

#[test]
fn an_unknown_locale_reads_as_english() {
    let mut pad = Pad::new(&["a", "b"].map(item));
    pad.touch("open");
    let french = pad.y_x();
    assert_eq!(french["dial"]["summoned"]["label"], "EDIT WHEEL");
    assert_eq!(pad.context(&["a", "b"].map(item), "fr")["dial"]["summoned"]["label"], "MODIFIER LA ROUE");
    assert_eq!(pad.context(&["a", "b"].map(item), "de")["dial"]["summoned"]["label"], "EDIT WHEEL");
}
