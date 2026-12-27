//! How the user arranged a wheel (DIAL-11): its entries' order, the pinned ones first, the hidden ones left out.
//!
//! A wheel's entries depend on the screen, so an arrangement names entries by id and never forgets one that is not
//! on the ring now: it keeps its place for the next screen that offers it. An entry the arrangement does not know
//! follows the entry it follows by default.

use pd_input::Side;
use serde::{Deserialize, Serialize};

use super::wheel::WheelItem;

/// The fewest entries hiding leaves on a ring.
pub const MIN_ENTRIES: usize = 2;

/// Which wheel an arrangement is for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WheelSlot {
    /// The left wheel: where to go.
    Go,
    /// The right wheel: what to do here.
    Do,
    /// The terminal keys on one side (DIAL-6).
    Keys(Side),
}

/// One wheel's arrangement, by entry id.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Arrangement {
    /// The order of the entries the user moved, and of those around them.
    pub order: Vec<String>,
    /// The entries kept at the top, in their order.
    pub pinned: Vec<String>,
    /// The entries left out.
    pub hidden: Vec<String>,
}

/// Every wheel's arrangement.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Arrangements {
    /// The left wheel.
    pub go: Arrangement,
    /// The right wheel.
    #[serde(rename = "do")]
    pub act: Arrangement,
    /// The left terminal keys.
    pub keys_left: Arrangement,
    /// The right terminal keys.
    pub keys_right: Arrangement,
}

impl Arrangements {
    /// One wheel's arrangement.
    #[must_use]
    pub fn of(&self, slot: WheelSlot) -> &Arrangement {
        match slot {
            WheelSlot::Go => &self.go,
            WheelSlot::Do => &self.act,
            WheelSlot::Keys(Side::Left) => &self.keys_left,
            WheelSlot::Keys(Side::Right) => &self.keys_right,
        }
    }

    /// One wheel's arrangement, to change it.
    pub fn of_mut(&mut self, slot: WheelSlot) -> &mut Arrangement {
        match slot {
            WheelSlot::Go => &mut self.go,
            WheelSlot::Do => &mut self.act,
            WheelSlot::Keys(Side::Left) => &mut self.keys_left,
            WheelSlot::Keys(Side::Right) => &mut self.keys_right,
        }
    }
}

/// `known`'s ids, with each id of `ids` it lacks put after the one it follows in `ids` (first when it follows none).
fn merged(known: &[String], ids: &[String]) -> Vec<String> {
    let mut out = known.to_vec();
    for (i, id) in ids.iter().enumerate() {
        if out.contains(id) {
            continue;
        }
        let after = ids[..i].iter().rev().find_map(|before| out.iter().position(|o| o == before));
        out.insert(after.map_or(0, |at| at + 1), id.clone());
    }
    out
}

/// Put `sequence` into `list` where its ids already stand, so the ids that are not in it keep their places.
fn refill(list: &mut [String], sequence: &[String]) {
    let mut next = sequence.iter();
    for slot in list.iter_mut().filter(|id| sequence.contains(id)) {
        if let Some(id) = next.next() {
            slot.clone_from(id);
        }
    }
}

impl Arrangement {
    /// Whether the user keeps this entry at the top.
    #[must_use]
    pub fn is_pinned(&self, id: &str) -> bool {
        self.pinned.iter().any(|p| p == id)
    }

    /// A wheel's default entries as the user arranged them.
    #[must_use]
    pub fn apply(&self, items: Vec<WheelItem>) -> Vec<WheelItem> {
        let ids: Vec<String> = items.iter().map(|i| i.id.clone()).collect();
        let order = merged(&self.order, &ids);
        let place = |list: &[String], id: &str| list.iter().position(|o| o == id).unwrap_or(usize::MAX);
        let mut out: Vec<WheelItem> = items.into_iter().filter(|i| !self.hidden.contains(&i.id)).collect();
        out.sort_by_key(|i| (place(&self.pinned, &i.id), place(&order, &i.id)));
        out
    }

    /// The ring of a wheel: the entries that stay arranged, and, unless it is being edited, each `transient` one
    /// after the nearest entry before it that is still shown (first when there is none).
    #[must_use]
    pub fn ring(&self, items: &[WheelItem], editing: bool) -> Vec<WheelItem> {
        let fixed: Vec<WheelItem> = items.iter().filter(|i| !i.transient).cloned().collect();
        let mut out = self.apply(fixed.clone());
        if out.is_empty() {
            // Everything this screen offers was hidden on another one: a wheel that never opens could not be repaired.
            out = Self { hidden: vec![], ..self.clone() }.apply(fixed);
        }
        if editing {
            return out;
        }
        let mut blocks: Vec<(Option<&str>, Vec<WheelItem>)> = vec![];
        let mut anchor = None;
        for item in items {
            if item.transient {
                match blocks.iter_mut().find(|(after, _)| *after == anchor) {
                    Some((_, block)) => block.push(item.clone()),
                    None => blocks.push((anchor, vec![item.clone()])),
                }
            } else if out.iter().any(|shown| shown.id == item.id) {
                anchor = Some(item.id.as_str());
            }
        }
        for (after, block) in blocks {
            let at = after.and_then(|id| out.iter().position(|i| i.id == id)).map_or(0, |at| at + 1);
            out.splice(at..at, block);
        }
        out
    }

    /// Move the entry at `at` of the ring `shown` by one, `delta` −1 or 1. The entry's new position; `None` where it
    /// cannot go: past an end, or between the pinned entries and the others.
    pub fn shift(&mut self, shown: &[WheelItem], at: usize, delta: isize) -> Option<usize> {
        let to = at.checked_add_signed(delta).filter(|to| *to < shown.len())?;
        let pinned = self.is_pinned(&shown.get(at)?.id);
        if pinned != self.is_pinned(&shown[to].id) {
            return None;
        }
        let mut ids: Vec<String> = shown.iter().map(|i| i.id.clone()).collect();
        if !pinned {
            self.order = merged(&self.order, &ids);
        }
        ids.swap(at, to);
        ids.retain(|id| self.is_pinned(id) == pinned);
        refill(if pinned { &mut self.pinned } else { &mut self.order }, &ids);
        Some(to)
    }

    /// Keep an entry at the top, after those already there, or give it back its place.
    pub fn toggle_pin(&mut self, id: &str) {
        if self.is_pinned(id) {
            self.pinned.retain(|p| p != id);
        } else {
            self.pinned.push(id.to_owned());
        }
    }

    /// Leave an entry out of a ring of `shown` entries. False when too few would stay.
    pub fn hide(&mut self, id: &str, shown: usize) -> bool {
        if shown <= MIN_ENTRIES || self.hidden.iter().any(|h| h == id) {
            return false;
        }
        self.hidden.push(id.to_owned());
        true
    }

    /// Show a hidden entry again, where it was.
    pub fn show(&mut self, id: &str) {
        self.hidden.retain(|h| h != id);
    }
}
