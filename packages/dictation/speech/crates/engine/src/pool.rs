//! The one thread pool of the crate. Work is claimed task by task, so on processors with fast and slow cores the fast
//! ones simply take more; nothing waits for a thread that did not get a core.

use std::cell::UnsafeCell;
use std::sync::atomic::{AtomicUsize, AtomicU64, Ordering::*};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::thread;

const BITS: u32 = 20; // of the ticket for the task index, as many for their number
const MASK: u64 = (1 << BITS) - 1;

type Task = dyn Fn(usize) + Sync;

struct Shared {
    /// epoch | number of tasks | next task. A thread that claims an index below the number may use `job` until it has
    /// counted the task as done: `run` returns only then.
    ticket: AtomicU64,
    done: AtomicUsize,
    job: UnsafeCell<Option<*const Task>>,
    /// Sessions open: threads wait for work awake while there are any.
    sessions: AtomicUsize,
    /// Threads that take part, the caller included; the ones on slow cores are left out first.
    active: AtomicUsize,
    asleep: Mutex<bool>, // whether the pool is closing
    wake: Condvar,
}

unsafe impl Sync for Shared {}
unsafe impl Send for Shared {}

pub struct Pool {
    shared: Arc<Shared>,
    /// One caller runs tasks at a time: two models at work take turns, parallel section by parallel section.
    turn: Mutex<()>,
    place: Option<Allowed>, // the caller's
    pub threads: usize,
}

/// The processors a thread may run on, as the system writes them.
#[cfg(target_os = "linux")]
type Allowed = libc::cpu_set_t;
#[cfg(not(target_os = "linux"))]
type Allowed = ();

/// For each physical core, fast ones first, the processors of its kind. A thread keeps to a kind of core, so that fast
/// cores are never left idle while two threads share a slow one, but not to a core: others may be using it. Empty where
/// the system does not say, or all are alike; it then places the threads.
#[cfg(target_os = "linux")]
fn places() -> Vec<Allowed> {
    unsafe {
        let mut allowed: Allowed = std::mem::zeroed();
        if libc::sched_getaffinity(0, std::mem::size_of::<Allowed>(), &mut allowed) != 0 { return vec![]; }
        let read = |cpu: usize, file: &str| std::fs::read_to_string(format!("/sys/devices/system/cpu/cpu{cpu}/{file}")).ok();
        let speed = |cpu: usize| -> Option<u64> { read(cpu, "cpufreq/cpuinfo_max_freq")?.trim().parse().ok() };
        let cpus: Vec<usize> = (0..libc::CPU_SETSIZE as usize).filter(|cpu| libc::CPU_ISSET(*cpu, &allowed)).collect();
        let Some(top) = cpus.iter().filter_map(|cpu| speed(*cpu)).max() else { return vec![] };
        // Cores of one kind differ a little in top speed; another kind is far slower.
        let (fast, slow): (Vec<usize>, Vec<usize>) = cpus.into_iter().partition(|cpu| speed(*cpu).unwrap_or(0) * 100 > top * 85);
        if slow.is_empty() { return vec![]; }
        let mut out = vec![];
        for kind in [fast, slow] {
            let mut set: Allowed = std::mem::zeroed();
            kind.iter().for_each(|cpu| libc::CPU_SET(*cpu, &mut set));
            let cores: std::collections::HashSet<_> = kind.iter().map(|cpu| (read(*cpu, "topology/physical_package_id"), read(*cpu, "topology/core_id"))).collect();
            out.extend(std::iter::repeat_n(set, cores.len()));
        }
        out
    }
}
#[cfg(not(target_os = "linux"))]
fn places() -> Vec<Allowed> { vec![] }

/// Keeps this thread to these processors; returns where it was allowed before.
fn stay_on(_there: &Allowed) -> Option<Allowed> {
    #[cfg(target_os = "linux")]
    unsafe {
        let (mut before, size): (Allowed, usize) = (std::mem::zeroed(), std::mem::size_of::<Allowed>());
        if libc::sched_getaffinity(0, size, &mut before) != 0 { return None; }
        return (libc::sched_setaffinity(0, size, _there) == 0).then_some(before);
    }
    #[allow(unreachable_code)]
    None
}

/// How many threads of others run right now, where the system says. Asked while the pool sleeps.
fn others() -> usize {
    #[cfg(target_os = "linux")]
    if let Some(running) = std::fs::read_to_string("/proc/loadavg").ok().and_then(|text| text.split(' ').nth(3)?.split('/').next()?.parse::<usize>().ok()) {
        return running.saturating_sub(1); // this one
    }
    0
}

fn threads(places: &[Allowed]) -> usize {
    if let Ok(n) = std::env::var("PI_SPEECH_THREADS").unwrap_or_default().parse::<usize>() {
        return n.clamp(1, 256);
    }
    let logical = thread::available_parallelism().map_or(4, |n| n.get());
    if places.is_empty() { num_cpus::get_physical().clamp(1, logical) } else { places.len().min(logical) }
}

pub fn pool() -> &'static Pool {
    static POOL: OnceLock<Pool> = OnceLock::new();
    POOL.get_or_init(|| {
        let places = places();
        Pool::new(threads(&places), &places)
    })
}

