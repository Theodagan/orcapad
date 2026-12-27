//! The protocol's own rules: what a wrong answer here would do (start the wrong session, run the wrong entry, lose
//! state on a bad message).

use pad_core::PadCore;
use serde_json::{json, Value};

fn send(core: &mut PadCore, request: &Value) -> Value {
    serde_json::from_str(&core.request(&request.to_string())).unwrap()
}

fn touch(core: &mut PadCore, action: &str, steps: i32) -> Value {
    send(core, &json!({ "type": "touch", "action": action, "side": "right", "steps": steps, "t": 1 }))
}

fn item(id: &str) -> Value {
    json!({ "id": id, "label": id, "kind": "shortcut" })
}

fn context(core: &mut PadCore, actions: &[Value], launch: Value) {
    let reply = send(
        core,
        &json!({ "type": "context", "context": {
            "go": [], "do": actions, "launch": launch, "inTui": false, "hasTextTarget": false,
            "requestFocused": false,
            "panels": { "left": { "open": false, "width": 184 }, "right": null, "focused": null },
            "reduceMotion": false,
        }}),
    );
    assert!(reply.get("error").is_none(), "{reply}");
}

fn core_with_viewport() -> PadCore {
    let mut core = PadCore::default();
    send(&mut core, &json!({ "type": "viewport", "width": 853, "height": 480 }));
    core
}

/// The reply's intents without the hint strip's status.
fn acts(reply: &Value) -> Value {
    reply["intents"].as_array().unwrap().iter().filter(|i| i["type"] != "wheel.edit").cloned().collect()
}

fn title(reply: &Value) -> &str {
    reply["dial"]["card"]["title"].as_str().unwrap()
}

#[test]
fn launch_form_starts_the_chosen_agent_in_the_chosen_workspace() {
    let mut core = core_with_viewport();
    let launch = json!({
        "hosts": [{ "host": "h1", "agents": ["claude", "codex"] }],
        "workspaces": [
            { "host": "h1", "id": "w1", "name": "main", "project": "orca", "branch": "main" },
            { "host": "h1", "id": "w2", "name": "fix", "project": "orca", "branch": null },
            { "host": "h1", "id": "w3", "name": "solo", "project": "deck", "branch": null },
        ],
        "here": { "host": "h1", "workspace": "w1", "agent": "codex" },
    });
    let mut entry = item("launch");
    entry["opens"] = json!("launch");
    context(&mut core, &[entry], launch);
    touch(&mut core, "open", 0);
    assert_eq!(title(&touch(&mut core, "validate", 0)), "Codex");
    // The current workspace's project and workspace are preselected.
    assert_eq!(title(&touch(&mut core, "validate", 0)), "orca");
    assert_eq!(title(&touch(&mut core, "validate", 0)), "main");
    assert_eq!(title(&touch(&mut core, "turn", -1)), "fix");
    assert_eq!(title(&touch(&mut core, "validate", 0)), "Start blank");
    let done = touch(&mut core, "validate", 0);
    assert_eq!(acts(&done), json!([{ "type": "wheel.launch", "host": "h1", "workspace": "w2", "agent": "codex" }]));
    assert_eq!(done["wheelOpen"], false);
}

#[test]
fn a_context_update_keeps_the_selection_by_id_else_by_place() {
    let mut core = core_with_viewport();
    context(&mut core, &[item("a"), item("b"), item("c")], Value::Null);
    touch(&mut core, "open", 0);
    touch(&mut core, "turn", 2);
    context(&mut core, &[item("c"), item("a")], Value::Null);
    assert_eq!(title(&touch(&mut core, "turn", 0)), "c");
    touch(&mut core, "turn", 1);
    context(&mut core, &[item("x")], Value::Null);
    assert_eq!(acts(&touch(&mut core, "validate", 0)), json!([{ "type": "wheel.run", "id": "x" }]));

    // A summoned wheel keeps its own entries.
    let summon = json!({ "kind": "decision", "side": "right", "title": "t", "note": "n", "items": [item("deny")] });
    send(&mut core, &json!({ "type": "summon", "wheel": summon }));
    context(&mut core, &[item("y")], Value::Null);
    assert_eq!(acts(&touch(&mut core, "validate", 0)), json!([{ "type": "wheel.run", "id": "deny" }]));
}

#[test]
fn a_bad_request_answers_with_an_error_and_changes_nothing() {
    let mut core = core_with_viewport();
    context(&mut core, &[item("a"), item("b")], Value::Null);
    let before = touch(&mut core, "open", 0);
    for bad in [
        "{",
        r#"{"type":"nope"}"#,
        r#"{"type":"input","t":2,"event":{"button":"Z","pressed":true}}"#,
        r#"{"type":"context","context":{"go":[]}}"#,
    ] {
        let reply: Value = serde_json::from_str(&core.request(bad)).unwrap();
        assert!(reply["error"].is_string(), "{bad}: {reply}");
        assert_eq!(reply["dial"], before["dial"], "{bad}");
        assert_eq!(reply["intents"], json!([]), "{bad}");
    }
}
