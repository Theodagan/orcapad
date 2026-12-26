//! JNI for `expo.modules.pocketdeckpad.PadCore`. Cores live in a table and Java holds an id, so a stale or made-up
//! handle is an error reply, never a wild pointer. No panic crosses into Java.

// `#[no_mangle]` exports count as unsafe code.
#![allow(unsafe_code)]

use std::collections::BTreeMap;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::{Mutex, MutexGuard, PoisonError};

use jni::objects::{JObject, JString};
use jni::sys::{jlong, jstring};
use jni::JNIEnv;

use crate::pad_core::{encode, PadCore};
use crate::protocol::CoreReply;

struct Cores {
    next: i64,
    live: BTreeMap<i64, PadCore>,
}

static CORES: Mutex<Cores> = Mutex::new(Cores { next: 1, live: BTreeMap::new() });

fn cores() -> MutexGuard<'static, Cores> {
    // A poisoned table is still usable: the core that panicked is replaced below.
    CORES.lock().unwrap_or_else(PoisonError::into_inner)
}

fn create() -> i64 {
    let mut cores = cores();
    let handle = cores.next;
    cores.next += 1;
    cores.live.insert(handle, PadCore::default());
    handle
}

fn failed(error: &str) -> String {
    encode(&CoreReply {
        redraw: true,
        dial: None,
        wheel_open: false,
        next_deadline: None,
        effects: vec![],
        intents: vec![],
        error: Some(error.to_owned()),
    })
}

fn request(handle: i64, json: &str) -> String {
    let mut cores = cores();
    let Some(core) = cores.live.get_mut(&handle) else {
        return failed("unknown handle");
    };
    catch_unwind(AssertUnwindSafe(|| core.request(json))).unwrap_or_else(|_| {
        core.restart();
        failed("core panicked and was reset")
    })
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_pocketdeckpad_PadCore_create(_env: JNIEnv, _this: JObject) -> jlong {
    catch_unwind(create).unwrap_or(0)
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_pocketdeckpad_PadCore_request(
    mut env: JNIEnv,
    _this: JObject,
    handle: jlong,
    json: JString,
) -> jstring {
    catch_unwind(AssertUnwindSafe(|| {
        let reply = match env.get_string(&json) {
            Ok(json) => request(handle, &String::from(json)),
            Err(_) => failed("unreadable request"),
        };
        env.new_string(reply).map_or(std::ptr::null_mut(), JString::into_raw)
    }))
    .unwrap_or(std::ptr::null_mut())
}

#[no_mangle]
pub extern "system" fn Java_expo_modules_pocketdeckpad_PadCore_destroy(_env: JNIEnv, _this: JObject, handle: jlong) {
    let _ = catch_unwind(|| cores().live.remove(&handle));
}