impl Shared {
    /// Runs tasks of the current job until none is left to claim.
    fn work(&self) -> bool {
        let mut any = false;
        loop {
            let now = self.ticket.load(Relaxed);
            if now & MASK >= now >> BITS & MASK {
                return any;
            }
            let mine = self.ticket.fetch_add(1, AcqRel);
            let (task, tasks) = (mine & MASK, mine >> BITS & MASK);
            if task >= tasks {
                return any;
            }
            any = true;
            // Sound: see `ticket`.
            unsafe { (*(*self.job.get()).unwrap_unchecked())(task as usize) };
            self.done.fetch_add(1, Release);
        }
    }

    fn worker(&self, index: usize) {
        let mut idle = 0u32;
        let wanted = || self.sessions.load(Relaxed) > 0 && index < self.active.load(Relaxed);
        loop {
            if wanted() && self.work() {
                idle = 0;
                continue;
            }
            idle += 1;
            if wanted() {
                if idle < 4000 { std::hint::spin_loop() } else { thread::yield_now() }
                continue;
            }
            let mut closing = self.asleep.lock().unwrap();
            while !wanted() {
                if *closing {
                    return;
                }
                closing = self.wake.wait(closing).unwrap();
            }
            idle = 0;
        }
    }
}

/// While one is alive the pool's threads stay awake between sections, and the thread that opened it, which works too,
/// keeps to the fast cores. Hold it over one computation, on one thread.
pub struct Session<'a> { pool: &'a Pool, before: Option<Allowed>, here: std::marker::PhantomData<*const ()> }

impl Drop for Session<'_> {
    fn drop(&mut self) {
        self.pool.shared.sessions.fetch_sub(1, Relaxed);
        if let Some(before) = &self.before { stay_on(before); }
    }
}

impl Pool {
    fn new(threads: usize, places: &[Allowed]) -> Pool {
        let shared = Arc::new(Shared {
            ticket: AtomicU64::new(0),
            done: AtomicUsize::new(0),
            job: UnsafeCell::new(None),
            sessions: AtomicUsize::new(0),
            active: AtomicUsize::new(threads),
            asleep: Mutex::new(false),
            wake: Condvar::new(),
        });
        for index in 1..threads {
            let (shared, place) = (shared.clone(), places.get(index).copied());
            thread::Builder::new().name(format!("speech-{index}")).spawn(move || {
                if let Some(there) = &place { stay_on(there); }
                shared.worker(index)
            }).expect("a thread");
        }
        Pool { shared, turn: Mutex::new(()), place: places.first().copied(), threads }
    }

    pub fn session(&self) -> Session<'_> {
        let _asleep = self.shared.asleep.lock().unwrap();
        if self.shared.sessions.fetch_add(1, Relaxed) == 0 {
            // A thread that has to share its core with someone else's holds all others up.
            self.shared.active.store(self.threads.saturating_sub(others()).max(self.threads.div_ceil(4)), Relaxed);
        }
        self.shared.wake.notify_all();
        Session { pool: self, before: self.place.as_ref().and_then(stay_on), here: std::marker::PhantomData }
    }

    /// Calls `task` with 0..tasks, spread over the pool's threads and this one; returns when all are done.
    pub fn run(&self, tasks: usize, task: &(dyn Fn(usize) + Sync)) {
        debug_assert!(tasks < 1 << (BITS - 1));
        if tasks <= 1 || self.threads == 1 {
            (0..tasks).for_each(task);
            return;
        }
        let _turn = self.turn.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let shared = &*self.shared;
        shared.done.store(0, Relaxed);
        // Sound: every use of the pointer ends before this function returns.
        unsafe { *shared.job.get() = Some(std::mem::transmute::<*const (dyn Fn(usize) + Sync + '_), *const Task>(task)) };
        let epoch = (shared.ticket.load(Relaxed) >> (2 * BITS)).wrapping_add(1);
        shared.ticket.store(epoch << (2 * BITS) | (tasks as u64) << BITS, Release);
        shared.work();
        let mut spins = 0u32;
        while shared.done.load(Acquire) < tasks {
            spins += 1;
            if spins < 4000 { std::hint::spin_loop() } else { thread::yield_now() }
        }
    }
}

impl Drop for Pool {
    fn drop(&mut self) {
        *self.shared.asleep.lock().unwrap() = true;
        self.shared.wake.notify_all();
    }
}

/// A pointer tasks may write through, each to its own part.
#[derive(Clone, Copy)]
pub struct Out<T>(pub *mut T);
unsafe impl<T> Send for Out<T> {}
unsafe impl<T> Sync for Out<T> {}

impl<T> Out<T> {
    pub fn new(slice: &mut [T]) -> Out<T> {
        Out(slice.as_mut_ptr())
    }

    /// # Safety
    /// As `slice`.
    #[inline(always)]
    pub unsafe fn at(&self, start: usize) -> *mut T {
        self.0.add(start)
    }

    /// # Safety
    /// The range is inside the slice this came from, and no other task touches it.
    #[inline(always)]
    #[allow(clippy::mut_from_ref)]
    pub unsafe fn slice(&self, start: usize, len: usize) -> &mut [T] {
        std::slice::from_raw_parts_mut(self.0.add(start), len)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_task_once_from_two_callers() {
        let pool = Pool::new(6, &[]);
        thread::scope(|scope| {
            for _ in 0..2 {
                scope.spawn(|| {
                    let _session = pool.session();
                    for round in 0..3000 {
                        let hits: Vec<AtomicUsize> = (0..1 + round % 50).map(|_| AtomicUsize::new(0)).collect();
                        pool.run(hits.len(), &|i| { hits[i].fetch_add(1, Relaxed); });
                        assert!(hits.iter().all(|h| h.load(Relaxed) == 1));
                    }
                });
            }
        });
    }
}
