//! Golden parity: the fixtures were recorded from Pocketdeck's own crates (see `PROVENANCE.md`); this crate must
//! answer the same requests with the same wheel.

use pad_core::PadCore;
use serde_json::{json, Value};

fn send(core: &mut PadCore, request: &Value) -> Value {
    let reply: Value = serde_json::from_str(&core.request(&request.to_string())).unwrap();
    assert!(reply.get("error").is_none(), "{request}: {reply}");
    reply
}

/// Numbers within an `f32`'s error, everything else exactly.
fn same(got: &Value, want: &Value) -> bool {
    match (got, want) {
        (Value::Number(a), Value::Number(b)) => (a.as_f64().unwrap() - b.as_f64().unwrap()).abs() < 1e-3,
        (Value::Array(a), Value::Array(b)) => a.len() == b.len() && a.iter().zip(b).all(|(a, b)| same(a, b)),
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| same(v, w)))
        }
        _ => got == want,
    }
}

fn entries(n: u64) -> Value {
    (0..n).map(|i| json!({ "id": format!("item:{i}"), "label": format!("Entry {i}"), "kind": "menu" })).collect()
}

/// The dial's selection, turns, fraction (thousandths) and easing time.
fn state(dial: &Value) -> Value {
    if dial.is_null() {
        return Value::Null;
    }
    let index: u64 = dial["card"]["title"].as_str().unwrap().trim_start_matches("Entry ").parse().unwrap();
    let slots = dial["slots"].as_array().unwrap();
    let turned = slots.iter().find(|s| s["selected"] == true).unwrap()["slot"].as_i64().unwrap();
    let sign = if dial["side"] == "left" { 1.0 } else { -1.0 };
    let ring = dial["ring"].as_f64().unwrap() / f64::from(dial["step"].as_f64().unwrap() as f32);
    let frac = ((-sign * ring - turned as f64) * 1000.0).round() as i64;
    json!([index, turned, frac, dial["settleMs"]])
}

#[test]
fn stick_traces_turn_the_wheel_as_pocketdeck_does() {
    let traces: Vec<Value> = serde_json::from_str(include_str!("fixtures/stick_traces.golden")).unwrap();
    for trace in &traces {
        let mut core = PadCore::default();
        send(&mut core, &json!({ "type": "viewport", "width": 853, "height": 480 }));
        let context = json!({
            "go": entries(trace["left"].as_u64().unwrap()),
            "do": entries(trace["right"].as_u64().unwrap()),
            "launch": null, "inTui": false, "hasTextTarget": false, "requestFocused": false,
            "panels": { "left": { "open": false, "width": 184 }, "right": null, "focused": null },
            "reduceMotion": false,
        });
        send(&mut core, &json!({ "type": "context", "context": context }));
        for (i, row) in trace["rows"].as_array().unwrap().iter().enumerate() {
            let reply = send(&mut core, &json!({ "type": "input", "t": row[0], "event": row[1] }));
            let ticks = reply["effects"].as_array().unwrap().iter().filter(|e| *e == "tick").count();
            let got = json!([state(&reply["dial"]), ticks]);
            let want = json!([row[2], row[3]]);
            assert_eq!(got, want, "{} sample {i}", trace["name"]);
        }
    }
}

#[test]
fn dials_match_pocketdeck_geometry() {
    let cases: Vec<Value> = serde_json::from_str(include_str!("fixtures/dials.golden")).unwrap();
    for case in &cases {
        let mut core = PadCore::default();
        let viewport = &case["viewport"];
        send(&mut core, &json!({ "type": "viewport", "width": viewport[0], "height": viewport[1] }));
        for request in case["setup"].as_array().unwrap() {
            send(&mut core, request);
        }
        for (i, step) in case["steps"].as_array().unwrap().iter().enumerate() {
            let reply = send(&mut core, &step[0]);
            assert!(same(&reply["dial"], &step[1]), "{} step {i}: {}\nwant {}", case["name"], reply["dial"], step[1]);
        }
    }
}
